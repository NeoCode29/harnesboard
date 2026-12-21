import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { inviteBoardMember } from "@/lib/services/board-service";
import { inviteMemberSchema } from "@/lib/validators/board";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = inviteMemberSchema.parse(body);
    const member = await inviteBoardMember(id, actor, input);
    return ok({ member }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
