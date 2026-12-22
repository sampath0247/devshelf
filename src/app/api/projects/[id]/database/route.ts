import { NextResponse } from "next/server";
import { listGeneratedDatabase } from "@/lib/api/database-gen-service";
import { handleApiError } from "@/lib/api/http-errors";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { projectIdSchema } from "@/lib/validation/projects";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const validProjectId = projectIdSchema.parse(id);
    const result = await listGeneratedDatabase(validProjectId, user.id);

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
