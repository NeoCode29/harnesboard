import { ContextScope } from "@prisma/client";
import { requireBoardAccess, type AuthenticatedActor } from "@/lib/auth/rbac";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { recordTraceLog } from "@/lib/trace-logger";
import {
  contextFileNameSchema,
  type UpsertContextDocInput,
} from "@/lib/validators/context";

export function validateContextFileName(fileName: string): string {
  const parsed = contextFileNameSchema.safeParse(fileName);
  if (!parsed.success) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Nama file konteks tidak valid."
    );
  }
  return parsed.data;
}

function inferScope(fileName: string): ContextScope {
  return fileName.toLowerCase().startsWith("feature-")
    ? ContextScope.FEATURE
    : ContextScope.CORE;
}

export async function listContextDocs(
  boardId: string,
  actor: AuthenticatedActor,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "list_context_docs",
  });

  return prisma.contextDoc.findMany({
    where: { boardId },
    orderBy: [{ scope: "asc" }, { order: "asc" }, { fileName: "asc" }],
    select: {
      id: true,
      fileName: true,
      title: true,
      scope: true,
      version: true,
      order: true,
      updatedAt: true,
      createdAt: true,
    },
  });
}

export async function pullContextDoc(
  boardId: string,
  rawFileName: string,
  actor: AuthenticatedActor,
  options: { localVersion?: number; logDeniedAsMcp?: boolean } = {}
) {
  const fileName = validateContextFileName(rawFileName);
  await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "pull_context_doc",
  });

  const doc = await prisma.contextDoc.findUnique({
    where: { boardId_fileName: { boardId, fileName } },
  });

  if (!doc) {
    throw new AppError(
      404,
      "NOT_FOUND",
      `Dokumen konteks "${fileName}" tidak ditemukan.`
    );
  }

  const isOutdated =
    typeof options.localVersion === "number" &&
    options.localVersion < doc.version;

  await recordTraceLog({
    boardId,
    actorType: actor.authMethod === "PAT" ? "AI" : "HUMAN",
    actorName: actor.patName ?? actor.user.name,
    category: "CONTEXT_PULL",
    action: `pull_context_doc:${fileName}`,
    status: isOutdated ? "OUTDATED" : "SUCCESS",
    metadata: {
      fileName,
      serverVersion: doc.version,
      ...(options.localVersion !== undefined
        ? { localVersion: options.localVersion }
        : {}),
    },
  });

  return {
    doc,
    syncStatus: isOutdated ? ("OUTDATED" as const) : ("UP_TO_DATE" as const),
  };
}

export async function upsertContextDoc(
  boardId: string,
  rawFileName: string,
  actor: AuthenticatedActor,
  input: UpsertContextDocInput,
  options: { logDeniedAsMcp?: boolean } = {}
) {
  const fileName = validateContextFileName(rawFileName);
  await requireBoardAccess(boardId, actor, {
    logDeniedAsMcp: options.logDeniedAsMcp,
    action: "push_context_doc",
  });

  const scope = input.scope ?? inferScope(fileName);
  const existing = await prisma.contextDoc.findUnique({
    where: { boardId_fileName: { boardId, fileName } },
    select: { id: true, version: true },
  });

  if (!existing) {
    return prisma.contextDoc.create({
      data: {
        boardId,
        fileName,
        title: input.title,
        scope,
        content: input.content,
        version: 1,
        order: input.order ?? 0,
      },
    });
  }

  return prisma.contextDoc.update({
    where: { id: existing.id },
    data: {
      title: input.title,
      scope,
      content: input.content,
      version: { increment: 1 },
      ...(input.order !== undefined ? { order: input.order } : {}),
    },
  });
}

export async function deleteContextDoc(
  boardId: string,
  rawFileName: string,
  actor: AuthenticatedActor
) {
  const fileName = validateContextFileName(rawFileName);
  await requireBoardAccess(boardId, actor, { action: "delete_context_doc" });

  const existing = await prisma.contextDoc.findUnique({
    where: { boardId_fileName: { boardId, fileName } },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(
      404,
      "NOT_FOUND",
      `Dokumen konteks "${fileName}" tidak ditemukan.`
    );
  }

  await prisma.contextDoc.delete({ where: { id: existing.id } });
  return { deleted: true, fileName };
}
