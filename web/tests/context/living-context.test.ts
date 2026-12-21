import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    board: { findUnique: vi.fn() },
    contextDoc: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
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
  pullContextDoc,
  upsertContextDoc,
  validateContextFileName,
} from "@/lib/services/context-hub";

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

describe("Living Context Hub Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "user_1",
      members: [{ role: "OWNER" }],
    });
  });

  it("menolak nama file dengan path traversal atau subfolder (400 VALIDATION_ERROR)", () => {
    expect(() => validateContextFileName("../secret.md")).toThrowError(
      /datar|tidak valid/i
    );
    expect(() => validateContextFileName("sub/PRD.md")).toThrowError();
    expect(() => validateContextFileName("script.js")).toThrowError();
    expect(validateContextFileName("PRD.md")).toBe("PRD.md");
    expect(validateContextFileName("token-design.json")).toBe(
      "token-design.json"
    );
  });

  it("membuat PRD.md v1 saat pertama upsert dan menaikkan ke v2 secara atomik saat update", async () => {
    mockPrisma.contextDoc.findUnique.mockResolvedValueOnce(null);
    mockPrisma.contextDoc.create.mockResolvedValueOnce({
      id: "doc_1",
      fileName: "PRD.md",
      title: "PRD",
      scope: "CORE",
      content: "# PRD v1",
      version: 1,
    });

    const v1 = await upsertContextDoc("board_1", "PRD.md", aiActor, {
      title: "PRD",
      content: "# PRD v1",
    });
    expect(v1.version).toBe(1);

    mockPrisma.contextDoc.findUnique.mockResolvedValueOnce({
      id: "doc_1",
      version: 1,
    });
    mockPrisma.contextDoc.update.mockResolvedValueOnce({
      id: "doc_1",
      fileName: "PRD.md",
      title: "PRD",
      scope: "CORE",
      content: "# PRD v2",
      version: 2,
    });

    const v2 = await upsertContextDoc("board_1", "PRD.md", aiActor, {
      title: "PRD",
      content: "# PRD v2",
    });
    expect(v2.version).toBe(2);
    expect(mockPrisma.contextDoc.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ version: { increment: 1 } }),
      })
    );
  });

  it("mendeteksi OUTDATED saat localVersion < serverVersion dan mencatat TraceLog CONTEXT_PULL/OUTDATED", async () => {
    mockPrisma.contextDoc.findUnique.mockResolvedValue({
      id: "doc_1",
      boardId: "board_1",
      fileName: "PRD.md",
      title: "PRD",
      scope: "CORE",
      content: "# PRD v2",
      version: 2,
    });

    const outdated = await pullContextDoc("board_1", "PRD.md", aiActor, {
      localVersion: 1,
    });
    expect(outdated.syncStatus).toBe("OUTDATED");
    expect(mockPrisma.traceLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "CONTEXT_PULL",
          status: "OUTDATED",
        }),
      })
    );

    const upToDate = await pullContextDoc("board_1", "PRD.md", aiActor, {
      localVersion: 2,
    });
    expect(upToDate.syncStatus).toBe("UP_TO_DATE");
  });
});
