import type { TraceCategory } from "@prisma/client";
import { requireBoardAccess, type AuthenticatedActor } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export interface TraceLogFilter {
  category?: TraceCategory;
  status?: string;
  cardId?: string;
  limit?: number;
}

export interface BoardTraceMetrics {
  contextAdherenceScore: number;
  verifiedReportCount: number;
  totalRevisions: number;
  reviewRejectCount: number;
  mcpCalls: {
    success: number;
    denied: number;
  };
  uiPins: {
    open: number;
    resolved: number;
  };
}

export async function getBoardTraceLogsAndMetrics(
  boardId: string,
  actor: AuthenticatedActor,
  filter: TraceLogFilter = {}
) {
  await requireBoardAccess(boardId, actor, { action: "get_trace_logs" });

  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);

  const [logs, cards, uiPins, mcpSuccessCount, mcpDeniedCount, reportLogs] =
    await Promise.all([
      prisma.traceLog.findMany({
        where: {
          boardId,
          ...(filter.category ? { category: filter.category } : {}),
          ...(filter.status ? { status: filter.status } : {}),
          ...(filter.cardId ? { cardId: filter.cardId } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
          card: { select: { id: true, title: true } },
        },
      }),
      prisma.card.findMany({
        where: { column: { boardId } },
        select: { revisionCount: true },
      }),
      prisma.uiAnnotation.findMany({
        where: { page: { boardId } },
        select: { status: true },
      }),
      prisma.traceLog.count({
        where: { boardId, category: "MCP_CALL", status: "SUCCESS" },
      }),
      prisma.traceLog.count({
        where: { boardId, category: "MCP_CALL", status: "DENIED" },
      }),
      prisma.traceLog.findMany({
        where: {
          boardId,
          category: "CONTEXT_REPORT",
          status: { in: ["VERIFIED", "REJECTED"] },
          score: { not: null },
        },
        select: { score: true },
      }),
    ]);

  const reviewRejectCount = cards.reduce((sum, c) => sum + c.revisionCount, 0);
  const openPins = uiPins.filter((p) => p.status === "OPEN").length;
  const resolvedPins = uiPins.filter((p) => p.status === "RESOLVED").length;
  const totalRevisions = reviewRejectCount + uiPins.length;

  const scores = reportLogs
    .map((r) => r.score)
    .filter((s): s is number => typeof s === "number");
  const contextAdherenceScore =
    scores.length > 0
      ? Number(
          (scores.reduce((sum, s) => sum + s, 0) / scores.length).toFixed(1)
        )
      : 0;

  const metrics: BoardTraceMetrics = {
    contextAdherenceScore,
    verifiedReportCount: scores.length,
    totalRevisions,
    reviewRejectCount,
    mcpCalls: {
      success: mcpSuccessCount,
      denied: mcpDeniedCount,
    },
    uiPins: {
      open: openPins,
      resolved: resolvedPins,
    },
  };

  return {
    metrics,
    logs,
  };
}
