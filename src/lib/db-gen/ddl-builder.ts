import type {
  GeneratedColumnMetadata,
  GeneratedRelationshipMetadata,
  GeneratedTableMetadata,
} from "@/db/schema/generated-tables";
import {
  buildIndexName,
  buildProjectJoinTableName,
  buildProjectTableName,
  normalizeIdentifier,
  quoteIdent,
} from "@/lib/db-gen/identifiers";
import type {
  GeneratedSchemaSpec,
  SchemaEntity,
  SchemaField,
  SupportedDataType,
} from "@/lib/validation/schema-definition";

export class CircularDependencyError extends Error {
  constructor(cycleEntities: string[]) {
    super(
      `Circular foreign-key dependency detected involving: ${cycleEntities.join(" -> ")}.`
    );
    this.name = "CircularDependencyError";
  }
}

export class InvalidDatabaseGenerationSpecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDatabaseGenerationSpecError";
  }
}

export interface TableGenerationPlan {
  entityName: string;
  tableName: string;
  isJoinTable: boolean;
  createTableSql: string;
  createIndexSqls: string[];
  metadata: GeneratedTableMetadata;
}

function mapToPostgresType(
  type: SupportedDataType,
  maxLength?: number
): string {
  switch (type) {
    case "string": {
      const len =
        typeof maxLength === "number" && maxLength >= 1 && maxLength <= 4000
          ? Math.floor(maxLength)
          : 255;
      return `VARCHAR(${len})`;
    }
    case "text":
      return "TEXT";
    case "integer":
      return "INTEGER";
    case "float":
      return "DOUBLE PRECISION";
    case "decimal":
      return "NUMERIC(12, 2)";
    case "boolean":
      return "BOOLEAN";
    case "date":
      return "DATE";
    case "timestamp":
      return "TIMESTAMPTZ";
    case "uuid":
      return "UUID";
    case "json":
      return "JSONB";
  }
}

function escapeSqlStringLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function formatSafeDefault(
  field: SchemaField
): string | null {
  if (field.primaryKey && field.type === "uuid") {
    return "DEFAULT gen_random_uuid()";
  }

  const def = field.defaultValue;
  if (def === undefined || def === null) {
    return null;
  }

  switch (field.type) {
    case "boolean":
      if (typeof def === "boolean") {
        return def ? "DEFAULT TRUE" : "DEFAULT FALSE";
      }
      if (def === "true" || def === "false") {
        return def === "true" ? "DEFAULT TRUE" : "DEFAULT FALSE";
      }
      return null;

    case "integer": {
      const num = typeof def === "number" ? def : Number(def);
      if (Number.isInteger(num) && Number.isFinite(num)) {
        return `DEFAULT ${num}`;
      }
      return null;
    }

    case "float":
    case "decimal": {
      const num = typeof def === "number" ? def : Number(def);
      if (Number.isFinite(num)) {
        return `DEFAULT ${num}`;
      }
      return null;
    }

    case "timestamp":
      if (
        typeof def === "string" &&
        ["now", "now()", "current_timestamp"].includes(def.trim().toLowerCase())
      ) {
        return "DEFAULT NOW()";
      }
      return null;

    case "string":
    case "text":
      if (typeof def === "string" && def.length <= 200) {
        return `DEFAULT ${escapeSqlStringLiteral(def)}`;
      }
      return null;

    default:
      // Never interpolate arbitrary SQL expressions for uuid, date, json
      return null;
  }
}

function topologicalSortEntities(
  entities: SchemaEntity[],
  oneToOneAndManyDeps: Map<string, Set<string>>
): SchemaEntity[] {
  const entityByName = new Map<string, SchemaEntity>();
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, Set<string>>();

  for (const entity of entities) {
    const name = normalizeIdentifier(entity.name, "entity name");
    entityByName.set(name, entity);
    inDegree.set(name, 0);
    dependents.set(name, new Set());
  }

  for (const [child, parents] of oneToOneAndManyDeps.entries()) {
    for (const parent of parents) {
      if (parent === child) continue; // Self-referential FK is allowed in a single CREATE TABLE
      if (!entityByName.has(parent)) {
        throw new InvalidDatabaseGenerationSpecError(
          `Referenced entity "${parent}" does not exist.`
        );
      }
      dependents.get(parent)?.add(child);
      inDegree.set(child, (inDegree.get(child) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [name, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(name);
  }

  const ordered: SchemaEntity[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const entity = entityByName.get(current);
    if (entity) ordered.push(entity);

    for (const dep of dependents.get(current) ?? []) {
      const nextDeg = (inDegree.get(dep) ?? 1) - 1;
      inDegree.set(dep, nextDeg);
      if (nextDeg === 0) queue.push(dep);
    }
  }

  if (ordered.length !== entities.length) {
    const remaining = [...inDegree.entries()]
      .filter(([, deg]) => deg > 0)
      .map(([name]) => name);
    throw new CircularDependencyError(remaining);
  }

  return ordered;
}

export function buildDatabaseGenerationPlan(
  projectId: string,
  spec: GeneratedSchemaSpec
): TableGenerationPlan[] {
  const tableNameByEntity = new Map<string, string>();
  const entityMap = new Map<string, SchemaEntity>();

  for (const entity of spec.entities) {
    const entityName = normalizeIdentifier(entity.name, "entity name");
    entityMap.set(entityName, entity);
    tableNameByEntity.set(
      entityName,
      buildProjectTableName(projectId, entityName)
    );
  }

  // Collect dependencies and one-to-one unique FK requirements
  const dependencies = new Map<string, Set<string>>();
  const oneToOneFkColumns = new Map<string, Set<string>>();
  const fkIndexColumns = new Map<string, Set<string>>();

  for (const entity of spec.entities) {
    const entityName = normalizeIdentifier(entity.name, "entity name");
    dependencies.set(entityName, new Set());
    oneToOneFkColumns.set(entityName, new Set());
    fkIndexColumns.set(entityName, new Set());

    for (const field of entity.fields) {
      if (field.references) {
        const refEntity = normalizeIdentifier(
          field.references.entity,
          "referenced entity"
        );
        dependencies.get(entityName)!.add(refEntity);
        fkIndexColumns
          .get(entityName)!
          .add(normalizeIdentifier(field.name, "field name"));
      }
    }
  }

  // Inspect explicit relationships for FK ordering & one-to-one uniqueness
  for (const rel of spec.relationships) {
    const src = normalizeIdentifier(rel.sourceEntity, "source entity");
    const tgt = normalizeIdentifier(rel.targetEntity, "target entity");
    const srcCol = normalizeIdentifier(rel.sourceField, "source field");
    const tgtCol = normalizeIdentifier(rel.targetField, "target field");

    if (rel.type === "one-to-one" || rel.type === "one-to-many") {
      // Determine which side holds the FK (usually targetField references sourceEntity.id, or field.references already declares it)
      const targetEntityObj = entityMap.get(tgt);
      const targetFieldObj = targetEntityObj?.fields.find(
        (f) => normalizeIdentifier(f.name) === tgtCol
      );
      const sourceEntityObj = entityMap.get(src);
      const sourceFieldObj = sourceEntityObj?.fields.find(
        (f) => normalizeIdentifier(f.name) === srcCol
      );

      if (targetFieldObj?.references) {
        dependencies.get(tgt)?.add(src);
        fkIndexColumns.get(tgt)?.add(tgtCol);
        if (rel.type === "one-to-one") {
          oneToOneFkColumns.get(tgt)?.add(tgtCol);
        }
      } else if (sourceFieldObj?.references) {
        dependencies.get(src)?.add(tgt);
        fkIndexColumns.get(src)?.add(srcCol);
        if (rel.type === "one-to-one") {
          oneToOneFkColumns.get(src)?.add(srcCol);
        }
      }
    }
  }

  const sortedEntities = topologicalSortEntities(spec.entities, dependencies);
  const plans: TableGenerationPlan[] = [];

  for (const entity of sortedEntities) {
    const entityName = normalizeIdentifier(entity.name, "entity name");
    const tableName = tableNameByEntity.get(entityName)!;
    const columnClauses: string[] = [];
    const tableConstraints: string[] = [];
    const indexSqls: string[] = [];
    const indexNames: string[] = [];
    const columnMeta: GeneratedColumnMetadata[] = [];

    const primaryKeys: string[] = [];

    for (const field of entity.fields) {
      const colName = normalizeIdentifier(field.name, "field name");
      const pgType = mapToPostgresType(
        field.type,
        field.constraints?.maxLength
      );
      const defaultClause = formatSafeDefault(field);
      const isUnique =
        field.unique ||
        (oneToOneFkColumns.get(entityName)?.has(colName) ?? false);
      const isNotNull = field.required || field.primaryKey;

      const parts = [quoteIdent(colName), pgType];
      if (isNotNull) parts.push("NOT NULL");
      if (isUnique && !field.primaryKey) parts.push("UNIQUE");
      if (defaultClause) parts.push(defaultClause);

      columnClauses.push(parts.join(" "));

      if (field.primaryKey) {
        primaryKeys.push(colName);
      }

      let refMeta: GeneratedColumnMetadata["references"] | undefined;
      if (field.references) {
        const refEntity = normalizeIdentifier(
          field.references.entity,
          "referenced entity"
        );
        const refCol = normalizeIdentifier(
          field.references.field,
          "referenced field"
        );
        const refTable = tableNameByEntity.get(refEntity);
        if (!refTable) {
          throw new InvalidDatabaseGenerationSpecError(
            `Referenced table for entity "${refEntity}" could not be resolved.`
          );
        }

        tableConstraints.push(
          `FOREIGN KEY (${quoteIdent(colName)}) REFERENCES ${quoteIdent(refTable)} (${quoteIdent(refCol)}) ON DELETE CASCADE`
        );

        refMeta = {
          entity: refEntity,
          tableName: refTable,
          column: refCol,
        };
      }

      if (fkIndexColumns.get(entityName)?.has(colName)) {
        const idxName = buildIndexName(tableName, colName);
        indexNames.push(idxName);
        indexSqls.push(
          `CREATE INDEX ${quoteIdent(idxName)} ON ${quoteIdent(tableName)} (${quoteIdent(colName)});`
        );
      }

      columnMeta.push({
        name: colName,
        logicalType: field.type,
        postgresType: pgType,
        nullable: !isNotNull,
        primaryKey: field.primaryKey,
        unique: isUnique || field.primaryKey,
        ...(field.defaultValue !== undefined
          ? { defaultValue: field.defaultValue }
          : {}),
        ...(refMeta ? { references: refMeta } : {}),
      });
    }

    if (primaryKeys.length === 0) {
      throw new InvalidDatabaseGenerationSpecError(
        `Entity "${entityName}" does not define a primary key.`
      );
    }

    tableConstraints.unshift(
      `PRIMARY KEY (${primaryKeys.map((pk) => quoteIdent(pk)).join(", ")})`
    );

    const allClauses = [...columnClauses, ...tableConstraints];
    const createTableSql = `CREATE TABLE ${quoteIdent(tableName)} (\n  ${allClauses.join(",\n  ")}\n);`;

    const entityRels: GeneratedRelationshipMetadata[] = spec.relationships
      .filter(
        (rel) =>
          normalizeIdentifier(rel.sourceEntity) === entityName ||
          normalizeIdentifier(rel.targetEntity) === entityName
      )
      .map((rel) => ({
        ...(rel.name ? { name: rel.name } : {}),
        type: rel.type,
        sourceEntity: normalizeIdentifier(rel.sourceEntity),
        sourceColumn: normalizeIdentifier(rel.sourceField),
        targetEntity: normalizeIdentifier(rel.targetEntity),
        targetColumn: normalizeIdentifier(rel.targetField),
        ...(rel.throughEntity
          ? {
              throughTable:
                tableNameByEntity.get(normalizeIdentifier(rel.throughEntity)) ??
                undefined,
            }
          : {}),
      }));

    plans.push({
      entityName,
      tableName,
      isJoinTable: false,
      createTableSql,
      createIndexSqls: indexSqls,
      metadata: {
        entityName,
        tableName,
        description: entity.description,
        isJoinTable: false,
        columns: columnMeta,
        relationships: entityRels,
        indexes: indexNames,
      },
    });
  }

  // Generate join tables for many-to-many relationships that do not already use an existing throughEntity
  const createdJoinKeys = new Set<string>();
  for (const rel of spec.relationships) {
    if (rel.type !== "many-to-many") continue;
    if (rel.throughEntity) {
      const throughName = normalizeIdentifier(rel.throughEntity);
      if (entityMap.has(throughName)) {
        continue; // Already created as an explicit entity above
      }
    }

    const srcEntity = normalizeIdentifier(rel.sourceEntity, "source entity");
    const tgtEntity = normalizeIdentifier(rel.targetEntity, "target entity");
    const srcCol = normalizeIdentifier(rel.sourceField, "source field");
    const tgtCol = normalizeIdentifier(rel.targetField, "target field");

    const srcTable = tableNameByEntity.get(srcEntity);
    const tgtTable = tableNameByEntity.get(tgtEntity);
    if (!srcTable || !tgtTable) {
      throw new InvalidDatabaseGenerationSpecError(
        `Many-to-many relationship references unknown entities "${srcEntity}" or "${tgtEntity}".`
      );
    }

    const joinLogicalName = `${srcEntity}_${tgtEntity}`;
    if (entityMap.has(joinLogicalName) || createdJoinKeys.has(joinLogicalName)) {
      continue;
    }
    createdJoinKeys.add(joinLogicalName);

    const joinTableName = buildProjectJoinTableName(
      projectId,
      srcEntity,
      tgtEntity
    );

    const srcFkCol = normalizeIdentifier(`${srcEntity}_id`, "join fk");
    const tgtFkCol = normalizeIdentifier(`${tgtEntity}_id`, "join fk");

    const srcFieldDef = entityMap
      .get(srcEntity)
      ?.fields.find((f) => normalizeIdentifier(f.name) === srcCol);
    const tgtFieldDef = entityMap
      .get(tgtEntity)
      ?.fields.find((f) => normalizeIdentifier(f.name) === tgtCol);

    const srcFkPgType = mapToPostgresType(srcFieldDef?.type ?? "uuid");
    const tgtFkPgType = mapToPostgresType(tgtFieldDef?.type ?? "uuid");

    const createTableSql = `CREATE TABLE ${quoteIdent(joinTableName)} (\n  ${quoteIdent("id")} UUID NOT NULL DEFAULT gen_random_uuid(),\n  ${quoteIdent(srcFkCol)} ${srcFkPgType} NOT NULL,\n  ${quoteIdent(tgtFkCol)} ${tgtFkPgType} NOT NULL,\n  PRIMARY KEY (${quoteIdent("id")}),\n  UNIQUE (${quoteIdent(srcFkCol)}, ${quoteIdent(tgtFkCol)}),\n  FOREIGN KEY (${quoteIdent(srcFkCol)}) REFERENCES ${quoteIdent(srcTable)} (${quoteIdent(srcCol)}) ON DELETE CASCADE,\n  FOREIGN KEY (${quoteIdent(tgtFkCol)}) REFERENCES ${quoteIdent(tgtTable)} (${quoteIdent(tgtCol)}) ON DELETE CASCADE\n);`;

    const idx1 = buildIndexName(joinTableName, srcFkCol);
    const idx2 = buildIndexName(joinTableName, tgtFkCol);
    const createIndexSqls = [
      `CREATE INDEX ${quoteIdent(idx1)} ON ${quoteIdent(joinTableName)} (${quoteIdent(srcFkCol)});`,
      `CREATE INDEX ${quoteIdent(idx2)} ON ${quoteIdent(joinTableName)} (${quoteIdent(tgtFkCol)});`,
    ];

    plans.push({
      entityName: joinLogicalName,
      tableName: joinTableName,
      isJoinTable: true,
      createTableSql,
      createIndexSqls,
      metadata: {
        entityName: joinLogicalName,
        tableName: joinTableName,
        description: `Join table for many-to-many relationship between ${srcEntity} and ${tgtEntity}.`,
        isJoinTable: true,
        columns: [
          {
            name: "id",
            logicalType: "uuid",
            postgresType: "UUID",
            nullable: false,
            primaryKey: true,
            unique: true,
          },
          {
            name: srcFkCol,
            logicalType: srcFieldDef?.type ?? "uuid",
            postgresType: srcFkPgType,
            nullable: false,
            primaryKey: false,
            unique: false,
            references: {
              entity: srcEntity,
              tableName: srcTable,
              column: srcCol,
            },
          },
          {
            name: tgtFkCol,
            logicalType: tgtFieldDef?.type ?? "uuid",
            postgresType: tgtFkPgType,
            nullable: false,
            primaryKey: false,
            unique: false,
            references: {
              entity: tgtEntity,
              tableName: tgtTable,
              column: tgtCol,
            },
          },
        ],
        relationships: [
          {
            ...(rel.name ? { name: rel.name } : {}),
            type: "many-to-many",
            sourceEntity: srcEntity,
            sourceColumn: srcCol,
            targetEntity: tgtEntity,
            targetColumn: tgtCol,
            throughTable: joinTableName,
          },
        ],
        indexes: [idx1, idx2],
      },
    });
  }

  return plans;
}
