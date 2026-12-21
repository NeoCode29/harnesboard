import type { NextRequest } from "next/server";
import { generatePat } from "@/lib/auth/pat";
import { requireAuth } from "@/lib/auth/rbac";
import { handleRouteError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { createPatSchema } from "@/lib/validators/auth";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });

    const tokens = await prisma.personalAccessToken.findMany({
      where: { userId: actor.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        tokenHint: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });

    return ok({ tokens });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAuth(request, {
      allowSession: true,
      allowPat: false,
    });

    const body: unknown = await request.json();
    const input = createPatSchema.parse(body);
    const generated = generatePat();

    const record = await prisma.personalAccessToken.create({
      data: {
        name: input.name,
        tokenHash: generated.tokenHash,
        tokenHint: generated.tokenHint,
        userId: actor.user.id,
      },
      select: {
        id: true,
        name: true,
        tokenHint: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });

    return ok(
      {
        token: record,
        rawToken: generated.rawToken,
      },
      201
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
