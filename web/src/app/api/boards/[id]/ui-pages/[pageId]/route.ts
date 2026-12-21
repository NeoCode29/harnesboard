import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { deleteUiPage, updateUiPage } from "@/lib/services/ui-studio";
import { updateUiPageSchema } from "@/lib/validators/ui-studio";

interface RouteContext {
  params: Promise<{ id: string; pageId: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });
    const { id, pageId } = await context.params;
    const body: unknown = await request.json();
    const input = updateUiPageSchema.parse(body);
    const page = await updateUiPage(id, pageId, actor, input);
    return ok({ page });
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
    const { id, pageId } = await context.params;
    const result = await deleteUiPage(id, pageId, actor);
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
