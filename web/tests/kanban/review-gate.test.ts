import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $transaction: vi.fn(),
    board: { findUnique: vi.fn() },
    column: { findUnique: vi.fn(), findFirst: vi.fn() },
    card: {
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    comment: { create: vi.fn() },
    traceLog: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  moveCard,
  submitContextReport,
  verifyContextReport,
} from "@/lib/services/review-gate";

const humanActor: AuthenticatedActor = {
  user: {
    id: "user_1",
    email: "kresna@ikhlascipta.id",
    name: "Kresna Yuda",
    avatarUrl: null,
  },
  authMethod: "SESSION",
};

const aiActor: AuthenticatedActor = {
  user: {
    id: "user_1",
    email: "kresna@ikhlascipta.id",
    name: "Kresna Yuda",
    avatarUrl: null,
  },
  authMethod: "PAT",
  patId: "pat_1",
  patName: "Antigravity MCP",
};

function makeCardMock(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "card_1",
    title: "Enforce PAT Zero Trust",
    description: "",
    priority: "HIGH",
    tags: ["security"],
    reportStatus: "NONE",
    reportItems: [],
    revisionCount: 0,
    column: { id: "col_inprog", title: "In Progress", boardId: "board_1" },
    uiAnnotations: [],
    comments: [],
    ...overrides,
  };
}

describe("Kanban & Review Gate Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [{ role: "OWNER" }],
    });
  });

  it("menolak pindah ke Review saat reportStatus === NONE (422 REVIEW_GATE_BLOCKED)", async () => {
    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({ reportStatus: "NONE" })
    );

    await expect(
      moveCard("card_1", aiActor, { targetColumn: "Review" })
    ).rejects.toMatchObject({
      status: 422,
      code: "REVIEW_GATE_BLOCKED",
    });
  });

  it("mengizinkan AI submit_context_report lalu move_card ke Review (200)", async () => {
    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({ reportStatus: "NONE" })
    );
    mockPrisma.card.update.mockResolvedValue(
      makeCardMock({ reportStatus: "CLAIMED" })
    );

    const submitted = await submitContextReport("card_1", aiActor, {
      items: [
        {
          id: "r1",
          rule: "SECURITY.md #1: PAT SHA-256",
          file: "web/src/lib/auth/pat.ts",
          lines: "10-25",
        },
      ],
    });
    expect(submitted.reportItems[0]?.status).toBe("CLAIMED");
    expect(mockPrisma.traceLog.create).toHaveBeenCalledTimes(1);

    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({ reportStatus: "CLAIMED" })
    );
    mockPrisma.column.findUnique.mockResolvedValue({
      id: "col_review",
      title: "Review",
      boardId: "board_1",
    });
    mockPrisma.card.count.mockResolvedValue(0);
    mockPrisma.card.update.mockResolvedValue({
      id: "card_1",
      column: { id: "col_review", title: "Review", boardId: "board_1" },
    });

    const moved = await moveCard("card_1", aiActor, { targetColumn: "Review" });
    expect(moved.column.title).toBe("Review");
  });

  it("selalu menolak AI (PAT) memindahkan kartu ke Done (422 AI_CANNOT_MARK_DONE)", async () => {
    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({ reportStatus: "VERIFIED", uiAnnotations: [] })
    );

    await expect(
      moveCard("card_1", aiActor, { targetColumn: "Done" })
    ).rejects.toMatchObject({
      status: 422,
      code: "AI_CANNOT_MARK_DONE",
    });
  });

  it("menolak AI memverifikasi Context Report sendiri (403 FORBIDDEN — Separation of Duties)", async () => {
    await expect(
      verifyContextReport("card_1", aiActor, {
        items: [{ id: "r1", status: "VERIFIED" }],
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("menaikkan revisionCount saat reviewer menandai 1 item REJECTED dan menolak masuk Done", async () => {
    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({
        reportStatus: "CLAIMED",
        revisionCount: 0,
        reportItems: [
          {
            id: "r1",
            rule: "Rule 1",
            file: "a.ts",
            lines: "1-5",
            status: "CLAIMED",
          },
          {
            id: "r2",
            rule: "Rule 2",
            file: "b.ts",
            lines: "10-20",
            status: "CLAIMED",
          },
        ],
      })
    );
    mockPrisma.card.update.mockResolvedValue({
      id: "card_1",
      reportStatus: "REJECTED",
      revisionCount: 1,
    });

    const result = await verifyContextReport("card_1", humanActor, {
      items: [
        { id: "r1", status: "VERIFIED" },
        { id: "r2", status: "REJECTED", note: "Tambahkan log boardId" },
      ],
    });

    expect(result.reportStatus).toBe("REJECTED");
    expect(result.revisionCount).toBe(1);
    expect(result.score).toBe(50);
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);

    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({ reportStatus: "REJECTED" })
    );
    await expect(
      moveCard("card_1", humanActor, { targetColumn: "Done" })
    ).rejects.toMatchObject({
      status: 422,
      code: "REVIEW_GATE_BLOCKED",
    });
  });

  it("menolak masuk Done jika masih ada pin UI Studio OPEN (422), dan mengizinkan jika VERIFIED + 0 OPEN", async () => {
    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({
        reportStatus: "VERIFIED",
        uiAnnotations: [{ id: "pin_1", status: "OPEN" }],
      })
    );

    await expect(
      moveCard("card_1", humanActor, { targetColumn: "Done" })
    ).rejects.toMatchObject({
      status: 422,
      code: "OPEN_UI_PINS_REMAINING",
    });

    mockPrisma.card.findUnique.mockResolvedValue(
      makeCardMock({
        reportStatus: "VERIFIED",
        uiAnnotations: [{ id: "pin_1", status: "RESOLVED" }],
      })
    );
    mockPrisma.column.findUnique.mockResolvedValue({
      id: "col_done",
      title: "Done",
      boardId: "board_1",
    });
    mockPrisma.card.count.mockResolvedValue(0);
    mockPrisma.card.update.mockResolvedValue({
      id: "card_1",
      column: { id: "col_done", title: "Done", boardId: "board_1" },
    });

    const doneCard = await moveCard("card_1", humanActor, {
      targetColumn: "Done",
    });
    expect(doneCard.column.title).toBe("Done");
  });
});
