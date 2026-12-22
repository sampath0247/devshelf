import {
  deleteMockRecord,
  getMockRecordById,
  updateMockRecord,
} from "@/lib/mock-api/crud-service";
import { resolveMockEntity } from "@/lib/mock-api/resolver";
import {
  handleMockApiError,
  methodNotAllowedResponse,
  mockSuccess,
} from "@/lib/mock-api/response";
import { runWithSimulation } from "@/lib/mock-api/simulation-pipeline";
import {
  readBoundedJsonBody,
  validateRecordId,
  validateUpdatePayload,
} from "@/lib/mock-api/validation";

type RouteContext = {
  params: Promise<{ projectId: string; entity: string; recordId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { projectId, entity, recordId } = await context.params;
    const resolved = await resolveMockEntity(projectId, entity);
    const validId = validateRecordId(resolved, recordId);

    return await runWithSimulation(resolved.projectId, async () => {
      const record = await getMockRecordById(resolved, validId);
      return mockSuccess(record, 200);
    });
  } catch (error) {
    return handleMockApiError(error);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { projectId, entity, recordId } = await context.params;
    const resolved = await resolveMockEntity(projectId, entity);
    const validId = validateRecordId(resolved, recordId);
    const body = await readBoundedJsonBody(request);
    const validated = validateUpdatePayload(resolved, body, "PUT");

    return await runWithSimulation(resolved.projectId, async () => {
      const updated = await updateMockRecord(resolved, validId, validated);
      return mockSuccess(updated, 200);
    });
  } catch (error) {
    return handleMockApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { projectId, entity, recordId } = await context.params;
    const resolved = await resolveMockEntity(projectId, entity);
    const validId = validateRecordId(resolved, recordId);
    const body = await readBoundedJsonBody(request);
    const validated = validateUpdatePayload(resolved, body, "PATCH");

    return await runWithSimulation(resolved.projectId, async () => {
      const updated = await updateMockRecord(resolved, validId, validated);
      return mockSuccess(updated, 200);
    });
  } catch (error) {
    return handleMockApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { projectId, entity, recordId } = await context.params;
    const resolved = await resolveMockEntity(projectId, entity);
    const validId = validateRecordId(resolved, recordId);

    return await runWithSimulation(resolved.projectId, async () => {
      const deleted = await deleteMockRecord(resolved, validId);
      return mockSuccess(deleted, 200);
    });
  } catch (error) {
    return handleMockApiError(error);
  }
}

export async function POST() {
  return methodNotAllowedResponse("POST", ["GET", "PUT", "PATCH", "DELETE"]);
}
