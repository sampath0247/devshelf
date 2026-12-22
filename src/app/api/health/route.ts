import { NextResponse } from "next/server";
import { getPgClient } from "@/db";
import { logServerEvent } from "@/lib/logger";

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    const client = getPgClient();
    await client.unsafe("SELECT 1");

    return NextResponse.json(
      {
        status: "ok",
        database: "connected",
        timestamp,
      },
      { status: 200 }
    );
  } catch (error) {
    logServerEvent("error", "health_check_failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });

    return NextResponse.json(
      {
        status: "degraded",
        database: "unavailable",
        timestamp,
      },
      { status: 503 }
    );
  }
}
