import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  generatedTables,
  type GeneratedColumnMetadata,
  type GeneratedTableMetadata,
} from "@/db/schema/generated-tables";
import { getProjectById } from "@/lib/api/projects-service";
import {
  deriveProjectPrefix,
  normalizeIdentifier,
} from "@/lib/db-gen/identifiers";
import { projectIdSchema } from "@/lib/validation/projects";

export class MockApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "MockApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ResolvedMockEntity {
  projectId: string;
  entityName: string;
  tableName: string;
  primaryKeyColumn: GeneratedColumnMetadata;
  metadata: GeneratedTableMetadata;
  columnsByName: Map<string, GeneratedColumnMetadata>;
}

export async function resolveMockEntity(
  rawProjectId: string,
  rawEntityName: string
): Promise<ResolvedMockEntity> {
  const parsedProjectId = projectIdSchema.safeParse(rawProjectId);
  if (!parsedProjectId.success) {
    throw new MockApiError(
      400,
      "INVALID_PROJECT_ID",
      "Invalid project ID format."
    );
  }
  const projectId = parsedProjectId.data;

  // Verify project exists (throws ProjectNotFoundError -> 404 if missing)
  await getProjectById(projectId);

  let entityName: string;
  try {
    entityName = normalizeIdentifier(rawEntityName, "entity name");
  } catch {
    throw new MockApiError(
      404,
      "ENTITY_NOT_FOUND",
      `Entity "${rawEntityName}" was not found for this project.`
    );
  }

  const db = getDb();
  const [tableRow] = await db
    .select()
    .from(generatedTables)
    .where(
      and(
        eq(generatedTables.projectId, projectId),
        eq(generatedTables.entityName, entityName)
      )
    )
    .limit(1);

  if (!tableRow || tableRow.status !== "generated") {
    throw new MockApiError(
      404,
      "ENTITY_NOT_FOUND",
      `Entity "${entityName}" has not been generated for this project.`
    );
  }

  const expectedPrefix = `${deriveProjectPrefix(projectId)}_`;
  if (!tableRow.tableName.startsWith(expectedPrefix)) {
    throw new MockApiError(
      403,
      "ISOLATION_VIOLATION",
      "Access to the requested table is not permitted."
    );
  }

  // Confirm the PostgreSQL table actually exists in public schema
  const existsResult = await db.execute(
    sql`SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ${tableRow.tableName}
    ) AS "exists"`
  );
  const tableExists = Boolean(
    (existsResult[0] as { exists?: boolean } | undefined)?.exists
  );
  if (!tableExists) {
    throw new MockApiError(
      404,
      "TABLE_NOT_FOUND",
      `Backing table for entity "${entityName}" does not exist.`
    );
  }

  const metadata = tableRow.structureJson;
  const columnsByName = new Map<string, GeneratedColumnMetadata>();
  for (const col of metadata.columns) {
    columnsByName.set(col.name, col);
  }

  const primaryKeyColumn = metadata.columns.find((col) => col.primaryKey);
  if (!primaryKeyColumn) {
    throw new MockApiError(
      500,
      "INVALID_ENTITY_METADATA",
      `Entity "${entityName}" does not have a primary key configured.`
    );
  }

  return {
    projectId,
    entityName,
    tableName: tableRow.tableName,
    primaryKeyColumn,
    metadata,
    columnsByName,
  };
}
