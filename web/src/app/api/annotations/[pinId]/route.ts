import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import {
  deleteUiAnnotation,
  updateUiAnnotationStatus,
} from "@/lib/services/ui-studio";
import { updateAnnotationSchema } from "@/lib/validators/ui-studio";

interface RouteContext {
  params: Promise<{ pinId: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { pinId } = await context.params;
    const body: unknown = await request.json();
    const input = updateAnnotationSchema.parse(body);
    const annotation = await updateUiAnnotationStatus(pinId, actor, input);
    return ok({ annotation });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { pinId } = await context.params;
    const result = await deleteUiAnnotation(pinId, actor);
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
