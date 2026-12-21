import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";
import { sanitizeHtmlContent } from "@/lib/sanitize-html";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $transaction: vi.fn(),
    board: { findUnique: vi.fn(), create: vi.fn() },
    column: { findUnique: vi.fn() },
    card: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    comment: { create: vi.fn() },
    contextDoc: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    uiPage: { upsert: vi.fn(), findFirst: vi.fn() },
    uiAnnotation: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    traceLog: { create: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { pullContextDoc, upsertContextDoc } from "@/lib/services/context-hub";
import {
  moveCard,
  submitContextReport,
  verifyContextReport,
} from "@/lib/services/review-gate";
import { getBoardTraceLogsAndMetrics } from "@/lib/services/trace-metrics";
import {
  createUiAnnotation,
  updateUiAnnotationStatus,
  upsertUiPage,
} from "@/lib/services/ui-studio";

const humanOwner: AuthenticatedActor = {
  user: {
    id: "u_owner",
    email: "kresna@ikhlascipta.id",
    name: "Kresna Yuda",
    avatarUrl: null,
  },
  authMethod: "SESSION",
};

const aiAgent: AuthenticatedActor = {
  user: {
    id: "u_owner",
    email: "kresna@ikhlascipta.id",
    name: "Kresna Yuda",
    avatarUrl: null,
  },
  authMethod: "PAT",
  patId: "pat_1",
  patName: "Antigravity MCP",
};

describe("E2E Full Workflow — HarnesBoard v2 (Context -> UI Pin -> Review Gate -> Done -> Trace Metrics)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_e2e",
      ownerId: "u_owner",
      members: [{ role: "OWNER" }],
    });
  });

  it("menjalankan siklus lengkap: Context v1->v2 (OUTDATED) -> UI Studio XSS-safe + Pin To Do -> Review Gate -> Done -> 4 KPI", async () => {
    // 1. Living Context upsert v1 -> v2 + OUTDATED detection
    mockPrisma.contextDoc.findUnique.mockResolvedValueOnce(null);
    mockPrisma.contextDoc.create.mockResolvedValueOnce({
      id: "doc_1",
      fileName: "SECURITY.md",
      version: 1,
      content: "# Security v1",
    });
    const v1 = await upsertContextDoc("board_e2e", "SECURITY.md", humanOwner, {
      title: "Security",
      content: "# Security v1",
    });
    expect(v1.version).toBe(1);

    mockPrisma.contextDoc.findUnique.mockResolvedValueOnce({
      id: "doc_1",
      boardId: "board_e2e",
      fileName: "SECURITY.md",
      version: 2,
      content: "# Security v2",
    });
    const pulled = await pullContextDoc("board_e2e", "SECURITY.md", aiAgent, {
      localVersion: 1,
    });
    expect(pulled.syncStatus).toBe("OUTDATED");

    // 2. UI Studio push_ui_page (XSS sanitized) + Human Pin Revisi -> auto Card in To Do
    mockPrisma.uiPage.upsert.mockResolvedValueOnce({
      id: "page_1",
      path: "/login",
      htmlContent: sanitizeHtmlContent("<main>Login</main><script>xss()</script>"),
    });
    const page = await upsertUiPage("board_e2e", aiAgent, {
      kind: "PAGE",
      title: "Login",
      path: "/login",
      htmlContent: "<main>Login</main><script>xss()</script>",
      cssContent: "",
    });
    expect(page.htmlContent).not.toContain("<script");

    mockPrisma.uiPage.findFirst.mockResolvedValueOnce({
      id: "page_1",
      title: "Login",
      path: "/login",
    });
    mockPrisma.$transaction.mockImplementationOnce(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
    mockPrisma.column.findUnique.mockResolvedValueOnce({
      id: "col_todo",
      title: "To Do",
      boardId: "board_e2e",
    });
    mockPrisma.card.count.mockResolvedValueOnce(0);
    mockPrisma.card.create.mockResolvedValueOnce({ id: "card_pin_1" });
    mockPrisma.uiAnnotation.create.mockResolvedValueOnce({
      id: "pin_1",
      cardId: "card_pin_1",
      status: "OPEN",
    });

    const createdPin = await createUiAnnotation(
      "board_e2e",
      "page_1",
      humanOwner,
      { posX: 50, posY: 40, comment: "Perbaiki kontras tombol" }
    );
    expect(createdPin.cardId).toBe("card_pin_1");

    // 3. AI submits Context Report & moves to Review, then resolves UI Pin
    mockPrisma.card.findUnique.mockResolvedValue({
      id: "card_pin_1",
      reportStatus: "CLAIMED",
      revisionCount: 0,
      reportItems: [
        {
          id: "r1",
          rule: "DESIGN_SYSTEM.md #1",
          file: "web/src/components/auth/LoginForm.tsx",
          lines: "70-82",
          status: "CLAIMED",
        },
      ],
      column: { id: "col_inprog", title: "In Progress", boardId: "board_e2e" },
      uiAnnotations: [{ id: "pin_1", status: "OPEN" }],
      comments: [],
    });
    mockPrisma.card.update.mockResolvedValue({
      id: "card_pin_1",
      reportStatus: "CLAIMED",
      column: { id: "col_rev", title: "Review", boardId: "board_e2e" },
    });

    await submitContextReport("card_pin_1", aiAgent, {
      items: [
        {
          id: "r1",
          rule: "DESIGN_SYSTEM.md #1",
          file: "web/src/components/auth/LoginForm.tsx",
          lines: "70-82",
        },
      ],
    });

    mockPrisma.column.findUnique.mockResolvedValueOnce({
      id: "col_rev",
      title: "Review",
      boardId: "board_e2e",
    });
    mockPrisma.card.count.mockResolvedValueOnce(0);
    const inReview = await moveCard("card_pin_1", aiAgent, {
      targetColumn: "Review",
    });
    expect(inReview.column.title).toBe("Review");

    // Resolve UI pin
    mockPrisma.uiAnnotation.findUnique.mockResolvedValueOnce({
      id: "pin_1",
      cardId: "card_pin_1",
      page: { id: "page_1", boardId: "board_e2e", path: "/login", title: "Login" },
    });
    mockPrisma.uiAnnotation.update.mockResolvedValueOnce({
      id: "pin_1",
      status: "RESOLVED",
    });
    const resolvedPin = await updateUiAnnotationStatus("pin_1", aiAgent, {
      status: "RESOLVED",
      resolutionNote: "Kontras tombol sudah WCAG AA.",
    });
    expect(resolvedPin.status).toBe("RESOLVED");

    // 4. Human verifies report 100% & moves card to Done
    mockPrisma.card.update.mockResolvedValueOnce({
      id: "card_pin_1",
      reportStatus: "VERIFIED",
      revisionCount: 0,
    });
    const verified = await verifyContextReport("card_pin_1", humanOwner, {
      items: [{ id: "r1", status: "VERIFIED" }],
    });
    expect(verified.score).toBe(100);
    expect(verified.reportStatus).toBe("VERIFIED");

    mockPrisma.card.findUnique.mockResolvedValueOnce({
      id: "card_pin_1",
      reportStatus: "VERIFIED",
      column: { id: "col_rev", title: "Review", boardId: "board_e2e" },
      uiAnnotations: [{ id: "pin_1", status: "RESOLVED" }],
      comments: [],
    });
    mockPrisma.column.findUnique.mockResolvedValueOnce({
      id: "col_done",
      title: "Done",
      boardId: "board_e2e",
    });
    mockPrisma.card.count.mockResolvedValueOnce(0);
    mockPrisma.card.update.mockResolvedValueOnce({
      id: "card_pin_1",
      column: { id: "col_done", title: "Done", boardId: "board_e2e" },
    });

    const doneCard = await moveCard("card_pin_1", humanOwner, {
      targetColumn: "Done",
    });
    expect(doneCard.column.title).toBe("Done");

    // 5. Trace Metrics reflects exact empirical values
    mockPrisma.traceLog.findMany
      .mockResolvedValueOnce([{ id: "l1", category: "CONTEXT_REPORT", status: "VERIFIED", score: 100 }])
      .mockResolvedValueOnce([{ score: 100 }]);
    mockPrisma.card.findMany.mockResolvedValueOnce([{ revisionCount: 0 }]);
    mockPrisma.uiAnnotation.findMany.mockResolvedValueOnce([{ status: "RESOLVED" }]);
    mockPrisma.traceLog.count.mockResolvedValueOnce(5).mockResolvedValueOnce(1);

    const traceSummary = await getBoardTraceLogsAndMetrics("board_e2e", humanOwner);
    expect(traceSummary.metrics.contextAdherenceScore).toBe(100);
    expect(traceSummary.metrics.uiPins).toEqual({ open: 0, resolved: 1 });
    expect(traceSummary.metrics.mcpCalls).toEqual({ success: 5, denied: 1 });
  });
});
