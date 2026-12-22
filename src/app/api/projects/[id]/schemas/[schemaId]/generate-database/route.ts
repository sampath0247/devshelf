import { NextResponse } from "next/server";
import { generateDatabaseForSchema } from "@/lib/api/database-gen-service";
import { handleApiError } from "@/lib/api/http-errors";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { projectIdSchema } from "@/lib/validation/projects";
import { schemaIdSchema } from "@/lib/validation/schema-definition";

type RouteContext = {
  params: Promise<{ id: string; schemaId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id, schemaId } = await context.params;
    const validProjectId = projectIdSchema.parse(id);
    const validSchemaId = schemaIdSchema.parse(schemaId);

    const result = await generateDatabaseForSchema(
      validProjectId,
      validSchemaId,
      user.id
    );

    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
