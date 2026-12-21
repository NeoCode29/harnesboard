import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    board: { findUnique: vi.fn() },
    traceLog: { findMany: vi.fn(), count: vi.fn() },
    card: { findMany: vi.fn() },
    uiAnnotation: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { getBoardTraceLogsAndMetrics } from "@/lib/services/trace-metrics";

const ownerActor: AuthenticatedActor = {
  user: {
    id: "user_1",
    email: "kresna@ikhlascipta.id",
    name: "Kresna",
    avatarUrl: null,
  },
  authMethod: "SESSION",
};

const outsiderActor: AuthenticatedActor = {
  user: {
    id: "outsider_1",
    email: "out@test.id",
    name: "Outsider",
    avatarUrl: null,
  },
  authMethod: "SESSION",
};

describe("Trace Log & 4 Metrik Evaluasi Empiris", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menghitung 4 kartu metrik KPI (Adherence Score, Total Revisi, MCP Calls, UI Pins) secara akurat", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [{ role: "OWNER" }],
    });

    mockPrisma.traceLog.findMany
      .mockResolvedValueOnce([
        {
          id: "log_1",
          category: "CONTEXT_REPORT",
          status: "VERIFIED",
          score: 100,
          createdAt: new Date(),
          card: { id: "c1", title: "Card 1" },
        },
      ])
      .mockResolvedValueOnce([{ score: 100 }, { score: 80 }]);

    mockPrisma.card.findMany.mockResolvedValue([
      { revisionCount: 1 },
      { revisionCount: 2 },
    ]);
    mockPrisma.uiAnnotation.findMany.mockResolvedValue([
      { status: "OPEN" },
      { status: "RESOLVED" },
      { status: "RESOLVED" },
    ]);
    mockPrisma.traceLog.count
      .mockResolvedValueOnce(42)
      .mockResolvedValueOnce(3);

    const result = await getBoardTraceLogsAndMetrics("board_1", ownerActor, {
      category: "CONTEXT_REPORT",
    });

    expect(result.metrics).toEqual({
      contextAdherenceScore: 90,
      verifiedReportCount: 2,
      totalRevisions: 6, // 3 review rejects + 3 UI pins
      reviewRejectCount: 3,
      mcpCalls: { success: 42, denied: 3 },
      uiPins: { open: 1, resolved: 2 },
    });
    expect(result.logs).toHaveLength(1);
  });

  it("menolak non-member membaca Trace Log board (403 FORBIDDEN)", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [],
    });

    await expect(
      getBoardTraceLogsAndMetrics("board_1", outsiderActor)
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });
});
