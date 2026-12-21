import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { removeBoardMember } from "@/lib/services/board-service";

interface RouteContext {
  params: Promise<{ id: string; userId: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const { id, userId } = await context.params;
    const result = await removeBoardMember(id, userId, actor);
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
