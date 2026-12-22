import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  rateLimitWindows,
  simulationConfigs,
  type SimulationConfigRow,
} from "@/db/schema/simulation";
import {
  getProjectById,
  getProjectByIdForUser,
} from "@/lib/api/projects-service";
import {
  DEFAULT_SIMULATION_CONFIG,
  isSupportedSimulatedStatus,
  type SimulationConfigInput,
} from "@/lib/validation/simulation";

export interface SimulationConfigDto extends SimulationConfigInput {
  projectId: string;
  updatedAt: string | null;
}

function toSimulationDto(row: SimulationConfigRow): SimulationConfigDto {
  return {
    projectId: row.projectId,
    latencyEnabled: row.latencyEnabled,
    latencyMinMs: row.latencyMinMs,
    latencyMaxMs: row.latencyMaxMs,
    randomErrorEnabled: row.randomErrorEnabled,
    randomErrorProbability: row.randomErrorProbability,
    randomErrorStatus: isSupportedSimulatedStatus(row.randomErrorStatus)
      ? row.randomErrorStatus
      : 500,
    customErrorEnabled: row.customErrorEnabled,
    customErrorStatus: isSupportedSimulatedStatus(row.customErrorStatus)
      ? row.customErrorStatus
      : 503,
    customErrorMessage: row.customErrorMessage,
    rateLimitEnabled: row.rateLimitEnabled,
    rateLimitMaxRequests: row.rateLimitMaxRequests,
    rateLimitWindowSeconds: row.rateLimitWindowSeconds,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getSimulationConfig(
  projectId: string
): Promise<SimulationConfigDto> {
  await getProjectById(projectId);
  const db = getDb();

  const [row] = await db
    .select()
    .from(simulationConfigs)
    .where(eq(simulationConfigs.projectId, projectId))
    .limit(1);

  if (!row) {
    return {
      projectId,
      ...DEFAULT_SIMULATION_CONFIG,
      updatedAt: null,
    };
  }

  return toSimulationDto(row);
}

export async function getSimulationConfigForUser(
  projectId: string,
  userId: string
): Promise<SimulationConfigDto> {
  await getProjectByIdForUser(projectId, userId);
  return getSimulationConfig(projectId);
}

export async function upsertSimulationConfig(
  projectId: string,
  userId: string,
  input: SimulationConfigInput
): Promise<SimulationConfigDto> {
  await getProjectByIdForUser(projectId, userId);
  const db = getDb();

  const [saved] = await db.transaction(async (tx) => {
    const upserted = await tx
      .insert(simulationConfigs)
      .values({
        projectId,
        ...input,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: simulationConfigs.projectId,
        set: {
          ...input,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Reset active rate-limit counter when config is updated
    await tx
      .delete(rateLimitWindows)
      .where(eq(rateLimitWindows.projectId, projectId));

    return upserted;
  });

  return toSimulationDto(saved);
}

export async function resetSimulationConfig(
  projectId: string,
  userId: string
): Promise<SimulationConfigDto> {
  return upsertSimulationConfig(projectId, userId, DEFAULT_SIMULATION_CONFIG);
}
