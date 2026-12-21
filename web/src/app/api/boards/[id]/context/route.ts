import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { listContextDocs } from "@/lib/services/context-hub";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { id } = await context.params;
    const documents = await listContextDocs(id, actor);
    return ok({ documents });
  } catch (err) {
    return handleRouteError(err);
  }
}
