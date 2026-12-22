import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Server-only PostgreSQL + Drizzle ORM client.
 * Reuses the connection pool across Next.js HMR reloads in development and
 * initializes lazily so missing env vars produce clean API errors rather
 * than crashing module evaluation.
 */
export class DatabaseNotConfiguredError extends Error {
  constructor(message = "DATABASE_URL environment variable is not configured.") {
    super(message);
    this.name = "DatabaseNotConfiguredError";
  }
}

const globalForDb = globalThis as unknown as {
  pgClient: ReturnType<typeof postgres> | undefined;
  drizzleDb: PostgresJsDatabase<typeof schema> | undefined;
};

function createPgClient() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DatabaseNotConfiguredError();
  }

  const useSsl =
    process.env.DATABASE_SSL === "require" ||
    connectionString.includes("sslmode=require");

  return postgres(connectionString, {
    prepare: false,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    idle_timeout: 20,
    connect_timeout: 10,
    ...(useSsl ? { ssl: "require" as const } : {}),
  });
}

export function getPgClient(): ReturnType<typeof postgres> {
  if (globalForDb.pgClient) {
    return globalForDb.pgClient;
  }

  const client = createPgClient();
  globalForDb.pgClient = client;

  return client;
}

export function getDb(): PostgresJsDatabase<typeof schema> {
  if (globalForDb.drizzleDb) {
    return globalForDb.drizzleDb;
  }

  const client = getPgClient();
  const instance = drizzle(client, { schema });
  globalForDb.drizzleDb = instance;

  return instance;
}
