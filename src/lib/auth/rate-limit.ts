import { getPgClient } from "@/db";

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "local";
}

export async function checkAuthRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const client = getPgClient();
  const rows = await client.unsafe(
    `INSERT INTO "auth_rate_limits" ("key", "window_start", "attempt_count", "updated_at")
     VALUES ($1, NOW(), 1, NOW())
     ON CONFLICT ("key") DO UPDATE SET
       "window_start" = CASE
         WHEN NOW() >= "auth_rate_limits"."window_start" + make_interval(secs => $2)
         THEN NOW()
         ELSE "auth_rate_limits"."window_start"
       END,
       "attempt_count" = CASE
         WHEN NOW() >= "auth_rate_limits"."window_start" + make_interval(secs => $2)
         THEN 1
         ELSE "auth_rate_limits"."attempt_count" + 1
       END,
       "updated_at" = NOW()
     RETURNING
       "attempt_count",
       GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("window_start" + make_interval(secs => $2) - NOW()))))::int AS "retry_after"`,
    [key.slice(0, 255), windowSeconds] as never[]
  );

  const row = rows[0] as
    | { attempt_count?: number; retry_after?: number }
    | undefined;
  const count = Number(row?.attempt_count ?? 1);
  const retryAfterSeconds = Math.max(1, Number(row?.retry_after ?? windowSeconds));

  return {
    allowed: count <= maxAttempts,
    retryAfterSeconds,
  };
}
