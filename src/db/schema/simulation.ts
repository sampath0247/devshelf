import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { projects } from "@/db/schema/projects";

export const simulationConfigs = pgTable(
  "simulation_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    latencyEnabled: boolean("latency_enabled").default(false).notNull(),
    latencyMinMs: integer("latency_min_ms").default(200).notNull(),
    latencyMaxMs: integer("latency_max_ms").default(1000).notNull(),
    randomErrorEnabled: boolean("random_error_enabled").default(false).notNull(),
    randomErrorProbability: integer("random_error_probability")
      .default(10)
      .notNull(),
    randomErrorStatus: integer("random_error_status").default(500).notNull(),
    customErrorEnabled: boolean("custom_error_enabled").default(false).notNull(),
    customErrorStatus: integer("custom_error_status").default(503).notNull(),
    customErrorMessage: text("custom_error_message")
      .default("Service temporarily unavailable.")
      .notNull(),
    rateLimitEnabled: boolean("rate_limit_enabled").default(false).notNull(),
    rateLimitMaxRequests: integer("rate_limit_max_requests")
      .default(60)
      .notNull(),
    rateLimitWindowSeconds: integer("rate_limit_window_seconds")
      .default(60)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("simulation_configs_project_uidx").on(table.projectId),
  ]
);

export const rateLimitWindows = pgTable("rate_limit_windows", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  requestCount: integer("request_count").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type SimulationConfigRow = typeof simulationConfigs.$inferSelect;
export type RateLimitWindowRow = typeof rateLimitWindows.$inferSelect;
