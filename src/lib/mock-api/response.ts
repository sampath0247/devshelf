import { NextResponse } from "next/server";
import { DatabaseNotConfiguredError } from "@/db";
import { ProjectNotFoundError } from "@/lib/api/projects-service";
import { MockApiError } from "@/lib/mock-api/resolver";

const PG_CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "ECONNRESET",
  "28P01",
  "28000",
  "3D000",
  "57P03",
]);

function isDbUnavailable(error: unknown): boolean {
  if (error instanceof DatabaseNotConfiguredError) return true;
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; cause?: unknown };
  if (typeof e.code === "string" && PG_CONNECTION_ERROR_CODES.has(e.code)) {
    return true;
  }
  if (e.cause && typeof e.cause === "object") {
    const c = (e.cause as { code?: unknown }).code;
    if (typeof c === "string" && PG_CONNECTION_ERROR_CODES.has(c)) return true;
  }
  return false;
}

export function mockSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function mockCollection<T>(
  data: T[],
  pagination: { total: number; limit: number; offset: number }
) {
  return NextResponse.json(
    {
      success: true,
      data,
      pagination: {
        ...pagination,
        hasMore: pagination.offset + data.length < pagination.total,
      },
    },
    { status: 200 }
  );
}

export function methodNotAllowedResponse(method: string, allowed: string[]) {
  return NextResponse.json(
    {
      success: false,
      error: "METHOD_NOT_ALLOWED",
      message: `HTTP ${method} is not supported on this endpoint. Allowed: ${allowed.join(", ")}.`,
    },
    {
      status: 405,
      headers: { Allow: allowed.join(", ") },
    }
  );
}

export function handleMockApiError(error: unknown): NextResponse {
  if (error instanceof MockApiError) {
    return NextResponse.json(
      {
        success: false,
        error: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
      { status: error.status }
    );
  }

  if (error instanceof ProjectNotFoundError) {
    return NextResponse.json(
      {
        success: false,
        error: "PROJECT_NOT_FOUND",
        message: error.message,
      },
      { status: 404 }
    );
  }

  if (isDbUnavailable(error)) {
    return NextResponse.json(
      {
        success: false,
        error: "DATABASE_UNAVAILABLE",
        message: "Database service is temporarily unavailable.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      success: false,
      error: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred.",
    },
    { status: 500 }
  );
}
