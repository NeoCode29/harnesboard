import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/rbac";
import { AppError, handleRouteError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });

    const { id } = await context.params;
    const existing = await prisma.personalAccessToken.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Token tidak ditemukan.");
    }

    if (existing.userId !== actor.user.id) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Anda tidak memiliki izin untuk mencabut token ini."
      );
    }

    await prisma.personalAccessToken.delete({ where: { id: existing.id } });
    return ok({ revoked: true, id: existing.id });
  } catch (err) {
    return handleRouteError(err);
  }
}
