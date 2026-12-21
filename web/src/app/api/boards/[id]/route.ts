import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import {
  deleteBoard,
  getBoardDetail,
  updateBoard,
} from "@/lib/services/board-service";
import { updateBoardSchema } from "@/lib/validators/board";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { id } = await context.params;
    const board = await getBoardDetail(id, actor);
    return ok({ board });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = updateBoardSchema.parse(body);
    const board = await updateBoard(id, actor, input);
    return ok({ board });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const { id } = await context.params;
    const result = await deleteBoard(id, actor);
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
