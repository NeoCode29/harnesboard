import type { Prisma } from "@prisma/client";
import { requireBoardAccess, type AuthenticatedActor } from "@/lib/auth/rbac";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { recordTraceLog } from "@/lib/trace-logger";
import type {
  AddCommentInput,
  CreateCardInput,
  MoveCardInput,
  SubmitContextReportInput,
  UpdateCardInput,
  VerifyContextReportInput,
} from "@/lib/validators/card";
import type { ReportItem } from "@/types/domain";

function parseReportItems(raw: unknown): ReportItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ReportItem => {
    if (!item || typeof item !== "object") return false;
    const obj = item as Record<string, unknown>;
    return (
      typeof obj.id === "string" &&
      typeof obj.rule === "string" &&
      typeof obj.file === "string" &&
      typeof obj.lines === "string" &&
      (obj.status === "CLAIMED" ||
        obj.status === "VERIFIED" ||
        obj.status === "REJECTED")
    );
  });
}

async function resolveCardWithBoardAccess(
  cardId: string,
  actor: AuthenticatedActor,
  options: { logDeniedAsMcp?: boolean; action?: string } = {}
) {
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    include: {
      column: {
        select: { id: true, title: true, boardId: true },
      },
      uiAnnotations: {
        include: {
          page: { select: { id: true, title: true, path: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      comments: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!card) {
    throw new AppError(404, "NOT_FOUND", "Kartu tidak ditemukan.");
  }

  await requireBoardAccess(card.column.boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: options.action,
  });

  return card;
}

export async function createCard(
  boardId: string,
  actor: AuthenticatedActor,
  input: CreateCardInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "create_card",
  });

  const targetColumn = input.columnId
    ? await prisma.column.findFirst({
        where: { id: input.columnId, boardId },
      })
    : await prisma.column.findUnique({
        where: {
          boardId_title: {
            boardId,
            title: input.columnTitle ?? "To Do",
          },
        },
      });

  if (!targetColumn) {
    throw new AppError(404, "NOT_FOUND", "Kolom tujuan tidak ditemukan.");
  }

  const cardCount = await prisma.card.count({
    where: { columnId: targetColumn.id },
  });

  return prisma.card.create({
    data: {
      columnId: targetColumn.id,
      title: input.title,
      description: input.description ?? "",
      priority: input.priority ?? "MEDIUM",
      tags: input.tags ?? [],
      order: cardCount,
    },
    include: {
      column: { select: { id: true, title: true, boardId: true } },
    },
  });
}

export async function getCardDetail(
  cardId: string,
  actor: AuthenticatedActor,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  const card = await resolveCardWithBoardAccess(cardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "get_card",
  });

  return {
    ...card,
    reportItems: parseReportItems(card.reportItems),
  };
}

export async function updateCard(
  cardId: string,
  actor: AuthenticatedActor,
  input: UpdateCardInput
) {
  await resolveCardWithBoardAccess(cardId, actor, { action: "update_card" });

  return prisma.card.update({
    where: { id: cardId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
    },
  });
}

export async function deleteCard(cardId: string, actor: AuthenticatedActor) {
  await resolveCardWithBoardAccess(cardId, actor, { action: "delete_card" });
  await prisma.card.delete({ where: { id: cardId } });
  return { deleted: true, id: cardId };
}

export async function moveCard(
  cardId: string,
  actor: AuthenticatedActor,
  input: MoveCardInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  const card = await resolveCardWithBoardAccess(cardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "move_card",
  });

  // 1. Review Gate: -> Review
  if (input.targetColumn === "Review") {
    if (card.reportStatus === "NONE" || card.reportStatus === "REJECTED") {
      throw new AppError(
        422,
        "REVIEW_GATE_BLOCKED",
        "Kartu tidak dapat masuk ke Review sebelum Context Report dikirim (submit_context_report)."
      );
    }
  }

  // 2. Review Gate: -> Done
  if (input.targetColumn === "Done") {
    if (actor.authMethod === "PAT") {
      throw new AppError(
        422,
        "AI_CANNOT_MARK_DONE",
        "AI Agent dilarang memindahkan kartu ke Done (Never Auto-Done). Hanya reviewer manusia yang berwenang."
      );
    }

    if (card.reportStatus !== "VERIFIED") {
      throw new AppError(
        422,
        "REVIEW_GATE_BLOCKED",
        "Kartu belum dapat masuk ke Done karena Context Report belum berstatus VERIFIED."
      );
    }

    const openPinCount = card.uiAnnotations.filter(
      (pin) => pin.status === "OPEN"
    ).length;
    if (openPinCount > 0) {
      throw new AppError(
        422,
        "OPEN_UI_PINS_REMAINING",
        `Kartu ditahan sebelum Done karena masih terdapat ${openPinCount} Pin Revisi UI Studio berstatus OPEN.`
      );
    }
  }

  const destColumn = await prisma.column.findUnique({
    where: {
      boardId_title: {
        boardId: card.column.boardId,
        title: input.targetColumn,
      },
    },
  });

  if (!destColumn) {
    throw new AppError(404, "NOT_FOUND", "Kolom tujuan tidak ditemukan.");
  }

  const nextOrder =
    input.order ??
    (await prisma.card.count({ where: { columnId: destColumn.id } }));

  return prisma.card.update({
    where: { id: card.id },
    data: {
      columnId: destColumn.id,
      order: nextOrder,
    },
    include: {
      column: { select: { id: true, title: true, boardId: true } },
    },
  });
}

export async function submitContextReport(
  cardId: string,
  actor: AuthenticatedActor,
  input: SubmitContextReportInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  const card = await resolveCardWithBoardAccess(cardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "submit_context_report",
  });

  const claimedItems: ReportItem[] = input.items.map((item) => ({
    id: item.id,
    rule: item.rule,
    file: item.file,
    lines: item.lines,
    status: "CLAIMED",
  }));

  const updated = await prisma.card.update({
    where: { id: card.id },
    data: {
      reportStatus: "CLAIMED",
      reportItems: claimedItems as unknown as Prisma.InputJsonValue,
    },
  });

  await recordTraceLog({
    boardId: card.column.boardId,
    cardId: card.id,
    actorType: actor.authMethod === "PAT" ? "AI" : "HUMAN",
    actorName: actor.patName ?? actor.user.name,
    category: "CONTEXT_REPORT",
    action: "submit_context_report",
    status: "CLAIMED",
    retryCount: card.revisionCount,
    metadata: { itemCount: claimedItems.length },
  });

  return {
    ...updated,
    reportItems: claimedItems,
  };
}

export async function verifyContextReport(
  cardId: string,
  actor: AuthenticatedActor,
  input: VerifyContextReportInput
) {
  if (actor.authMethod !== "SESSION") {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Verifikasi Context Report hanya dapat dilakukan oleh reviewer manusia melalui sesi Web."
    );
  }

  const card = await resolveCardWithBoardAccess(cardId, actor, {
    action: "verify_context_report",
  });

  const existingItems = parseReportItems(card.reportItems);
  if (existingItems.length === 0) {
    throw new AppError(
      422,
      "REVIEW_GATE_BLOCKED",
      "Kartu belum memiliki item Context Report untuk diverifikasi."
    );
  }

  const decisionMap = new Map(input.items.map((item) => [item.id, item]));
  const updatedItems: ReportItem[] = existingItems.map((item) => {
    const decision = decisionMap.get(item.id);
    if (!decision) return item;
    return {
      ...item,
      status: decision.status,
      ...(decision.note ? { note: decision.note } : { note: undefined }),
    };
  });

  const verifiedCount = updatedItems.filter(
    (i) => i.status === "VERIFIED"
  ).length;
  const hasRejected = updatedItems.some((i) => i.status === "REJECTED");
  const allVerified = verifiedCount === updatedItems.length;
  const score = Number(
    ((verifiedCount / updatedItems.length) * 100).toFixed(1)
  );

  const nextStatus = allVerified
    ? "VERIFIED"
    : hasRejected
      ? "REJECTED"
      : "CLAIMED";
  const nextRevisionCount = hasRejected
    ? card.revisionCount + 1
    : card.revisionCount;

  const updated = await prisma.$transaction(async (tx) => {
    const updatedCard = await tx.card.update({
      where: { id: card.id },
      data: {
        reportStatus: nextStatus,
        reportItems: updatedItems as unknown as Prisma.InputJsonValue,
        revisionCount: nextRevisionCount,
      },
    });

    if (input.comment && input.comment.trim().length > 0) {
      await tx.comment.create({
        data: {
          cardId: card.id,
          userId: actor.user.id,
          authorName: actor.user.name,
          isAiGenerated: false,
          content: input.comment.trim(),
        },
      });
    }

    await recordTraceLog(
      {
        boardId: card.column.boardId,
        cardId: card.id,
        actorType: "HUMAN",
        actorName: actor.user.name,
        category: "CONTEXT_REPORT",
        action: "verify_context_report",
        status: nextStatus,
        score,
        retryCount: nextRevisionCount,
        metadata: {
          verifiedCount,
          totalCount: updatedItems.length,
        },
      },
      tx
    );

    return updatedCard;
  });

  return {
    card: {
      ...updated,
      reportItems: updatedItems,
    },
    score,
    reportStatus: nextStatus,
    revisionCount: nextRevisionCount,
  };
}

export async function addCardComment(
  cardId: string,
  actor: AuthenticatedActor,
  input: AddCommentInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  const card = await resolveCardWithBoardAccess(cardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "add_card_comment",
  });

  const isAi =
    actor.authMethod === "PAT" ? true : (input.isAiGenerated ?? false);

  return prisma.comment.create({
    data: {
      cardId: card.id,
      userId: actor.user.id,
      authorName: isAi ? (actor.patName ?? actor.user.name) : actor.user.name,
      isAiGenerated: isAi,
      content: input.content,
    },
  });
}
