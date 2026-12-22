import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema/users";
import { handleApiError } from "@/lib/api/http-errors";
import { hashPassword } from "@/lib/auth/password";
import { checkAuthRateLimit, extractClientIp } from "@/lib/auth/rate-limit";
import { registerSchema } from "@/lib/validation/auth";

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request.headers);
    const rl = await checkAuthRateLimit(`register:${ip}`, 10, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many registration attempts. Retry after ${rl.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json();
    const parsed = registerSchema.parse(body);

    const db = getDb();
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, parsed.email))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.password);
    try {
      const [created] = await db
        .insert(users)
        .values({
          name: parsed.name,
          email: parsed.email,
          passwordHash,
          role: "user",
        })
        .returning({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        });

      return NextResponse.json({ data: created }, { status: 201 });
    } catch (insertError) {
      const errObj =
        insertError && typeof insertError === "object"
          ? (insertError as { code?: unknown; cause?: { code?: unknown } })
          : null;
      if (errObj?.code === "23505" || errObj?.cause?.code === "23505") {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
      throw insertError;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
