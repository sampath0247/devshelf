import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http-errors";
import { listSchemasForProject } from "@/lib/api/schemas-service";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { projectIdSchema } from "@/lib/validation/projects";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const projectId = projectIdSchema.parse(id);
    const schemas = await listSchemasForProject(projectId, user.id);

    return NextResponse.json({ data: schemas }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
