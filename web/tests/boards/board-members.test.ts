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
  updateBoard,
} from "@/lib/services/board-service";
import { updateBoardSchema } from "@/lib/validators/board";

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

  it("mengizinkan OWNER memperbarui title dan mengosongkan description board", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "OWNER" }],
    });
    mockPrisma.board.update.mockResolvedValue({
      id: "board_1",
      title: "Board Revisi",
      description: null,
      isFavorite: false,
    });

    const updated = await updateBoard("board_1", ownerActor, {
      title: "Board Revisi",
      description: null,
    });

    expect(mockPrisma.board.update).toHaveBeenCalledWith({
      where: { id: "board_1" },
      data: {
        title: "Board Revisi",
        description: null,
      },
    });
    expect(updated.title).toBe("Board Revisi");
    expect(updated.description).toBeNull();
  });

  it("menolak COLLABORATOR memperbarui informasi board (403 FORBIDDEN)", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "COLLABORATOR" }],
    });

    await expect(
      updateBoard("board_1", collabActor, { title: "Ilegal" })
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(mockPrisma.board.update).not.toHaveBeenCalled();
  });

  it("mengizinkan OWNER menghapus board secara permanen", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "OWNER" }],
    });
    mockPrisma.board.delete.mockResolvedValue({ id: "board_1" });

    const result = await deleteBoard("board_1", ownerActor);

    expect(mockPrisma.board.delete).toHaveBeenCalledWith({
      where: { id: "board_1" },
    });
    expect(result).toEqual({ deleted: true, id: "board_1" });
  });

  it("memvalidasi updateBoardSchema terhadap payload kosong, title pendek, dan null description", () => {
    expect(updateBoardSchema.safeParse({}).success).toBe(false);
    expect(updateBoardSchema.safeParse({ title: "A" }).success).toBe(false);

    const valid = updateBoardSchema.safeParse({
      title: "Board Baru",
      description: null,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toEqual({
        title: "Board Baru",
        description: null,
      });
    }
  });
});
