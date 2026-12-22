import { createMockRecord, listMockRecords } from "@/lib/mock-api/crud-service";
import { resolveMockEntity } from "@/lib/mock-api/resolver";
import {
  handleMockApiError,
  methodNotAllowedResponse,
  mockCollection,
  mockSuccess,
} from "@/lib/mock-api/response";
import { runWithSimulation } from "@/lib/mock-api/simulation-pipeline";
import {
  parseCollectionQuery,
  readBoundedJsonBody,
  validateCreatePayload,
} from "@/lib/mock-api/validation";

type RouteContext = {
  params: Promise<{ projectId: string; entity: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const { projectId, entity } = await context.params;
    const resolved = await resolveMockEntity(projectId, entity);
    const { searchParams } = new URL(request.url);
    const query = parseCollectionQuery(resolved, searchParams);

    return await runWithSimulation(resolved.projectId, async () => {
      const { rows, total } = await listMockRecords(resolved, query);
      return mockCollection(rows, {
        total,
        limit: query.limit,
        offset: query.offset,
      });
    });
  } catch (error) {
    return handleMockApiError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { projectId, entity } = await context.params;
    const resolved = await resolveMockEntity(projectId, entity);
    const body = await readBoundedJsonBody(request);
    const validated = validateCreatePayload(resolved, body);

    return await runWithSimulation(resolved.projectId, async () => {
      const created = await createMockRecord(resolved, validated);
      return mockSuccess(created, 201);
    });
  } catch (error) {
    return handleMockApiError(error);
  }
}

export async function PUT() {
  return methodNotAllowedResponse("PUT", ["GET", "POST"]);
}

export async function PATCH() {
  return methodNotAllowedResponse("PATCH", ["GET", "POST"]);
}

export async function DELETE() {
  return methodNotAllowedResponse("DELETE", ["GET", "POST"]);
}
