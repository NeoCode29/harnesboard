import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";
import {
  buildSandboxedSrcDoc,
  sanitizeCssContent,
  sanitizeHtmlContent,
} from "@/lib/sanitize-html";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $transaction: vi.fn(),
    board: { findUnique: vi.fn() },
    column: { findUnique: vi.fn() },
    card: { findFirst: vi.fn(), count: vi.fn(), create: vi.fn() },
    comment: { create: vi.fn() },
    uiPage: {
      upsert: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    uiAnnotation: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    traceLog: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  createUiAnnotation,
  deleteUiAnnotation,
  updateUiAnnotationStatus,
  updateUiPage,
  upsertUiPage,
} from "@/lib/services/ui-studio";

const humanActor: AuthenticatedActor = {
  user: {
    id: "user_1",
    email: "kresna@ikhlascipta.id",
    name: "Kresna",
    avatarUrl: null,
  },
  authMethod: "SESSION",
};

const aiActor: AuthenticatedActor = {
  user: {
    id: "user_1",
    email: "kresna@ikhlascipta.id",
    name: "Kresna",
    avatarUrl: null,
  },
  authMethod: "PAT",
  patId: "pat_1",
  patName: "Antigravity MCP",
};

describe("UI Studio Sandbox, XSS Sanitizer & Pin Revisi -> To Do", () => {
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

  it("membersihkan <script>, inline event on*, dan javascript: URL pada HTML/CSS", () => {
    const dirtyHtml = `<div onclick="alert(1)"><a href="javascript:steal()">Klik</a><script>alert(1)</script><p>Aman</p></div>`;
    const clean = sanitizeHtmlContent(dirtyHtml);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<p>Aman</p>");

    const dirtyCss = `body { background: url(javascript:alert(1)); color: #09090b; }`;
    expect(sanitizeCssContent(dirtyCss)).not.toContain("javascript:");

    const srcDoc = buildSandboxedSrcDoc("<p>Hello</p>", "p { color: black; }");
    expect(srcDoc).toContain("<style>");
    expect(srcDoc).toContain("<p>Hello</p>");
  });

  it("memblokir payload bypass XSS (<svg onload>, <iframe srcdoc>, <meta refresh>, <object>, mixed-case javascript:, dan @import CSS)", () => {
    const bypassHtml = [
      `<svg onload="alert(1)"><a xlink:href="javascript:alert(1)">x</a></svg>`,
      `<iframe srcdoc="<script>alert(1)</script>"></iframe>`,
      `<meta http-equiv="refresh" content="0;url=javascript:alert(1)">`,
      `<object data="data:text/html,<script>alert(1)</script>"></object>`,
      `<a href="JaVaScRiPt:alert(1)">klik</a>`,
    ].join("");

    const cleanHtml = sanitizeHtmlContent(bypassHtml);
    expect(cleanHtml).not.toMatch(/onload/i);
    expect(cleanHtml).not.toMatch(/<iframe/i);
    expect(cleanHtml).not.toMatch(/srcdoc/i);
    expect(cleanHtml).not.toMatch(/<meta/i);
    expect(cleanHtml).not.toMatch(/<object/i);
    expect(cleanHtml).not.toMatch(/javascript:/i);
    expect(cleanHtml).not.toMatch(/data:text\/html/i);

    const bypassCss = `@import url("https://evil.test/x.css"); body { color: #111; background: url(vbscript:msgbox(1)); }`;
    const cleanCss = sanitizeCssContent(bypassCss);
    expect(cleanCss).not.toMatch(/@import/i);
    expect(cleanCss).not.toMatch(/vbscript:/i);
    expect(cleanCss).toContain("color: #111;");
  });

  it("melakukan upsert UiPage idempoten berdasarkan (boardId, path) dengan HTML ter-sanitasi", async () => {
    mockPrisma.uiPage.upsert.mockResolvedValue({
      id: "page_1",
      path: "/login",
      title: "Login",
    });

    await upsertUiPage("board_1", aiActor, {
      kind: "PAGE",
      title: "Login",
      path: "/login",
      htmlContent: "<h1>Login</h1><script>evil()</script>",
      cssContent: "",
    });

    expect(mockPrisma.uiPage.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { boardId_path: { boardId: "board_1", path: "/login" } },
        create: expect.objectContaining({ htmlContent: "<h1>Login</h1>" }),
      })
    );
  });

  it("membuat Card baru di kolom To Do secara otomatis saat Pin Revisi dibuat tanpa cardId", async () => {
    mockPrisma.uiPage.findFirst.mockResolvedValue({
      id: "page_1",
      title: "Login",
      path: "/login",
    });
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
    mockPrisma.column.findUnique.mockResolvedValue({
      id: "col_todo",
      title: "To Do",
      boardId: "board_1",
    });
    mockPrisma.card.count.mockResolvedValue(2);
    mockPrisma.card.create.mockResolvedValue({
      id: "card_auto_1",
      title: "[UI Pin] Login: Perbesar padding tombol",
    });
    mockPrisma.uiAnnotation.create.mockResolvedValue({
      id: "pin_1",
      cardId: "card_auto_1",
      status: "OPEN",
      posX: 45,
      posY: 60,
      comment: "Perbesar padding tombol",
    });

    const pin = await createUiAnnotation("board_1", "page_1", humanActor, {
      posX: 45,
      posY: 60,
      comment: "Perbesar padding tombol",
    });

    expect(mockPrisma.card.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          columnId: "col_todo",
          tags: ["ui-revision"],
        }),
      })
    );
    expect(pin.cardId).toBe("card_auto_1");
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "UI_PIN",
          status: "OPEN",
          cardId: "card_auto_1",
        }),
      })
    );
  });

  it("menolak cardId milik board lain (404) dan menerima cardId milik board yang sama saat membuat Pin Revisi", async () => {
    mockPrisma.uiPage.findFirst.mockResolvedValue({
      id: "page_1",
      title: "Login",
      path: "/login",
    });
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );

    mockPrisma.card.findFirst.mockResolvedValueOnce(null);

    await expect(
      createUiAnnotation("board_1", "page_1", humanActor, {
        posX: 10,
        posY: 20,
        comment: "Coba tautkan ke kartu board lain",
        cardId: "card_board_lain",
      })
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(mockPrisma.uiAnnotation.create).not.toHaveBeenCalled();

    mockPrisma.card.findFirst.mockResolvedValueOnce({ id: "card_same_board" });
    mockPrisma.uiAnnotation.create.mockResolvedValueOnce({
      id: "pin_linked",
      cardId: "card_same_board",
      status: "OPEN",
      posX: 15,
      posY: 25,
      comment: "Tautkan ke kartu board sama",
    });

    const linked = await createUiAnnotation("board_1", "page_1", humanActor, {
      posX: 15,
      posY: 25,
      comment: "Tautkan ke kartu board sama",
      cardId: "card_same_board",
    });

    expect(linked.cardId).toBe("card_same_board");
    expect(mockPrisma.card.create).not.toHaveBeenCalled();
  });

  it("menandai pin RESOLVED via resolve_ui_pin dan mencatat TraceLog UI_PIN/RESOLVED + komentar kartu", async () => {
    mockPrisma.uiAnnotation.findUnique.mockResolvedValue({
      id: "pin_1",
      cardId: "card_auto_1",
      page: { id: "page_1", boardId: "board_1", path: "/login", title: "Login" },
    });
    mockPrisma.uiAnnotation.update.mockResolvedValue({
      id: "pin_1",
      status: "RESOLVED",
    });

    const updated = await updateUiAnnotationStatus("pin_1", aiActor, {
      status: "RESOLVED",
      resolutionNote: "Padding tombol diperbesar jadi 12px 20px.",
    });

    expect(updated.status).toBe("RESOLVED");
    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockPrisma.comment.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "UI_PIN",
          status: "RESOLVED",
        }),
      })
    );
  });

  it("memperbarui UiPage (sanitasi HTML & ubah status ke APPROVED) dan menolak konflik path", async () => {
    mockPrisma.uiPage.findFirst.mockResolvedValueOnce({
      id: "page_1",
      path: "/login",
    });
    mockPrisma.uiPage.update.mockResolvedValue({
      id: "page_1",
      path: "/login",
      status: "APPROVED",
      htmlContent: "<h1>Login Approved</h1>",
    });

    const updated = await updateUiPage("board_1", "page_1", humanActor, {
      status: "APPROVED",
      htmlContent: "<h1>Login Approved</h1><script>evil()</script>",
    });

    expect(updated.status).toBe("APPROVED");
    expect(mockPrisma.uiPage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "page_1" },
        data: expect.objectContaining({
          status: "APPROVED",
          htmlContent: "<h1>Login Approved</h1>",
        }),
      })
    );

    // Path conflict -> 409
    mockPrisma.uiPage.findFirst
      .mockResolvedValueOnce({ id: "page_1", path: "/login" })
      .mockResolvedValueOnce({ id: "page_2" });

    await expect(
      updateUiPage("board_1", "page_1", humanActor, { path: "/register" })
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
  });

  it("mengedit komentar & koordinat blok revisi serta menghapus blok revisi dengan TraceLog", async () => {
    mockPrisma.uiAnnotation.findUnique.mockResolvedValue({
      id: "pin_2",
      cardId: "card_auto_1",
      status: "OPEN",
      page: { id: "page_1", boardId: "board_1", path: "/login", title: "Login" },
    });
    mockPrisma.uiAnnotation.update.mockResolvedValue({
      id: "pin_2",
      status: "OPEN",
      comment: "Geser tombol ke kanan",
      posX: 20,
      posY: 30,
      width: 25,
      height: 15,
    });

    const edited = await updateUiAnnotationStatus("pin_2", humanActor, {
      comment: "Geser tombol ke kanan",
      posX: 20,
      posY: 30,
      width: 25,
      height: 15,
    });

    expect(edited.width).toBe(25);
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "UI_PIN",
          action: "update_ui_pin:/login",
          status: "OPEN",
        }),
      })
    );

    mockPrisma.uiAnnotation.delete.mockResolvedValue({ id: "pin_2" });
    const deleted = await deleteUiAnnotation("pin_2", humanActor);
    expect(deleted).toEqual({ deleted: true, id: "pin_2" });
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "UI_PIN",
          action: "delete_ui_pin:/login",
          status: "SUCCESS",
        }),
      })
    );
  });
});
