import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });

    return ok({
      user: actor.user,
      authMethod: actor.authMethod,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
