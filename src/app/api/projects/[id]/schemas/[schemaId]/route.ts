import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http-errors";
import { getSchemaByIdForProject } from "@/lib/api/schemas-service";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { projectIdSchema } from "@/lib/validation/projects";
import { schemaIdSchema } from "@/lib/validation/schema-definition";

type RouteContext = {
  params: Promise<{ id: string; schemaId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id, schemaId } = await context.params;
    const validProjectId = projectIdSchema.parse(id);
    const validSchemaId = schemaIdSchema.parse(schemaId);

    const schema = await getSchemaByIdForProject(
      validProjectId,
      validSchemaId,
      user.id
    );

    return NextResponse.json({ data: schema }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
