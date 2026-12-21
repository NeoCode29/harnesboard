import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import {
  createBoardWithFixedColumns,
  listAccessibleBoards,
} from "@/lib/services/board-service";
import { createBoardSchema } from "@/lib/validators/board";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const boards = await listAccessibleBoards(actor.user.id);
    return ok({ boards });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const body: unknown = await request.json();
    const input = createBoardSchema.parse(body);
    const board = await createBoardWithFixedColumns(actor.user.id, input);
    return ok({ board }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
