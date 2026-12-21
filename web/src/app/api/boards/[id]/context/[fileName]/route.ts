import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import {
  deleteContextDoc,
  pullContextDoc,
  upsertContextDoc,
} from "@/lib/services/context-hub";
import { upsertContextDocSchema } from "@/lib/validators/context";

interface RouteContext {
  params: Promise<{ id: string; fileName: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: true,
    });
    const { id, fileName } = await context.params;
    const localVersionParam = request.nextUrl.searchParams.get("localVersion");
    const parsedLocal =
      localVersionParam !== null ? Number(localVersionParam) : undefined;
    const localVersion =
      parsedLocal !== undefined && Number.isInteger(parsedLocal)
        ? parsedLocal
        : undefined;

    const result = await pullContextDoc(id, decodeURIComponent(fileName), actor, {
      localVersion,
    });
    return ok(result);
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
    const { id, fileName } = await context.params;
    const body: unknown = await request.json();
    const input = upsertContextDocSchema.parse(body);
    const document = await upsertContextDoc(
      id,
      decodeURIComponent(fileName),
      actor,
      input
    );
    return ok({ document });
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
    const { id, fileName } = await context.params;
    const result = await deleteContextDoc(
      id,
      decodeURIComponent(fileName),
      actor
    );
    return ok(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
