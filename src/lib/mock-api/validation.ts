import { z } from "zod";
import type { GeneratedColumnMetadata } from "@/db/schema/generated-tables";
import { MockApiError, type ResolvedMockEntity } from "@/lib/mock-api/resolver";

const MAX_BODY_BYTES = 100 * 1024; // 100 KB
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

const RESERVED_QUERY_KEYS = new Set(["limit", "offset", "sortBy", "sortOrder"]);

function buildColumnValueSchema(col: GeneratedColumnMetadata): z.ZodTypeAny {
  let base: z.ZodTypeAny;

  switch (col.logicalType) {
    case "uuid":
      base = z.string().uuid(`"${col.name}" must be a valid UUID.`);
      break;
    case "integer":
      base = z
        .number({ error: `"${col.name}" must be an integer.` })
        .int(`"${col.name}" must be an integer.`);
      break;
    case "float":
    case "decimal":
      base = z
        .number({ error: `"${col.name}" must be a finite number.` })
        .refine((n) => Number.isFinite(n), `"${col.name}" must be finite.`);
      break;
    case "boolean":
      base = z.boolean({ error: `"${col.name}" must be a boolean.` });
      break;
    case "date":
      base = z
        .string({ error: `"${col.name}" must be a YYYY-MM-DD date string.` })
        .regex(/^\d{4}-\d{2}-\d{2}$/, `"${col.name}" must use YYYY-MM-DD format.`)
        .refine((v) => !Number.isNaN(Date.parse(v)), `"${col.name}" is not a valid date.`);
      break;
    case "timestamp":
      base = z
        .string({ error: `"${col.name}" must be an ISO timestamp string.` })
        .refine((v) => !Number.isNaN(Date.parse(v)), `"${col.name}" is not a valid timestamp.`);
      break;
    case "json":
      base = z.union(
        [z.record(z.string(), z.unknown()), z.array(z.unknown())],
        { error: `"${col.name}" must be a JSON object or array.` }
      );
      break;
    case "text":
      base = z.string({ error: `"${col.name}" must be a string.` }).max(20_000);
      break;
    case "string":
    default:
      base = z.string({ error: `"${col.name}" must be a string.` }).max(4000);
      break;
  }

  return col.nullable ? base.nullable() : base;
}

export async function readBoundedJsonBody(request: Request): Promise<Record<string, unknown>> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      throw new MockApiError(
        413,
        "PAYLOAD_TOO_LARGE",
        `Request body exceeds the ${MAX_BODY_BYTES / 1024}KB limit.`
      );
    }
  }

  const rawText = await request.text();
  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    throw new MockApiError(
      413,
      "PAYLOAD_TOO_LARGE",
      `Request body exceeds the ${MAX_BODY_BYTES / 1024}KB limit.`
    );
  }

  if (!rawText.trim()) {
    throw new MockApiError(400, "EMPTY_BODY", "JSON request body is required.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new MockApiError(400, "INVALID_JSON", "Malformed JSON request body.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new MockApiError(
      400,
      "INVALID_JSON_OBJECT",
      "Request body must be a JSON object."
    );
  }

  return parsed as Record<string, unknown>;
}

export function validateCreatePayload(
  entity: ResolvedMockEntity,
  body: Record<string, unknown>
): Record<string, unknown> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const col of entity.metadata.columns) {
    if (col.primaryKey && col.logicalType === "uuid") {
      // Primary key UUIDs are server-generated; reject client-supplied PK overrides
      continue;
    }

    const valueSchema = buildColumnValueSchema(col);
    const hasDefault = col.defaultValue !== undefined && col.defaultValue !== null;
    shape[col.name] = col.nullable || hasDefault ? valueSchema.optional() : valueSchema;
  }

  const strictSchema = z.object(shape).strict();
  const result = strictSchema.safeParse(body);

  if (!result.success) {
    throw new MockApiError(
      422,
      "VALIDATION_ERROR",
      result.error.issues[0]?.message ?? "Request payload failed validation.",
      result.error.issues.map((i) => ({
        path: i.path.join(".") || "_body",
        message: i.message,
      }))
    );
  }

  return result.data;
}

export function validateUpdatePayload(
  entity: ResolvedMockEntity,
  body: Record<string, unknown>,
  mode: "PUT" | "PATCH"
): Record<string, unknown> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const col of entity.metadata.columns) {
    if (col.primaryKey) {
      // Never allow changing primary keys
      continue;
    }

    const valueSchema = buildColumnValueSchema(col);
    if (mode === "PUT") {
      const hasDefault = col.defaultValue !== undefined && col.defaultValue !== null;
      shape[col.name] = col.nullable || hasDefault ? valueSchema.optional() : valueSchema;
    } else {
      shape[col.name] = valueSchema.optional();
    }
  }

  const strictSchema = z.object(shape).strict();
  const result = strictSchema.safeParse(body);

  if (!result.success) {
    throw new MockApiError(
      422,
      "VALIDATION_ERROR",
      result.error.issues[0]?.message ?? "Update payload failed validation.",
      result.error.issues.map((i) => ({
        path: i.path.join(".") || "_body",
        message: i.message,
      }))
    );
  }

  const validated = { ...result.data };

  if (mode === "PUT") {
    // Full replacement: nullable omitted fields reset to null
    for (const col of entity.metadata.columns) {
      if (col.primaryKey) continue;
      if (validated[col.name] === undefined && col.nullable) {
        validated[col.name] = null;
      }
    }
  } else if (Object.keys(validated).length === 0) {
    throw new MockApiError(
      400,
      "EMPTY_UPDATE",
      "PATCH request must include at least one permitted field."
    );
  }

  return validated;
}

export function validateRecordId(
  entity: ResolvedMockEntity,
  rawRecordId: string
): string | number {
  const pk = entity.primaryKeyColumn;
  if (pk.logicalType === "uuid") {
    const parsed = z.string().uuid().safeParse(rawRecordId);
    if (!parsed.success) {
      throw new MockApiError(400, "INVALID_RECORD_ID", "Invalid UUID record ID.");
    }
    return parsed.data;
  }

  if (pk.logicalType === "integer") {
    const num = Number(rawRecordId);
    if (!Number.isInteger(num) || num < 0) {
      throw new MockApiError(400, "INVALID_RECORD_ID", "Invalid integer record ID.");
    }
    return num;
  }

  if (!rawRecordId || rawRecordId.length > 255) {
    throw new MockApiError(400, "INVALID_RECORD_ID", "Invalid record ID.");
  }
  return rawRecordId;
}

export interface ParsedCollectionQuery {
  limit: number;
  offset: number;
  sortBy: string;
  sortOrder: "asc" | "desc";
  filters: Array<{ column: GeneratedColumnMetadata; value: unknown }>;
}

function coerceQueryFilterValue(
  col: GeneratedColumnMetadata,
  rawValue: string
): unknown {
  switch (col.logicalType) {
    case "uuid": {
      const parsed = z.string().uuid().safeParse(rawValue);
      if (!parsed.success) {
        throw new MockApiError(400, "INVALID_FILTER", `Filter "${col.name}" must be a valid UUID.`);
      }
      return parsed.data;
    }
    case "integer": {
      const n = Number(rawValue);
      if (!Number.isInteger(n)) {
        throw new MockApiError(400, "INVALID_FILTER", `Filter "${col.name}" must be an integer.`);
      }
      return n;
    }
    case "float":
    case "decimal": {
      const n = Number(rawValue);
      if (!Number.isFinite(n)) {
        throw new MockApiError(400, "INVALID_FILTER", `Filter "${col.name}" must be a number.`);
      }
      return n;
    }
    case "boolean": {
      if (rawValue === "true") return true;
      if (rawValue === "false") return false;
      throw new MockApiError(400, "INVALID_FILTER", `Filter "${col.name}" must be true or false.`);
    }
    default:
      return rawValue;
  }
}

export function parseCollectionQuery(
  entity: ResolvedMockEntity,
  searchParams: URLSearchParams
): ParsedCollectionQuery {
  let limit = DEFAULT_LIMIT;
  const rawLimit = searchParams.get("limit");
  if (rawLimit !== null) {
    const parsedLimit = Number(rawLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LIMIT) {
      throw new MockApiError(
        400,
        "INVALID_PAGINATION",
        `Query parameter "limit" must be an integer between 1 and ${MAX_LIMIT}.`
      );
    }
    limit = parsedLimit;
  }

  let offset = 0;
  const rawOffset = searchParams.get("offset");
  if (rawOffset !== null) {
    const parsedOffset = Number(rawOffset);
    if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
      throw new MockApiError(
        400,
        "INVALID_PAGINATION",
        'Query parameter "offset" must be a non-negative integer.'
      );
    }
    offset = parsedOffset;
  }

  const rawSortBy = searchParams.get("sortBy");
  let sortBy = entity.primaryKeyColumn.name;
  if (rawSortBy !== null) {
    if (!entity.columnsByName.has(rawSortBy)) {
      throw new MockApiError(
        400,
        "INVALID_SORT_COLUMN",
        `Sort column "${rawSortBy}" does not exist on entity "${entity.entityName}".`
      );
    }
    sortBy = rawSortBy;
  }

  const rawSortOrder = searchParams.get("sortOrder");
  let sortOrder: "asc" | "desc" = "asc";
  if (rawSortOrder !== null) {
    const lower = rawSortOrder.toLowerCase();
    if (lower !== "asc" && lower !== "desc") {
      throw new MockApiError(
        400,
        "INVALID_SORT_ORDER",
        'Query parameter "sortOrder" must be "asc" or "desc".'
      );
    }
    sortOrder = lower;
  }

  const filters: Array<{ column: GeneratedColumnMetadata; value: unknown }> = [];
  for (const [key, value] of searchParams.entries()) {
    if (RESERVED_QUERY_KEYS.has(key)) continue;
    const col = entity.columnsByName.get(key);
    if (!col) {
      throw new MockApiError(
        400,
        "INVALID_FILTER_COLUMN",
        `Filter column "${key}" does not exist on entity "${entity.entityName}".`
      );
    }
    filters.push({
      column: col,
      value: coerceQueryFilterValue(col, value),
    });
  }

  return { limit, offset, sortBy, sortOrder, filters };
}
