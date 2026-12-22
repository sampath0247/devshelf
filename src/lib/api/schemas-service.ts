import { and, desc, eq, max } from "drizzle-orm";
import { getDb } from "@/db";
import {
  schemaDefinitions,
  type SchemaDefinitionRow,
} from "@/db/schema/schema-definitions";
import { getProjectByIdForUser } from "@/lib/api/projects-service";
import type { GeneratedSchemaSpec } from "@/lib/validation/schema-definition";

export class SchemaNotFoundError extends Error {
  constructor(schemaId: string) {
    super(`Schema definition "${schemaId}" was not found for this project.`);
    this.name = "SchemaNotFoundError";
  }
}

export async function saveSchemaDefinition(params: {
  projectId: string;
  userId: string;
  schemaName: string;
  prompt: string;
  schemaJson: GeneratedSchemaSpec;
}): Promise<SchemaDefinitionRow> {
  await getProjectByIdForUser(params.projectId, params.userId);
  const db = getDb();

  return db.transaction(async (tx) => {
    const [latest] = await tx
      .select({ maxVersion: max(schemaDefinitions.version) })
      .from(schemaDefinitions)
      .where(eq(schemaDefinitions.projectId, params.projectId));

    const nextVersion = (latest?.maxVersion ?? 0) + 1;

    const [created] = await tx
      .insert(schemaDefinitions)
      .values({
        projectId: params.projectId,
        schemaName: params.schemaName,
        prompt: params.prompt,
        schemaJson: params.schemaJson,
        version: nextVersion,
      })
      .returning();

    return created;
  });
}

export async function listSchemasForProject(
  projectId: string,
  userId: string
): Promise<SchemaDefinitionRow[]> {
  await getProjectByIdForUser(projectId, userId);
  const db = getDb();

  return db
    .select()
    .from(schemaDefinitions)
    .where(eq(schemaDefinitions.projectId, projectId))
    .orderBy(desc(schemaDefinitions.version));
}

export async function getSchemaByIdForProject(
  projectId: string,
  schemaId: string,
  userId: string
): Promise<SchemaDefinitionRow> {
  await getProjectByIdForUser(projectId, userId);
  const db = getDb();

  const [row] = await db
    .select()
    .from(schemaDefinitions)
    .where(
      and(
        eq(schemaDefinitions.id, schemaId),
        eq(schemaDefinitions.projectId, projectId)
      )
    )
    .limit(1);

  if (!row) {
    throw new SchemaNotFoundError(schemaId);
  }

  return row;
}
