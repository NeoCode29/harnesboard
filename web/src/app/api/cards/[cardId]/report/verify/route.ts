import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { verifyContextReport } from "@/lib/services/review-gate";
import { verifyContextReportSchema } from "@/lib/validators/card";

interface RouteContext {
  params: Promise<{ cardId: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const { cardId } = await context.params;
    const body: unknown = await request.json();
    const input = verifyContextReportSchema.parse(body);
    const result = await verifyContextReport(cardId, actor, input);
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
