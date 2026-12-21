import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { submitContextReport } from "@/lib/services/review-gate";
import { submitContextReportSchema } from "@/lib/validators/card";

interface RouteContext {
  params: Promise<{ cardId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { cardId } = await context.params;
    const body: unknown = await request.json();
    const input = submitContextReportSchema.parse(body);
    const card = await submitContextReport(cardId, actor, input);
    return ok({ card });
  } catch (err) {
    return handleRouteError(err);
  }
}
