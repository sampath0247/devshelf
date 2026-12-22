import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http-errors";
import {
  getSimulationConfigForUser,
  resetSimulationConfig,
  upsertSimulationConfig,
} from "@/lib/api/simulation-service";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { projectIdSchema } from "@/lib/validation/projects";
import { simulationConfigSchema } from "@/lib/validation/simulation";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const projectId = projectIdSchema.parse(id);
    const config = await getSimulationConfigForUser(projectId, user.id);

    return NextResponse.json({ data: config }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const projectId = projectIdSchema.parse(id);
    const body = await request.json();
    const parsed = simulationConfigSchema.parse(body);
    const saved = await upsertSimulationConfig(projectId, user.id, parsed);

    return NextResponse.json({ data: saved }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const projectId = projectIdSchema.parse(id);
    const reset = await resetSimulationConfig(projectId, user.id);

    return NextResponse.json({ data: reset }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
