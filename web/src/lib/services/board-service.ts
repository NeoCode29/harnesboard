import { BoardRole } from "@prisma/client";
import { requireBoardAccess, type AuthenticatedActor } from "@/lib/auth/rbac";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import type {
  CreateBoardInput,
  InviteMemberInput,
  UpdateBoardInput,
} from "@/lib/validators/board";

export const DEFAULT_BOARD_COLUMNS = [
  { title: "Backlog", order: 0, colorCode: "#71717a" },
  { title: "To Do", order: 1, colorCode: "#52525b" },
  { title: "In Progress", order: 2, colorCode: "#09090b" },
  { title: "Review", order: 3, colorCode: "#f97316" },
  { title: "Done", order: 4, colorCode: "#18181b" },
] as const;

export async function listAccessibleBoards(userId: string) {
  const boards = await prisma.board.findMany({
    where: {
      OR: [{ ownerId: userId }, { members: { some: { userId } } }],
    },
    orderBy: [{ isFavorite: "desc" }, { updatedAt: "desc" }],
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      columns: {
        orderBy: { order: "asc" },
        include: {
          _count: { select: { cards: true } },
        },
      },
      _count: {
        select: {
          contextDocs: true,
          uiPages: true,
        },
      },
    },
  });

  return boards.map((b) => ({
    id: b.id,
    title: b.title,
    description: b.description,
    isFavorite: b.isFavorite,
    ownerId: b.ownerId,
    owner: b.owner,
    role: b.ownerId === userId ? BoardRole.OWNER : BoardRole.COLLABORATOR,
    members: b.members.map((m) => ({
      userId: m.userId,
      role: m.role,
      name: m.user.name,
      email: m.user.email,
      avatarUrl: m.user.avatarUrl,
    })),
    columns: b.columns.map((c) => ({
      id: c.id,
      title: c.title,
      order: c.order,
      cardCount: c._count.cards,
    })),
    totalCards: b.columns.reduce((sum, c) => sum + c._count.cards, 0),
    contextDocCount: b._count.contextDocs,
    uiPageCount: b._count.uiPages,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  }));
}

export async function createBoardWithFixedColumns(
  ownerId: string,
  input: CreateBoardInput
) {
  return prisma.$transaction(async (tx) => {
    const board = await tx.board.create({
      data: {
        title: input.title,
        description: input.description ?? null,
        ownerId,
        members: {
          create: {
            userId: ownerId,
            role: BoardRole.OWNER,
          },
        },
        columns: {
          create: DEFAULT_BOARD_COLUMNS.map((col) => ({
            title: col.title,
            order: col.order,
            colorCode: col.colorCode,
          })),
        },
      },
      include: {
        columns: { orderBy: { order: "asc" } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          },
        },
        _count: { select: { contextDocs: true, uiPages: true } },
      },
    });

    return board;
  });
}

export async function getBoardDetail(
  boardId: string,
  actor: AuthenticatedActor,
  options: { logDeniedAsMcp?: boolean; action?: string } = {}
) {
  const access = await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: options.action ?? "get_board",
  });

  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      columns: {
        orderBy: { order: "asc" },
        include: {
          cards: {
            orderBy: { order: "asc" },
            include: {
              uiAnnotations: {
                where: { status: "OPEN" },
                select: { id: true },
              },
              _count: { select: { comments: true } },
            },
          },
        },
      },
      _count: {
        select: { contextDocs: true, uiPages: true, traceLogs: true },
      },
    },
  });

  if (!board) {
    throw new AppError(404, "NOT_FOUND", "Board tidak ditemukan.");
  }

  return {
    ...board,
    currentUserRole: access.role,
  };
}

export async function updateBoard(
  boardId: string,
  actor: AuthenticatedActor,
  input: UpdateBoardInput
) {
  await requireBoardAccess(boardId, actor, { requireOwner: true });

  return prisma.board.update({
    where: { id: boardId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.isFavorite !== undefined
        ? { isFavorite: input.isFavorite }
        : {}),
    },
  });
}

export async function deleteBoard(boardId: string, actor: AuthenticatedActor) {
  await requireBoardAccess(boardId, actor, { requireOwner: true });
  await prisma.board.delete({ where: { id: boardId } });
  return { deleted: true, id: boardId };
}

export async function inviteBoardMember(
  boardId: string,
  actor: AuthenticatedActor,
  input: InviteMemberInput
) {
  await requireBoardAccess(boardId, actor, { requireOwner: true });

  const targetUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, name: true, email: true, avatarUrl: true },
  });

  if (!targetUser) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Pengguna dengan email tersebut belum terdaftar."
    );
  }

  const existing = await prisma.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId: targetUser.id } },
  });

  if (existing) {
    throw new AppError(
      409,
      "CONFLICT",
      "Pengguna tersebut sudah menjadi anggota board ini."
    );
  }

  const membership = await prisma.boardMember.create({
    data: {
      boardId,
      userId: targetUser.id,
      role: BoardRole.COLLABORATOR,
    },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  return {
    userId: membership.userId,
    role: membership.role,
    name: membership.user.name,
    email: membership.user.email,
    avatarUrl: membership.user.avatarUrl,
  };
}

export async function removeBoardMember(
  boardId: string,
  targetUserId: string,
  actor: AuthenticatedActor
) {
  await requireBoardAccess(boardId, actor, { requireOwner: true });

  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { ownerId: true },
  });

  if (!board) {
    throw new AppError(404, "NOT_FOUND", "Board tidak ditemukan.");
  }

  if (targetUserId === board.ownerId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "OWNER tidak dapat menghapus dirinya sendiri dari board."
    );
  }

  const existing = await prisma.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId: targetUserId } },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Anggota tidak ditemukan pada board.");
  }

  await prisma.boardMember.delete({
    where: { boardId_userId: { boardId, userId: targetUserId } },
  });

  return { removed: true, userId: targetUserId };
}
