import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  generatedTables,
  type GeneratedTableRow,
} from "@/db/schema/generated-tables";
import { getProjectByIdForUser } from "@/lib/api/projects-service";
import { getSchemaByIdForProject } from "@/lib/api/schemas-service";
import { buildDatabaseGenerationPlan } from "@/lib/db-gen/ddl-builder";
import { normalizeIdentifier } from "@/lib/db-gen/identifiers";
import { generatedSchemaSpecSchema } from "@/lib/validation/schema-definition";

export class DatabaseAlreadyGeneratedError extends Error {
  constructor(schemaVersion: number) {
    super(
      `Database tables have already been generated for schema version v${schemaVersion}. Duplicate generation is blocked to protect existing data.`
    );
    this.name = "DatabaseAlreadyGeneratedError";
  }
}

export interface SchemaDiffSummary {
  existingVersion: number;
  targetVersion: number;
  addedEntities: string[];
  removedEntities: string[];
  modifiedEntities: string[];
}

export class SchemaModificationUnsupportedError extends Error {
  diff: SchemaDiffSummary;

  constructor(diff: SchemaDiffSummary) {
    super(
      `Project already has generated tables from schema v${diff.existingVersion}. Automatic destructive migration to v${diff.targetVersion} is not supported in Phase 4 to protect existing data.`
    );
    this.name = "SchemaModificationUnsupportedError";
    this.diff = diff;
  }
}

export class GeneratedEntityNotFoundError extends Error {
  constructor(entityName: string) {
    super(`Generated entity "${entityName}" was not found for this project.`);
    this.name = "GeneratedEntityNotFoundError";
  }
}

function computeSchemaDiff(
  existingRows: GeneratedTableRow[],
  targetVersion: number,
  targetSpec: ReturnType<typeof generatedSchemaSpecSchema.parse>
): SchemaDiffSummary {
  const existingVersion = existingRows[0]?.schemaVersion ?? 0;
  const existingMap = new Map<string, string[]>();
  for (const row of existingRows) {
    if (row.isJoinTable) continue;
    existingMap.set(
      row.entityName,
      row.structureJson.columns.map((c) => `${c.name}:${c.postgresType}`).sort()
    );
  }

  const targetMap = new Map<string, string[]>();
  for (const entity of targetSpec.entities) {
    const name = normalizeIdentifier(entity.name);
    targetMap.set(
      name,
      entity.fields.map((f) => `${normalizeIdentifier(f.name)}:${f.type}`).sort()
    );
  }

  const addedEntities = [...targetMap.keys()].filter(
    (name) => !existingMap.has(name)
  );
  const removedEntities = [...existingMap.keys()].filter(
    (name) => !targetMap.has(name)
  );
  const modifiedEntities = [...targetMap.keys()].filter((name) => {
    const prevCols = existingMap.get(name);
    const nextCols = targetMap.get(name);
    if (!prevCols || !nextCols) return false;
    return JSON.stringify(prevCols) !== JSON.stringify(nextCols);
  });

  return {
    existingVersion,
    targetVersion,
    addedEntities,
    removedEntities,
    modifiedEntities,
  };
}

export async function generateDatabaseForSchema(
  projectId: string,
  schemaId: string,
  userId: string
): Promise<{
  projectId: string;
  schemaDefinitionId: string;
  schemaVersion: number;
  tables: GeneratedTableRow[];
}> {
  const project = await getProjectByIdForUser(projectId, userId);
  const schemaDef = await getSchemaByIdForProject(project.id, schemaId, userId);

  // Re-validate stored JSON before translating to DDL
  const validatedSpec = generatedSchemaSpecSchema.parse(schemaDef.schemaJson);

  const db = getDb();

  // Check existing generated tables for this project
  const existingRows = await db
    .select()
    .from(generatedTables)
    .where(eq(generatedTables.projectId, project.id))
    .orderBy(asc(generatedTables.createdAt));

  if (existingRows.length > 0) {
    const sameSchema = existingRows.some(
      (row) => row.schemaDefinitionId === schemaDef.id
    );
    if (sameSchema) {
      throw new DatabaseAlreadyGeneratedError(schemaDef.version);
    }

    const diff = computeSchemaDiff(
      existingRows,
      schemaDef.version,
      validatedSpec
    );
    throw new SchemaModificationUnsupportedError(diff);
  }

  const plans = buildDatabaseGenerationPlan(project.id, validatedSpec);

  // Execute all DDL and metadata inserts inside a single atomic transaction
  const insertedRows = await db.transaction(async (tx) => {
    for (const plan of plans) {
      await tx.execute(sql.raw(plan.createTableSql));
      for (const indexSql of plan.createIndexSqls) {
        await tx.execute(sql.raw(indexSql));
      }
    }

    const rowsToInsert = plans.map((plan) => ({
      projectId: project.id,
      schemaDefinitionId: schemaDef.id,
      schemaVersion: schemaDef.version,
      entityName: plan.entityName,
      tableName: plan.tableName,
      isJoinTable: plan.isJoinTable,
      status: "generated",
      structureJson: plan.metadata,
    }));

    return tx.insert(generatedTables).values(rowsToInsert).returning();
  });

  return {
    projectId: project.id,
    schemaDefinitionId: schemaDef.id,
    schemaVersion: schemaDef.version,
    tables: insertedRows,
  };
}

export async function listGeneratedDatabase(
  projectId: string,
  userId: string
): Promise<{
  projectId: string;
  generated: boolean;
  schemaVersion: number | null;
  schemaDefinitionId: string | null;
  tables: GeneratedTableRow[];
}> {
  const project = await getProjectByIdForUser(projectId, userId);
  const db = getDb();

  const rows = await db
    .select()
    .from(generatedTables)
    .where(eq(generatedTables.projectId, project.id))
    .orderBy(asc(generatedTables.createdAt));

  return {
    projectId: project.id,
    generated: rows.length > 0,
    schemaVersion: rows[0]?.schemaVersion ?? null,
    schemaDefinitionId: rows[0]?.schemaDefinitionId ?? null,
    tables: rows,
  };
}

export async function getGeneratedEntity(
  projectId: string,
  entityName: string,
  userId: string
): Promise<GeneratedTableRow> {
  const project = await getProjectByIdForUser(projectId, userId);
  const normalizedEntity = normalizeIdentifier(entityName, "entity name");
  const db = getDb();

  const [row] = await db
    .select()
    .from(generatedTables)
    .where(
      and(
        eq(generatedTables.projectId, project.id),
        eq(generatedTables.entityName, normalizedEntity)
      )
    )
    .limit(1);

  if (!row) {
    throw new GeneratedEntityNotFoundError(normalizedEntity);
  }

  return row;
}
