import { NextResponse } from "next/server";
import {
  checkAiUsageLimits,
  recordProviderQuotaExhausted,
} from "@/lib/ai/rate-limit";
import { generateSchemaFromPrompt } from "@/lib/ai/schema-generator";
import { AiRateLimitError } from "@/lib/ai/types";
import { handleApiError } from "@/lib/api/http-errors";
import { getProjectByIdForUser } from "@/lib/api/projects-service";
import { saveSchemaDefinition } from "@/lib/api/schemas-service";
import { extractClientIp } from "@/lib/auth/rate-limit";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { projectIdSchema } from "@/lib/validation/projects";
import { generateSchemaRequestSchema } from "@/lib/validation/schema-definition";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const projectId = projectIdSchema.parse(id);

    const body = await request.json();
    const { prompt, schemaName } = generateSchemaRequestSchema.parse(body);

    const project = await getProjectByIdForUser(projectId, user.id);

    const clientIp = extractClientIp(request.headers);
    await checkAiUsageLimits(user.id, clientIp);

    let generationResult;
    try {
      generationResult = await generateSchemaFromPrompt({
        prompt,
        projectName: project.name,
        projectDescription: project.description,
        schemaName,
      });
    } catch (error) {
      if (error instanceof AiRateLimitError && error.scope === "provider") {
        await recordProviderQuotaExhausted(error.retryAfterSeconds);
      }
      throw error;
    }

    const { schema, model, provider } = generationResult;

    const saved = await saveSchemaDefinition({
      projectId: project.id,
      userId: user.id,
      schemaName: schemaName ?? schema.schemaName,
      prompt,
      schemaJson: schema,
    });

    return NextResponse.json(
      {
        data: saved,
        meta: { provider, model },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
