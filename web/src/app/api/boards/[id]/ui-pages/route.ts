import type { UiPageKind } from "@prisma/client";
import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { listUiPages, upsertUiPage } from "@/lib/services/ui-studio";
import { upsertUiPageSchema } from "@/lib/validators/ui-studio";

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
    const kindParam = request.nextUrl.searchParams.get("kind");
    const kind: UiPageKind | undefined =
      kindParam === "PAGE" || kindParam === "TEMPLATE" ? kindParam : undefined;

    const pages = await listUiPages(id, actor, { kind });
    return ok({ pages });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = upsertUiPageSchema.parse(body);
    const page = await upsertUiPage(id, actor, input);
    return ok({ page });
  } catch (err) {
    return handleRouteError(err);
  }
}
