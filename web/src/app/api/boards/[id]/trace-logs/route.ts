import type { TraceCategory } from "@prisma/client";
import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { getBoardTraceLogsAndMetrics } from "@/lib/services/trace-metrics";

const VALID_CATEGORIES = new Set<TraceCategory>([
  "MCP_CALL",
  "CONTEXT_PULL",
  "UI_PIN",
  "CONTEXT_REPORT",
]);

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
    const sp = request.nextUrl.searchParams;

    const rawCat = sp.get("category");
    const category =
      rawCat && VALID_CATEGORIES.has(rawCat as TraceCategory)
        ? (rawCat as TraceCategory)
        : undefined;
    const status = sp.get("status") || undefined;
    const cardId = sp.get("cardId") || undefined;
    const limitParam = sp.get("limit");
    const parsedLimit = limitParam ? Number(limitParam) : undefined;
    const limit =
      parsedLimit && Number.isInteger(parsedLimit) ? parsedLimit : undefined;

    const result = await getBoardTraceLogsAndMetrics(id, actor, {
      category,
      status,
      cardId,
      limit,
    });
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
