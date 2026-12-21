import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import {
  deleteCard,
  getCardDetail,
  updateCard,
} from "@/lib/services/review-gate";
import { updateCardSchema } from "@/lib/validators/card";

interface RouteContext {
  params: Promise<{ cardId: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { cardId } = await context.params;
    const card = await getCardDetail(cardId, actor);
    return ok({ card });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { cardId } = await context.params;
    const body: unknown = await request.json();
    const input = updateCardSchema.parse(body);
    const card = await updateCard(cardId, actor, input);
    return ok({ card });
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
    const { cardId } = await context.params;
    const result = await deleteCard(cardId, actor);
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
