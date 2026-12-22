import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { projects } from "@/db/schema/projects";
import type { GeneratedSchemaSpec } from "@/lib/validation/schema-definition";

export const schemaDefinitions = pgTable(
  "schema_definitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    schemaName: varchar("schema_name", { length: 120 }).notNull(),
    prompt: text("prompt").notNull(),
    schemaJson: jsonb("schema_json").$type<GeneratedSchemaSpec>().notNull(),
    version: integer("version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("schema_definitions_project_version_uidx").on(
      table.projectId,
      table.version
    ),
    index("schema_definitions_project_id_idx").on(table.projectId),
    index("schema_definitions_created_at_idx").on(table.createdAt),
  ]
);

export type SchemaDefinitionRow = typeof schemaDefinitions.$inferSelect;
export type NewSchemaDefinitionRow = typeof schemaDefinitions.$inferInsert;
