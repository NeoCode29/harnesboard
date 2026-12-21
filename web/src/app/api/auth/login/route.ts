import type { NextRequest } from "next/server";
import {
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth/session";
import { AppError, fail, handleRouteError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validators/auth";

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const input = loginSchema.parse(body);

    const rl = await checkRateLimit(
      `login:${getClientIp(request)}:${input.email}`,
      RATE_LIMITS.login.limit,
      RATE_LIMITS.login.windowMs
    );
    if (!rl.allowed) {
      return fail(
        "Terlalu banyak percobaan login. Silakan coba lagi nanti.",
        "RATE_LIMITED",
        429,
        [],
        rateLimitHeaders(rl)
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "Email atau password salah.");
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, "UNAUTHORIZED", "Email atau password salah.");
    }

    const token = await createSessionToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    const response = ok({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
    });
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
