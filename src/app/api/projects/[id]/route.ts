import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http-errors";
import {
  deleteProjectForUser,
  getProjectByIdForUser,
  updateProjectForUser,
} from "@/lib/api/projects-service";
import { requireAuthUser } from "@/lib/auth/require-auth";
import {
  projectIdSchema,
  updateProjectSchema,
} from "@/lib/validation/projects";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const validId = projectIdSchema.parse(id);
    const project = await getProjectByIdForUser(validId, user.id);

    return NextResponse.json({ data: project }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const validId = projectIdSchema.parse(id);
    const body = await request.json();
    const parsed = updateProjectSchema.parse(body);
    const updated = await updateProjectForUser(validId, user.id, parsed);

    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const validId = projectIdSchema.parse(id);
    const deleted = await deleteProjectForUser(validId, user.id);

    return NextResponse.json(
      { data: deleted, message: "Project deleted." },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
