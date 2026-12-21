import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { createCard } from "@/lib/services/review-gate";
import { createCardSchema } from "@/lib/validators/card";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = createCardSchema.parse(body);
    const card = await createCard(id, actor, input);
    return ok({ card }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
