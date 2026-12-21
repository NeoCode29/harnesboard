import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { createUiAnnotation } from "@/lib/services/ui-studio";
import { createAnnotationSchema } from "@/lib/validators/ui-studio";

interface RouteContext {
  params: Promise<{ id: string; pageId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { id, pageId } = await context.params;
    const body: unknown = await request.json();
    const input = createAnnotationSchema.parse(body);
    const annotation = await createUiAnnotation(id, pageId, actor, input);
    return ok({ annotation }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
