import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $transaction: vi.fn(),
    board: {
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    boardMember: {
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    traceLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  createBoardWithFixedColumns,
  DEFAULT_BOARD_COLUMNS,
  deleteBoard,
  getBoardDetail,
  inviteBoardMember,
  removeBoardMember,
} from "@/lib/services/board-service";

const ownerActor: AuthenticatedActor = {
  user: { id: "owner_1", email: "kresna@ikhlascipta.id", name: "Kresna", avatarUrl: null },
  authMethod: "SESSION",
};

const collabActor: AuthenticatedActor = {
  user: { id: "collab_1", email: "andi@ikhlascipta.id", name: "Andi", avatarUrl: null },
  authMethod: "SESSION",
};

const outsiderActor: AuthenticatedActor = {
  user: { id: "outsider_1", email: "other@test.id", name: "Outsider", avatarUrl: null },
  authMethod: "PAT",
  patName: "Outsider MCP",
};

describe("Board Service & Member RBAC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menginisialisasi board baru dengan tepat 5 kolom tetap dan 0 ContextDoc", async () => {
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
    mockPrisma.board.create.mockImplementation(
      async (args: { data: { columns: { create: unknown[] } } }) => ({
        id: "board_new",
        title: "Proyek Baru",
        columns: args.data.columns.create,
        _count: { contextDocs: 0, uiPages: 0 },
      })
    );

    const board = (await createBoardWithFixedColumns("owner_1", {
      title: "Proyek Baru",
    })) as { columns: Array<{ title: string }>; _count: { contextDocs: number } };

    expect(board.columns.map((c) => c.title)).toEqual(
      DEFAULT_BOARD_COLUMNS.map((c) => c.title)
    );
    expect(board.columns).toHaveLength(5);
    expect(board._count.contextDocs).toBe(0);
  });

  it("mengizinkan OWNER mengundang kolaborator terdaftar", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "OWNER" }],
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "collab_1",
      name: "Andi",
      email: "andi@ikhlascipta.id",
      avatarUrl: null,
    });
    mockPrisma.boardMember.findUnique.mockResolvedValue(null);
    mockPrisma.boardMember.create.mockResolvedValue({
      userId: "collab_1",
      role: "COLLABORATOR",
      user: { id: "collab_1", name: "Andi", email: "andi@ikhlascipta.id", avatarUrl: null },
    });

    const member = await inviteBoardMember("board_1", ownerActor, {
      email: "andi@ikhlascipta.id",
    });

    expect(member.role).toBe("COLLABORATOR");
    expect(member.email).toBe("andi@ikhlascipta.id");
  });

  it("menolak COLLABORATOR menghapus board atau mengundang anggota (403 FORBIDDEN)", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "COLLABORATOR" }],
    });

    await expect(deleteBoard("board_1", collabActor)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    await expect(
      inviteBoardMember("board_1", collabActor, { email: "new@test.id" })
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("menolak OWNER menghapus dirinya sendiri dari board (400 BAD_REQUEST)", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "OWNER" }],
    });

    await expect(
      removeBoardMember("board_1", "owner_1", ownerActor)
    ).rejects.toMatchObject({
      status: 400,
      code: "BAD_REQUEST",
    });
  });

  it("menolak non-member mengakses detail board (403 FORBIDDEN)", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [],
    });

    await expect(
      getBoardDetail("board_1", outsiderActor, { logDeniedAsMcp: true })
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(mockPrisma.traceLog.create).toHaveBeenCalledTimes(1);
  });
});
