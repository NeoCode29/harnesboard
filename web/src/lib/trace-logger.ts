import type { ActorType, Prisma, TraceCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type TraceStatus =
  | "SUCCESS"
  | "DENIED"
  | "OUTDATED"
  | "OPEN"
  | "RESOLVED"
  | "CLAIMED"
  | "VERIFIED"
  | "REJECTED";

export interface RecordTraceLogInput {
  boardId: string;
  cardId?: string | null;
  actorType: ActorType;
  actorName: string;
  category: TraceCategory;
  action: string;
  status: TraceStatus;
  score?: number | null;
  retryCount?: number | null;
  metadata?: Prisma.InputJsonValue;
}

type TraceLogWriter = {
  traceLog: {
    create: (args: {
      data: {
        boardId: string;
        cardId: string | null;
        actorType: ActorType;
        actorName: string;
        category: TraceCategory;
        action: string;
        status: string;
        score: number | null;
        retryCount: number | null;
        metadata?: Prisma.InputJsonValue;
      };
    }) => Promise<unknown>;
  };
};

export async function recordTraceLog(
  input: RecordTraceLogInput,
  db: TraceLogWriter = prisma
): Promise<void> {
  await db.traceLog.create({
    data: {
      boardId: input.boardId,
      cardId: input.cardId ?? null,
      actorType: input.actorType,
      actorName: input.actorName,
      category: input.category,
      action: input.action,
      status: input.status,
      score: input.score ?? null,
      retryCount: input.retryCount ?? null,
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
    },
  });
}
