import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { generatePat } from "@/lib/auth/pat";
import { CORE_MCP_TOOL_NAMES } from "@/lib/mcp/tools";
import { resetRateLimitStore } from "@/lib/rate-limit";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    personalAccessToken: { findUnique: vi.fn(), update: vi.fn() },
    board: { findUnique: vi.fn(), findMany: vi.fn() },
    card: { findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
    column: { findUnique: vi.fn() },
    traceLog: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as mcpPost } from "@/app/api/mcp/route";

function buildMcpRequest(body: unknown, pat?: string): NextRequest {
  return new NextRequest("http://localhost:3000/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(pat ? { authorization: `Bearer ${pat}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("Remote MCP Server (/api/mcp — Streamable HTTP, 13 Core Tools)", () => {
  beforeEach(() => {
    resetRateLimitStore();
    vi.clearAllMocks();
  });

  it("menolak koneksi /api/mcp tanpa header atau PAT tidak valid dengan 401 UNAUTHORIZED", async () => {
    const resNoHeader = await mcpPost(
      buildMcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
    );
    expect(resNoHeader.status).toBe(401);

    const fakePat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue(null);
    const resInvalid = await mcpPost(
      buildMcpRequest(
        { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
        fakePat.rawToken
      )
    );
    expect(resInvalid.status).toBe(401);
  });

  it("mengekspos tepat 13 Core Tools tanpa tool verifikasi laporan (Separation of Duties)", async () => {
    const pat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue({
      id: "pat_1",
      name: "Antigravity MCP",
      user: { id: "user_1", email: "k@test.id", name: "Kresna", avatarUrl: null },
    });

    const res = await mcpPost(
      buildMcpRequest(
        { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
        pat.rawToken
      )
    );

    expect(res.status).toBe(200);
    const payload = (await res.json()) as {
      result?: { tools: Array<{ name: string }> };
    };
    const names = (payload.result?.tools ?? []).map((t) => t.name);
    expect(names).toHaveLength(13);
    expect(names.sort()).toEqual([...CORE_MCP_TOOL_NAMES].sort());
    expect(names.some((n) => n.includes("verify"))).toBe(false);
  });

  it("menolak PAT non-member dengan 403 FORBIDDEN & mencatat TraceLog MCP_CALL/DENIED", async () => {
    const pat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue({
      id: "pat_out",
      name: "Outsider MCP",
      user: { id: "outsider_1", email: "out@test.id", name: "Outsider", avatarUrl: null },
    });
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [],
    });

    const res = await mcpPost(
      buildMcpRequest(
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "get_board", arguments: { boardId: "board_1" } },
        },
        pat.rawToken
      )
    );

    expect(res.status).toBe(200);
    const payload = (await res.json()) as {
      result?: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(payload.result?.isError).toBe(true);
    const errObj = JSON.parse(payload.result?.content[0]?.text ?? "{}") as {
      status: number;
      code: string;
    };
    expect(errObj.status).toBe(403);
    expect(errObj.code).toBe("FORBIDDEN");
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "MCP_CALL",
          status: "DENIED",
        }),
      })
    );
  });

  it("menolak move_card ke Done via MCP dengan 422 AI_CANNOT_MARK_DONE (Never Auto-Done)", async () => {
    const pat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue({
      id: "pat_1",
      name: "Antigravity MCP",
      user: { id: "user_1", email: "k@test.id", name: "Kresna", avatarUrl: null },
    });
    mockPrisma.card.findUnique.mockResolvedValue({
      id: "card_1",
      reportStatus: "VERIFIED",
      column: { id: "col_rev", title: "Review", boardId: "board_1" },
      uiAnnotations: [],
      comments: [],
    });
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [{ role: "OWNER" }],
    });

    const res = await mcpPost(
      buildMcpRequest(
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: {
            name: "move_card",
            arguments: { cardId: "card_1", targetColumn: "Done" },
          },
        },
        pat.rawToken
      )
    );

    const payload = (await res.json()) as {
      result?: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(payload.result?.isError).toBe(true);
    const errObj = JSON.parse(payload.result?.content[0]?.text ?? "{}") as {
      status: number;
      code: string;
    };
    expect(errObj.status).toBe(422);
    expect(errObj.code).toBe("AI_CANNOT_MARK_DONE");
  });
});
