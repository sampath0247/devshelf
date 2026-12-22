import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http-errors";
import {
  createProjectForUser,
  listProjectsForUser,
} from "@/lib/api/projects-service";
import { requireAuthUser } from "@/lib/auth/require-auth";
import { createProjectSchema } from "@/lib/validation/projects";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const data = await listProjectsForUser(user.id);
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser();
    const body = await request.json();
    const parsed = createProjectSchema.parse(body);
    const created = await createProjectForUser(user.id, parsed);

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
