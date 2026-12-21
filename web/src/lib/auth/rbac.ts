import type { BoardRole } from "@prisma/client";
import type { NextRequest } from "next/server";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { recordTraceLog } from "@/lib/trace-logger";
import { extractBearerPat, verifyPatToken } from "@/lib/auth/pat";
import { verifySessionToken } from "@/lib/auth/session";
import { SESSION_COOKIE_NAME } from "@/types/domain";

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface AuthenticatedActor {
  user: SafeUser;
  authMethod: "SESSION" | "PAT";
  patId?: string;
  patName?: string;
}

export async function requireAuth(
  request: NextRequest,
  options: { allowSession?: boolean; allowPat?: boolean } = {}
): Promise<AuthenticatedActor> {
  const allowSession = options.allowSession ?? true;
  const allowPat = options.allowPat ?? true;

  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    if (!allowPat) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Endpoint ini hanya dapat diakses melalui sesi Web manusia."
      );
    }
    const rawPat = extractBearerPat(authHeader);
    if (!rawPat) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Personal Access Token tidak valid."
      );
    }
    const verified = await verifyPatToken(rawPat);
    if (!verified) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Personal Access Token tidak ditemukan atau telah dicabut."
      );
    }
    return {
      user: verified.user,
      authMethod: "PAT",
      patId: verified.patId,
      patName: verified.patName,
    };
  }

  if (allowSession) {
    const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (sessionToken) {
      const payload = await verifySessionToken(sessionToken);
      if (!payload) {
        throw new AppError(
          401,
          "UNAUTHORIZED",
          "Sesi login tidak valid atau telah kedaluwarsa."
        );
      }
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, name: true, avatarUrl: true },
      });
      if (!user) {
        throw new AppError(401, "UNAUTHORIZED", "Pengguna tidak ditemukan.");
      }
      return {
        user,
        authMethod: "SESSION",
      };
    }
  }

  throw new AppError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
}

export interface BoardAccessResult {
  boardId: string;
  role: BoardRole;
}

export async function requireBoardAccess(
  boardId: string,
  actor: AuthenticatedActor,
  options: {
    requireOwner?: boolean;
    logDeniedAsMcp?: boolean;
    action?: string;
  } = {}
): Promise<BoardAccessResult> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: {
      id: true,
      ownerId: true,
      members: {
        where: { userId: actor.user.id },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!board) {
    throw new AppError(404, "NOT_FOUND", "Board tidak ditemukan.");
  }

  const isOwner = board.ownerId === actor.user.id;
  const memberRole: BoardRole | null = isOwner
    ? "OWNER"
    : (board.members[0]?.role ?? null);

  if (!memberRole) {
    if (options.logDeniedAsMcp) {
      await recordTraceLog({
        boardId: board.id,
        actorType: actor.authMethod === "PAT" ? "AI" : "HUMAN",
        actorName: actor.patName ?? actor.user.name,
        category: "MCP_CALL",
        action: options.action ?? "board_access",
        status: "DENIED",
        metadata: { userId: actor.user.id, reason: "NON_MEMBER" },
      });
    }
    throw new AppError(
      403,
      "FORBIDDEN",
      "Anda bukan anggota board ini."
    );
  }

  if (options.requireOwner && memberRole !== "OWNER") {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Aksi ini hanya diperbolehkan untuk OWNER board."
    );
  }

  return { boardId: board.id, role: memberRole };
}
