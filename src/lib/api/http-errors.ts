import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DatabaseNotConfiguredError } from "@/db";
import { UnauthorizedError } from "@/lib/auth/require-auth";
import {
  AiModelUnavailableError,
  AiNotConfiguredError,
  AiRateLimitError,
  AiServiceUnavailableError,
  InvalidAiOutputError,
} from "@/lib/ai/types";
import {
  DatabaseAlreadyGeneratedError,
  GeneratedEntityNotFoundError,
  SchemaModificationUnsupportedError,
} from "@/lib/api/database-gen-service";
import {
  DuplicateProjectKeyError,
  ProjectNotFoundError,
} from "@/lib/api/projects-service";
import { SchemaNotFoundError } from "@/lib/api/schemas-service";
import {
  CircularDependencyError,
  InvalidDatabaseGenerationSpecError,
} from "@/lib/db-gen/ddl-builder";
import { UnsafeIdentifierError } from "@/lib/db-gen/identifiers";

const PG_CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "ECONNRESET",
  "28P01", // invalid_password
  "28000", // invalid_authorization_specification
  "3D000", // invalid_catalog_name (database does not exist)
  "57P03", // cannot_connect_now
]);

function isDatabaseConnectivityError(error: unknown): boolean {
  if (error instanceof DatabaseNotConfiguredError) {
    return true;
  }
  if (!error || typeof error !== "object") {
    return false;
  }
  const errObj = error as { code?: unknown; cause?: unknown };
  if (typeof errObj.code === "string" && PG_CONNECTION_ERROR_CODES.has(errObj.code)) {
    return true;
  }
  if (errObj.cause && typeof errObj.cause === "object") {
    const causeCode = (errObj.cause as { code?: unknown }).code;
    if (typeof causeCode === "string" && PG_CONNECTION_ERROR_CODES.has(causeCode)) {
      return true;
    }
  }
  return false;
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
      fieldErrors[key] = fieldErrors[key] ?? [];
      fieldErrors[key].push(issue.message);
    }

    return NextResponse.json(
      {
        error: "Validation failed.",
        details: fieldErrors,
      },
      { status: 400 }
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }

  if (
    error instanceof ProjectNotFoundError ||
    error instanceof SchemaNotFoundError ||
    error instanceof GeneratedEntityNotFoundError
  ) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }

  if (
    error instanceof DuplicateProjectKeyError ||
    error instanceof DatabaseAlreadyGeneratedError
  ) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  if (error instanceof SchemaModificationUnsupportedError) {
    return NextResponse.json(
      {
        error: error.message,
        diff: error.diff,
      },
      { status: 409 }
    );
  }

  if (
    error instanceof CircularDependencyError ||
    error instanceof InvalidDatabaseGenerationSpecError ||
    error instanceof UnsafeIdentifierError
  ) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }

  if (error instanceof InvalidAiOutputError) {
    return NextResponse.json(
      {
        error: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
      { status: 422 }
    );
  }

  if (error instanceof AiRateLimitError) {
    const headers: Record<string, string> = {};
    if (
      typeof error.retryAfterSeconds === "number" &&
      error.retryAfterSeconds > 0
    ) {
      headers["Retry-After"] = String(error.retryAfterSeconds);
    }
    return NextResponse.json(
      {
        error: error.message,
        ...(error.retryAfterSeconds
          ? { retryAfterSeconds: error.retryAfterSeconds }
          : {}),
        ...(error.scope ? { scope: error.scope } : {}),
      },
      { status: 429, headers }
    );
  }

  if (
    error instanceof AiNotConfiguredError ||
    error instanceof AiModelUnavailableError ||
    error instanceof AiServiceUnavailableError
  ) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }

  if (isDatabaseConnectivityError(error)) {
    return NextResponse.json(
      {
        error:
          "Database is currently unavailable. Verify DATABASE_URL and PostgreSQL connectivity.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 }
  );
}
