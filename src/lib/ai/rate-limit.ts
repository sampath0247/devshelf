import { getPgClient } from "@/db";
import { AiRateLimitError } from "@/lib/ai/types";
import { checkAuthRateLimit } from "@/lib/auth/rate-limit";

const DEFAULT_USER_RPM = 5;
const DEFAULT_USER_RPD = 25;
const DEFAULT_IP_RPM = 10;
const DEFAULT_GLOBAL_RPM = 8;
const DEFAULT_GLOBAL_RPD = 80;
const DEFAULT_PROVIDER_COOLDOWN_SECONDS = 60;

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  maxAllowed: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maxAllowed);
}

export interface AiUsageLimitConfig {
  enabled: boolean;
  userRpm: number;
  userRpd: number;
  ipRpm: number;
  globalRpm: number;
  globalRpd: number;
}

export function getAiUsageLimitConfig(): AiUsageLimitConfig {
  return {
    enabled:
      process.env.AI_USAGE_LIMITS_ENABLED?.trim().toLowerCase() !== "false",
    userRpm: parsePositiveInt(process.env.AI_USER_RPM, DEFAULT_USER_RPM, 60),
    userRpd: parsePositiveInt(process.env.AI_USER_RPD, DEFAULT_USER_RPD, 1000),
    ipRpm: parsePositiveInt(process.env.AI_IP_RPM, DEFAULT_IP_RPM, 120),
    globalRpm: parsePositiveInt(
      process.env.AI_GLOBAL_RPM,
      DEFAULT_GLOBAL_RPM,
      300
    ),
    globalRpd: parsePositiveInt(
      process.env.AI_GLOBAL_RPD,
      DEFAULT_GLOBAL_RPD,
      5000
    ),
  };
}

/**
 * Checks whether an upstream provider recently returned a quota/rate-limit error
 * so DevShelf stops further upstream calls until the cooldown expires.
 */
async function ensureProviderNotInCooldown(): Promise<void> {
  const client = getPgClient();
  const rows = await client.unsafe(
    `SELECT GREATEST(0, CEIL(EXTRACT(EPOCH FROM ("window_start" - NOW()))))::int AS "remaining"
     FROM "auth_rate_limits"
     WHERE "key" = 'ai:provider:cooldown'
       AND "window_start" > NOW()
     LIMIT 1`
  );
  const remaining = Number(
    (rows[0] as { remaining?: number } | undefined)?.remaining ?? 0
  );
  if (remaining > 0) {
    throw new AiRateLimitError(
      `Shared free AI quota is temporarily exhausted. Please wait ${remaining}s and try again.`,
      remaining,
      "provider"
    );
  }
}

export async function recordProviderQuotaExhausted(
  retryAfterSeconds = DEFAULT_PROVIDER_COOLDOWN_SECONDS
): Promise<void> {
  const cooldown = Math.max(10, Math.min(retryAfterSeconds, 3600));
  const client = getPgClient();
  await client.unsafe(
    `INSERT INTO "auth_rate_limits" ("key", "window_start", "attempt_count", "updated_at")
     VALUES ('ai:provider:cooldown', NOW() + make_interval(secs => $1), 1, NOW())
     ON CONFLICT ("key") DO UPDATE SET
       "window_start" = GREATEST("auth_rate_limits"."window_start", NOW() + make_interval(secs => $1)),
       "attempt_count" = "auth_rate_limits"."attempt_count" + 1,
       "updated_at" = NOW()`,
    [cooldown] as never[]
  );
}

/**
 * Enforces PostgreSQL-backed per-user, per-IP, and shared global quotas before
 * invoking any AI inference provider. Uses atomic UPSERT counters to prevent
 * concurrent requests from bypassing limits.
 */
export async function checkAiUsageLimits(
  userId: string,
  clientIp = "local"
): Promise<void> {
  const cfg = getAiUsageLimitConfig();
  if (!cfg.enabled) {
    return;
  }

  await ensureProviderNotInCooldown();

  const userMinute = await checkAuthRateLimit(
    `ai:user:${userId}:min`,
    cfg.userRpm,
    60
  );
  if (!userMinute.allowed) {
    throw new AiRateLimitError(
      `Per-user AI rate limit reached (${cfg.userRpm} requests/min). Please wait ${userMinute.retryAfterSeconds}s and try again.`,
      userMinute.retryAfterSeconds,
      "user"
    );
  }

  const userDaily = await checkAuthRateLimit(
    `ai:user:${userId}:day`,
    cfg.userRpd,
    86_400
  );
  if (!userDaily.allowed) {
    throw new AiRateLimitError(
      `Your daily AI generation quota (${cfg.userRpd} requests/day) is exhausted. Please try again later.`,
      userDaily.retryAfterSeconds,
      "user"
    );
  }

  const ipMinute = await checkAuthRateLimit(
    `ai:ip:${clientIp}:min`,
    cfg.ipRpm,
    60
  );
  if (!ipMinute.allowed) {
    throw new AiRateLimitError(
      `Too many AI requests from this IP address. Please wait ${ipMinute.retryAfterSeconds}s and try again.`,
      ipMinute.retryAfterSeconds,
      "user"
    );
  }

  const globalMinute = await checkAuthRateLimit(
    "ai:global:min",
    cfg.globalRpm,
    60
  );
  if (!globalMinute.allowed) {
    throw new AiRateLimitError(
      `Shared free AI service is currently busy. Please wait ${globalMinute.retryAfterSeconds}s and try again.`,
      globalMinute.retryAfterSeconds,
      "global"
    );
  }

  const globalDaily = await checkAuthRateLimit(
    "ai:global:day",
    cfg.globalRpd,
    86_400
  );
  if (!globalDaily.allowed) {
    throw new AiRateLimitError(
      "Shared daily free AI quota is exhausted for today. Generation is paused until the quota resets.",
      globalDaily.retryAfterSeconds,
      "global"
    );
  }
}
