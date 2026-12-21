import type { NextRequest } from "next/server";
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth/session";
import { AppError, fail, handleRouteError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validators/auth";

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit(
      `register:${getClientIp(request)}`,
      RATE_LIMITS.register.limit,
      RATE_LIMITS.register.windowMs
    );
    if (!rl.allowed) {
      return fail(
        "Terlalu banyak permintaan registrasi. Silakan coba lagi nanti.",
        "RATE_LIMITED",
        429,
        [],
        rateLimitHeaders(rl)
      );
    }

    const body: unknown = await request.json();
    const input = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(409, "CONFLICT", "Email sudah terdaftar.");
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        createdAt: true,
      },
    });

    const token = await createSessionToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    const response = ok({ user }, 201);
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
