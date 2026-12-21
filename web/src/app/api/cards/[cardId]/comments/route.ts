import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { addCardComment } from "@/lib/services/review-gate";
import { addCommentSchema } from "@/lib/validators/card";

interface RouteContext {
  params: Promise<{ cardId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { cardId } = await context.params;
    const body: unknown = await request.json();
    const input = addCommentSchema.parse(body);
    const comment = await addCardComment(cardId, actor, input);
    return ok({ comment }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
