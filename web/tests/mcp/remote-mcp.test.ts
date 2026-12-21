import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { generatePat } from "@/lib/auth/pat";
import { HARNESS_BUNDLE } from "@/lib/mcp/harness-bundle.generated";
import { CORE_MCP_TOOL_NAMES } from "@/lib/mcp/tools";
import { resetRateLimitStore } from "@/lib/rate-limit";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    personalAccessToken: { findUnique: vi.fn(), update: vi.fn() },
    board: { findUnique: vi.fn(), findMany: vi.fn() },
    card: { findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
    column: { findUnique: vi.fn() },
    contextDoc: { findMany: vi.fn() },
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

describe("Remote MCP Server (/api/mcp — Streamable HTTP, 14 Core Tools)", () => {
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

  it("mengekspos tepat 14 Core Tools tanpa tool verifikasi laporan (Separation of Duties)", async () => {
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
    expect(names).toHaveLength(14);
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

  it("get_harness_bundle mode=init mengembalikan paket template lengkap, contextDocs, & mencatat TraceLog SUCCESS", async () => {
    const pat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue({
      id: "pat_1",
      name: "Antigravity MCP",
      user: { id: "user_1", email: "k@test.id", name: "Kresna", avatarUrl: null },
    });
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [{ role: "OWNER" }],
    });
    mockPrisma.contextDoc.findMany.mockResolvedValue([
      {
        fileName: "INDEX.md",
        title: "Index",
        scope: "CORE",
        version: 2,
        content: "# Index",
      },
    ]);

    const res = await mcpPost(
      buildMcpRequest(
        {
          jsonrpc: "2.0",
          id: 5,
          method: "tools/call",
          params: {
            name: "get_harness_bundle",
            arguments: { boardId: "board_1", mode: "init" },
          },
        },
        pat.rawToken
      )
    );

    expect(res.status).toBe(200);
    const payload = (await res.json()) as {
      result?: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(payload.result?.isError).toBeUndefined();
    const plan = JSON.parse(payload.result?.content[0]?.text ?? "{}") as {
      mode: string;
      harnessVersion: string;
      files: Array<{ path: string; action: string; content?: string }>;
      contextDocs: Array<{ fileName: string; version: number }>;
      nextManifest: {
        harnessVersion: string;
        harnessFiles: Record<string, string>;
        contextVersions: Record<string, number>;
      };
      agentInstructions: string[];
    };

    expect(plan.mode).toBe("init");
    expect(plan.harnessVersion).toBe(HARNESS_BUNDLE.harnessVersion);
    expect(plan.files.map((f) => f.path)).toEqual([
      "AGENTS.md",
      ".agents/skills/kanban-workflow/SKILL.md",
      ".agents/skills/ui-ux-designer/SKILL.md",
      ".agents/skills/engineering-discipline/SKILL.md",
      ".agents/skills/security-audit/SKILL.md",
      "harnesboard.config.json",
    ]);
    expect(plan.files.every((f) => f.action === "CREATE" && Boolean(f.content))).toBe(true);
    expect(plan.contextDocs).toHaveLength(1);
    expect(plan.nextManifest.contextVersions["INDEX.md"]).toBe(2);
    expect(plan.agentInstructions.length).toBeGreaterThanOrEqual(4);
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          boardId: "board_1",
          category: "MCP_CALL",
          action: "get_harness_bundle",
          status: "SUCCESS",
        }),
      })
    );
  });

  it("get_harness_bundle mode=upgrade mendeteksi clean update, managed block merge, preserve config, dan CONFLICT edit lokal", async () => {
    const pat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue({
      id: "pat_1",
      name: "Antigravity MCP",
      user: { id: "user_1", email: "k@test.id", name: "Kresna", avatarUrl: null },
    });
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [{ role: "OWNER" }],
    });

    const securitySkill = HARNESS_BUNDLE.files.find(
      (f) => f.path === ".agents/skills/security-audit/SKILL.md"
    )!;

    const res = await mcpPost(
      buildMcpRequest(
        {
          jsonrpc: "2.0",
          id: 6,
          method: "tools/call",
          params: {
            name: "get_harness_bundle",
            arguments: {
              boardId: "board_1",
              mode: "upgrade",
              currentVersion: "1.9.0",
              manifestHashes: {
                "AGENTS.md": "old_agents_hash",
                ".agents/skills/kanban-workflow/SKILL.md": "old_kanban_hash",
                ".agents/skills/ui-ux-designer/SKILL.md": "old_manifest_ui_hash",
              },
              localHashes: {
                "AGENTS.md": "old_agents_hash",
                ".agents/skills/kanban-workflow/SKILL.md": "old_kanban_hash",
                ".agents/skills/ui-ux-designer/SKILL.md": "edited_locally_hash",
                ".agents/skills/security-audit/SKILL.md": securitySkill.sha256,
                "harnesboard.config.json": "local_config_hash",
              },
            },
          },
        },
        pat.rawToken
      )
    );

    expect(res.status).toBe(200);
    const payload = (await res.json()) as {
      result?: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(payload.result?.isError).toBeUndefined();
    const plan = JSON.parse(payload.result?.content[0]?.text ?? "{}") as {
      upgradeAvailable: boolean;
      files: Array<{ path: string; action: string; content?: string }>;
    };

    const byPath = new Map(plan.files.map((f) => [f.path, f]));
    expect(plan.upgradeAvailable).toBe(true);
    expect(byPath.get("AGENTS.md")?.action).toBe("MERGE_MANAGED_BLOCK");
    expect(byPath.get(".agents/skills/kanban-workflow/SKILL.md")?.action).toBe("UPDATE");
    expect(byPath.get(".agents/skills/ui-ux-designer/SKILL.md")?.action).toBe("CONFLICT");
    expect(byPath.get(".agents/skills/engineering-discipline/SKILL.md")?.action).toBe("CREATE");
    expect(byPath.get(".agents/skills/security-audit/SKILL.md")?.action).toBe("UP_TO_DATE");
    expect(byPath.get(".agents/skills/security-audit/SKILL.md")?.content).toBeUndefined();
    expect(byPath.get("harnesboard.config.json")?.action).toBe("PRESERVE");
    expect(byPath.get("harnesboard.config.json")?.content).toBeUndefined();
  });

  it("get_harness_bundle menolak PAT non-member dengan 403 FORBIDDEN & mencatat TraceLog DENIED", async () => {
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
          id: 7,
          method: "tools/call",
          params: {
            name: "get_harness_bundle",
            arguments: { boardId: "board_1", mode: "init" },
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
    expect(errObj.status).toBe(403);
    expect(errObj.code).toBe("FORBIDDEN");
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "MCP_CALL",
          action: "get_harness_bundle",
          status: "DENIED",
        }),
      })
    );
  });

  it("HARNESS_BUNDLE menyimpan checksum sha256 yang konsisten dengan konten ter-normalisasi", () => {
    expect(HARNESS_BUNDLE.files).toHaveLength(5);
    for (const file of HARNESS_BUNDLE.files) {
      const normalized = file.content.replace(/\r\n/g, "\n");
      const actualHash = crypto
        .createHash("sha256")
        .update(normalized, "utf8")
        .digest("hex");
      expect(file.sha256).toBe(actualHash);
    }
  });
});
