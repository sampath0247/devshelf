import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { projects } from "@/db/schema/projects";
import { schemaDefinitions } from "@/db/schema/schema-definitions";

export interface GeneratedColumnMetadata {
  name: string;
  logicalType: string;
  postgresType: string;
  nullable: boolean;
  primaryKey: boolean;
  unique: boolean;
  defaultValue?: string | number | boolean | null;
  references?: {
    entity: string;
    tableName: string;
    column: string;
  };
}

export interface GeneratedRelationshipMetadata {
  name?: string;
  type: "one-to-one" | "one-to-many" | "many-to-many";
  sourceEntity: string;
  sourceColumn: string;
  targetEntity: string;
  targetColumn: string;
  throughTable?: string;
}

export interface GeneratedTableMetadata {
  entityName: string;
  tableName: string;
  description: string;
  isJoinTable: boolean;
  columns: GeneratedColumnMetadata[];
  relationships: GeneratedRelationshipMetadata[];
  indexes: string[];
}

export const generatedTables = pgTable(
  "generated_tables",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    schemaDefinitionId: uuid("schema_definition_id")
      .notNull()
      .references(() => schemaDefinitions.id, { onDelete: "cascade" }),
    schemaVersion: integer("schema_version").notNull(),
    entityName: varchar("entity_name", { length: 80 }).notNull(),
    tableName: varchar("table_name", { length: 120 }).notNull(),
    isJoinTable: boolean("is_join_table").default(false).notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    structureJson: jsonb("structure_json")
      .$type<GeneratedTableMetadata>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("generated_tables_table_name_uidx").on(table.tableName),
    uniqueIndex("generated_tables_project_entity_uidx").on(
      table.projectId,
      table.entityName
    ),
    index("generated_tables_project_id_idx").on(table.projectId),
    index("generated_tables_schema_id_idx").on(table.schemaDefinitionId),
  ]
);

export type GeneratedTableRow = typeof generatedTables.$inferSelect;
export type NewGeneratedTableRow = typeof generatedTables.$inferInsert;
