import type { UiPageKind } from "@prisma/client";
import { requireBoardAccess, type AuthenticatedActor } from "@/lib/auth/rbac";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  sanitizeCssContent,
  sanitizeHtmlContent,
} from "@/lib/sanitize-html";
import { recordTraceLog } from "@/lib/trace-logger";
import type {
  CreateAnnotationInput,
  UpdateAnnotationInput,
  UpdateUiPageInput,
  UpsertUiPageInput,
} from "@/lib/validators/ui-studio";

export async function listUiPages(
  boardId: string,
  actor: AuthenticatedActor,
  options: { kind?: UiPageKind; logDeniedAsMcp?: boolean } = {}
) {
  await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "list_ui_pages",
  });

  const pages = await prisma.uiPage.findMany({
    where: {
      boardId,
      ...(options.kind ? { kind: options.kind } : {}),
    },
    orderBy: [{ kind: "asc" }, { order: "asc" }, { title: "asc" }],
    include: {
      annotations: {
        orderBy: { createdAt: "asc" },
        include: {
          author: { select: { id: true, name: true } },
          card: {
            select: {
              id: true,
              title: true,
              column: { select: { title: true } },
            },
          },
        },
      },
    },
  });

  return pages.map((page) => ({
    ...page,
    openPinCount: page.annotations.filter((a) => a.status === "OPEN").length,
    resolvedPinCount: page.annotations.filter((a) => a.status === "RESOLVED")
      .length,
  }));
}

export async function upsertUiPage(
  boardId: string,
  actor: AuthenticatedActor,
  input: UpsertUiPageInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "push_ui_page",
  });

  const safeHtml = sanitizeHtmlContent(input.htmlContent);
  const safeCss = sanitizeCssContent(input.cssContent ?? "");

  return prisma.uiPage.upsert({
    where: { boardId_path: { boardId, path: input.path } },
    create: {
      boardId,
      kind: input.kind,
      title: input.title,
      path: input.path,
      description: input.description ?? null,
      htmlContent: safeHtml,
      cssContent: safeCss,
      status: input.status ?? "DRAFT",
      order: input.order ?? 0,
    },
    update: {
      kind: input.kind,
      title: input.title,
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      htmlContent: safeHtml,
      cssContent: safeCss,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.order !== undefined ? { order: input.order } : {}),
    },
  });
}

export async function updateUiPage(
  boardId: string,
  pageId: string,
  actor: AuthenticatedActor,
  input: UpdateUiPageInput
) {
  await requireBoardAccess(boardId, actor, { action: "update_ui_page" });

  const existing = await prisma.uiPage.findFirst({
    where: { id: pageId, boardId },
    select: { id: true, path: true },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Halaman UI Studio tidak ditemukan.");
  }

  if (input.path !== undefined && input.path !== existing.path) {
    const conflict = await prisma.uiPage.findFirst({
      where: { boardId, path: input.path, NOT: { id: existing.id } },
      select: { id: true },
    });
    if (conflict) {
      throw new AppError(
        409,
        "CONFLICT",
        `Path "${input.path}" sudah digunakan oleh halaman lain pada board ini.`
      );
    }
  }

  return prisma.uiPage.update({
    where: { id: existing.id },
    data: {
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.path !== undefined ? { path: input.path } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.htmlContent !== undefined
        ? { htmlContent: sanitizeHtmlContent(input.htmlContent) }
        : {}),
      ...(input.cssContent !== undefined
        ? { cssContent: sanitizeCssContent(input.cssContent) }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.order !== undefined ? { order: input.order } : {}),
    },
  });
}

export async function deleteUiPage(
  boardId: string,
  pageId: string,
  actor: AuthenticatedActor
) {
  await requireBoardAccess(boardId, actor, { action: "delete_ui_page" });

  const existing = await prisma.uiPage.findFirst({
    where: { id: pageId, boardId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Halaman UI Studio tidak ditemukan.");
  }

  await prisma.uiPage.delete({ where: { id: existing.id } });
  return { deleted: true, id: existing.id };
}

export async function createUiAnnotation(
  boardId: string,
  pageId: string,
  actor: AuthenticatedActor,
  input: CreateAnnotationInput
) {
  await requireBoardAccess(boardId, actor, { action: "create_ui_pin" });

  const page = await prisma.uiPage.findFirst({
    where: { id: pageId, boardId },
    select: { id: true, title: true, path: true },
  });

  if (!page) {
    throw new AppError(404, "NOT_FOUND", "Halaman UI Studio tidak ditemukan.");
  }

  return prisma.$transaction(async (tx) => {
    let linkedCardId = input.cardId ?? null;

    if (linkedCardId) {
      const existingCard = await tx.card.findFirst({
        where: {
          id: linkedCardId,
          column: { boardId },
        },
        select: { id: true },
      });
      if (!existingCard) {
        throw new AppError(
          404,
          "NOT_FOUND",
          "Kartu tidak ditemukan pada board ini."
        );
      }
    }

    if (!linkedCardId) {
      const todoColumn = await tx.column.findUnique({
        where: { boardId_title: { boardId, title: "To Do" } },
      });

      if (!todoColumn) {
        throw new AppError(
          500,
          "INTERNAL_ERROR",
          "Kolom To Do tidak ditemukan pada board."
        );
      }

      const cardCount = await tx.card.count({
        where: { columnId: todoColumn.id },
      });

      const shortComment =
        input.comment.length > 72
          ? `${input.comment.slice(0, 72)}...`
          : input.comment;

      const width = input.width ?? 18;
      const height = input.height ?? 12;

      const createdCard = await tx.card.create({
        data: {
          columnId: todoColumn.id,
          title: `[UI Revisi] ${page.title}: ${shortComment}`,
          description: `Blok revisi pada halaman **${page.title}** (\`${page.path}\`) di area (${Math.round(input.posX)}%, ${Math.round(input.posY)}%) ukuran ${Math.round(width)}%×${Math.round(height)}%:\n\n${input.comment}`,
          priority: "HIGH",
          tags: ["ui-revision"],
          order: cardCount,
        },
      });
      linkedCardId = createdCard.id;
    }

    const width = input.width ?? 18;
    const height = input.height ?? 12;

    const annotation = await tx.uiAnnotation.create({
      data: {
        pageId: page.id,
        authorId: actor.user.id,
        cardId: linkedCardId,
        posX: input.posX,
        posY: input.posY,
        width,
        height,
        comment: input.comment,
        status: "OPEN",
      },
      include: {
        author: { select: { id: true, name: true } },
        card: {
          select: {
            id: true,
            title: true,
            column: { select: { title: true } },
          },
        },
      },
    });

    await recordTraceLog(
      {
        boardId,
        cardId: linkedCardId,
        actorType: actor.authMethod === "PAT" ? "AI" : "HUMAN",
        actorName: actor.patName ?? actor.user.name,
        category: "UI_PIN",
        action: `create_ui_pin:${page.path}`,
        status: "OPEN",
        metadata: {
          pinId: annotation.id,
          pageId: page.id,
          path: page.path,
          posX: input.posX,
          posY: input.posY,
          width,
          height,
        },
      },
      tx
    );

    return annotation;
  });
}

export async function updateUiAnnotationStatus(
  pinId: string,
  actor: AuthenticatedActor,
  input: UpdateAnnotationInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  const existing = await prisma.uiAnnotation.findUnique({
    where: { id: pinId },
    include: {
      page: { select: { id: true, boardId: true, path: true, title: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Blok revisi UI Studio tidak ditemukan.");
  }

  await requireBoardAccess(existing.page.boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: input.status ? "resolve_ui_pin" : "update_ui_pin",
  });

  const traceAction =
    input.status !== undefined && input.status !== existing.status
      ? input.status === "RESOLVED"
        ? `resolve_ui_pin:${existing.page.path}`
        : `reopen_ui_pin:${existing.page.path}`
      : `update_ui_pin:${existing.page.path}`;

  const updated = await prisma.$transaction(async (tx) => {
    const updatedAnnotation = await tx.uiAnnotation.update({
      where: { id: existing.id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.comment !== undefined ? { comment: input.comment } : {}),
        ...(input.posX !== undefined ? { posX: input.posX } : {}),
        ...(input.posY !== undefined ? { posY: input.posY } : {}),
        ...(input.width !== undefined ? { width: input.width } : {}),
        ...(input.height !== undefined ? { height: input.height } : {}),
      },
      include: {
        author: { select: { id: true, name: true } },
        card: {
          select: {
            id: true,
            title: true,
            column: { select: { title: true } },
          },
        },
      },
    });

    if (input.resolutionNote && existing.cardId) {
      const isAi = actor.authMethod === "PAT";
      await tx.comment.create({
        data: {
          cardId: existing.cardId,
          userId: actor.user.id,
          authorName: isAi ? (actor.patName ?? actor.user.name) : actor.user.name,
          isAiGenerated: isAi,
          content: `[UI Revisi ${updatedAnnotation.status}] ${existing.page.path}: ${input.resolutionNote}`,
        },
      });
    }

    await recordTraceLog(
      {
        boardId: existing.page.boardId,
        cardId: existing.cardId,
        actorType: actor.authMethod === "PAT" ? "AI" : "HUMAN",
        actorName: actor.patName ?? actor.user.name,
        category: "UI_PIN",
        action: traceAction,
        status: updatedAnnotation.status,
        metadata: {
          pinId: existing.id,
          pageId: existing.page.id,
          ...(input.resolutionNote ? { resolutionNote: input.resolutionNote } : {}),
        },
      },
      tx
    );

    return updatedAnnotation;
  });

  return updated;
}

export async function deleteUiAnnotation(
  pinId: string,
  actor: AuthenticatedActor
) {
  const existing = await prisma.uiAnnotation.findUnique({
    where: { id: pinId },
    include: {
      page: { select: { id: true, boardId: true, path: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Blok revisi UI Studio tidak ditemukan.");
  }

  await requireBoardAccess(existing.page.boardId, actor, {
    action: "delete_ui_pin",
  });

  await prisma.uiAnnotation.delete({ where: { id: existing.id } });

  await recordTraceLog({
    boardId: existing.page.boardId,
    cardId: existing.cardId,
    actorType: actor.authMethod === "PAT" ? "AI" : "HUMAN",
    actorName: actor.patName ?? actor.user.name,
    category: "UI_PIN",
    action: `delete_ui_pin:${existing.page.path}`,
    status: "SUCCESS",
    metadata: {
      pinId: existing.id,
      pageId: existing.page.id,
    },
  });

  return { deleted: true, id: existing.id };
}
