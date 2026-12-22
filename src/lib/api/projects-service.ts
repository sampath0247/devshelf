import { randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { generatedTables } from "@/db/schema/generated-tables";
import { projects, type ProjectRow } from "@/db/schema/projects";
import { quoteIdent } from "@/lib/db-gen/identifiers";
import type {
  CreateProjectInput,
  UpdateProjectInput,
} from "@/lib/validation/projects";

export class ProjectNotFoundError extends Error {
  constructor(id: string) {
    super(`Project "${id}" was not found.`);
    this.name = "ProjectNotFoundError";
  }
}

export class DuplicateProjectKeyError extends Error {
  constructor() {
    super("A project with this projectKey already exists.");
    this.name = "DuplicateProjectKeyError";
  }
}

function generateProjectKey(name: string): string {
  const baseSlug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);

  const suffix = randomBytes(4).toString("hex");
  return baseSlug ? `${baseSlug}-${suffix}` : `project-${suffix}`;
}

function isPgUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  return code === "23505";
}

export async function listProjectsForUser(userId: string): Promise<ProjectRow[]> {
  const db = getDb();
  return db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt));
}

/**
 * Public lookup used ONLY by /api/mock/[projectId]/... to verify project existence.
 * Never use this in private management routes.
 */
export async function getProjectById(id: string): Promise<ProjectRow> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  if (!row) {
    throw new ProjectNotFoundError(id);
  }

  return row;
}

export async function getProjectByIdForUser(
  id: string,
  userId: string
): Promise<ProjectRow> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .limit(1);

  if (!row) {
    throw new ProjectNotFoundError(id);
  }

  return row;
}

export async function createProjectForUser(
  userId: string,
  input: CreateProjectInput
): Promise<ProjectRow> {
  const db = getDb();
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const projectKey = generateProjectKey(input.name);
    try {
      const [created] = await db
        .insert(projects)
        .values({
          userId,
          name: input.name,
          description: input.description,
          projectKey,
        })
        .returning();

      return created;
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        if (attempt === maxAttempts) {
          throw new DuplicateProjectKeyError();
        }
        continue;
      }
      throw error;
    }
  }

  throw new DuplicateProjectKeyError();
}

export async function updateProjectForUser(
  id: string,
  userId: string,
  input: UpdateProjectInput
): Promise<ProjectRow> {
  const db = getDb();

  const updateValues: Partial<{
    name: string;
    description: string;
    updatedAt: Date;
  }> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) {
    updateValues.name = input.name;
  }
  if (input.description !== undefined) {
    updateValues.description = input.description;
  }

  const [updated] = await db
    .update(projects)
    .set(updateValues)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .returning();

  if (!updated) {
    throw new ProjectNotFoundError(id);
  }

  return updated;
}

export async function deleteProjectForUser(
  id: string,
  userId: string
): Promise<ProjectRow> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(projects)
      .where(and(eq(projects.id, id), eq(projects.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new ProjectNotFoundError(id);
    }

    const projectTables = await tx
      .select({ tableName: generatedTables.tableName })
      .from(generatedTables)
      .where(eq(generatedTables.projectId, existing.id));

    for (const row of projectTables) {
      await tx.execute(
        sql.raw(`DROP TABLE IF EXISTS ${quoteIdent(row.tableName)} CASCADE;`)
      );
    }

    const [deleted] = await tx
      .delete(projects)
      .where(and(eq(projects.id, existing.id), eq(projects.userId, userId)))
      .returning();

    if (!deleted) {
      throw new ProjectNotFoundError(id);
    }

    return deleted;
  });
}
