import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getPgClient } from "@/db";
import { getSimulationConfig } from "@/lib/api/simulation-service";
import type { SimulationConfigInput } from "@/lib/validation/simulation";

const STATUS_MESSAGES: Record<number, string> = {
  400: "Simulated Bad Request error.",
  401: "Simulated Unauthorized error.",
  403: "Simulated Forbidden error.",
  404: "Simulated Not Found error.",
  429: "Simulated Too Many Requests error.",
  500: "Simulated Internal Server Error.",
  502: "Simulated Bad Gateway error.",
  503: "Simulated Service Unavailable error.",
  504: "Simulated Gateway Timeout error.",
};

interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

async function checkAndIncrementRateLimit(
  projectId: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitCheckResult> {
  const client = getPgClient();
  const rows = await client.unsafe(
    `INSERT INTO "rate_limit_windows" ("project_id", "window_start", "request_count", "updated_at")
     VALUES ($1, NOW(), 1, NOW())
     ON CONFLICT ("project_id") DO UPDATE SET
       "window_start" = CASE
         WHEN NOW() >= "rate_limit_windows"."window_start" + make_interval(secs => $2)
         THEN NOW()
         ELSE "rate_limit_windows"."window_start"
       END,
       "request_count" = CASE
         WHEN NOW() >= "rate_limit_windows"."window_start" + make_interval(secs => $2)
         THEN 1
         ELSE "rate_limit_windows"."request_count" + 1
       END,
       "updated_at" = NOW()
     RETURNING
       "request_count",
       GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("window_start" + make_interval(secs => $2) - NOW()))))::int AS "reset_seconds"`,
    [projectId, windowSeconds] as never[]
  );

  const row = rows[0] as
    | { request_count?: number; reset_seconds?: number }
    | undefined;
  const count = Number(row?.request_count ?? 1);
  const resetSeconds = Math.max(1, Number(row?.reset_seconds ?? windowSeconds));

  return {
    allowed: count <= maxRequests,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - count),
    resetSeconds,
  };
}

function attachRateLimitHeaders(
  headers: Record<string, string>,
  rl: RateLimitCheckResult | null
) {
  if (!rl) return;
  headers["X-RateLimit-Limit"] = String(rl.limit);
  headers["X-RateLimit-Remaining"] = String(rl.remaining);
  headers["X-RateLimit-Reset"] = String(rl.resetSeconds);
}

function computeRandomDelayMs(config: SimulationConfigInput): number {
  if (!config.latencyEnabled) return 0;
  if (config.latencyMinMs >= config.latencyMaxMs) {
    return config.latencyMinMs;
  }
  return randomInt(config.latencyMinMs, config.latencyMaxMs + 1);
}

function sleepAsync(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs Phase 7 simulation pipeline AFTER project/entity resolution and request validation,
 * and BEFORE executing the real Phase 5 CRUD operation:
 *   1. Rate limiting (atomic PostgreSQL counter per project)
 *   2. Custom error (precedence over random error) / Random error
 *   3. Non-blocking artificial latency
 *   4. Real Phase 5 CRUD execution + response header decoration
 */
export async function runWithSimulation(
  projectId: string,
  executeRealCrud: () => Promise<NextResponse>
): Promise<NextResponse> {
  const config = await getSimulationConfig(projectId);

  let rateLimitResult: RateLimitCheckResult | null = null;
  if (config.rateLimitEnabled) {
    rateLimitResult = await checkAndIncrementRateLimit(
      projectId,
      config.rateLimitMaxRequests,
      config.rateLimitWindowSeconds
    );

    if (!rateLimitResult.allowed) {
      const headers: Record<string, string> = {
        "Retry-After": String(rateLimitResult.resetSeconds),
        "X-DevShelf-Simulated": "true",
        "X-DevShelf-Simulation-Type": "rate-limit",
      };
      attachRateLimitHeaders(headers, rateLimitResult);

      return NextResponse.json(
        {
          success: false,
          error: "RATE_LIMIT_EXCEEDED",
          message: `Rate limit exceeded (${rateLimitResult.limit} requests per ${config.rateLimitWindowSeconds}s). Retry after ${rateLimitResult.resetSeconds}s.`,
          simulated: true,
        },
        { status: 429, headers }
      );
    }
  }

  // Custom error takes precedence over random error for predictable behavior
  if (config.customErrorEnabled) {
    const headers: Record<string, string> = {
      "X-DevShelf-Simulated": "true",
      "X-DevShelf-Simulation-Type": "custom-error",
    };
    attachRateLimitHeaders(headers, rateLimitResult);

    return NextResponse.json(
      {
        success: false,
        error: "SIMULATED_CUSTOM_ERROR",
        message: config.customErrorMessage,
        simulated: true,
      },
      { status: config.customErrorStatus, headers }
    );
  }

  if (
    config.randomErrorEnabled &&
    config.randomErrorProbability > 0 &&
    Math.random() * 100 < config.randomErrorProbability
  ) {
    const headers: Record<string, string> = {
      "X-DevShelf-Simulated": "true",
      "X-DevShelf-Simulation-Type": "random-error",
    };
    attachRateLimitHeaders(headers, rateLimitResult);

    return NextResponse.json(
      {
        success: false,
        error: "SIMULATED_RANDOM_ERROR",
        message:
          STATUS_MESSAGES[config.randomErrorStatus] ??
          "Simulated API failure.",
        simulated: true,
      },
      { status: config.randomErrorStatus, headers }
    );
  }

  const delayMs = computeRandomDelayMs(config);
  if (delayMs > 0) {
    await sleepAsync(delayMs);
  }

  const realResponse = await executeRealCrud();

  if (rateLimitResult) {
    realResponse.headers.set(
      "X-RateLimit-Limit",
      String(rateLimitResult.limit)
    );
    realResponse.headers.set(
      "X-RateLimit-Remaining",
      String(rateLimitResult.remaining)
    );
    realResponse.headers.set(
      "X-RateLimit-Reset",
      String(rateLimitResult.resetSeconds)
    );
  }

  if (delayMs > 0) {
    realResponse.headers.set("X-DevShelf-Simulated", "true");
    realResponse.headers.set("X-DevShelf-Simulation-Type", "latency");
    realResponse.headers.set("X-DevShelf-Latency-Ms", String(delayMs));
  }

  return realResponse;
}
