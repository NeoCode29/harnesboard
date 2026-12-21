import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
  resetRateLimitStore,
} from "@/lib/rate-limit";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
  },
}));

import { POST as loginPost } from "@/app/api/auth/login/route";

describe("Rate Limiting Utility & Auth Route Protection", () => {
  beforeEach(() => {
    resetRateLimitStore();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("mengizinkan request hingga batas limit lalu menolak ke-(N+1) hingga window reset", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T10:00:00.000Z"));

    const r1 = await checkRateLimit("test:key", 2, 10_000);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);

    const r2 = await checkRateLimit("test:key", 2, 10_000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);

    const r3 = await checkRateLimit("test:key", 2, 10_000);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
    expect(r3.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    const headersDenied = rateLimitHeaders(r3);
    expect(headersDenied["Retry-After"]).toBeDefined();
    expect(headersDenied["X-RateLimit-Limit"]).toBe("2");
    expect(headersDenied["X-RateLimit-Remaining"]).toBe("0");

    const headersAllowed = rateLimitHeaders(r1);
    expect(headersAllowed["Retry-After"]).toBeUndefined();

    // Setelah window 10 detik berlalu, kuota reset
    vi.advanceTimersByTime(10_001);
    const r4 = await checkRateLimit("test:key", 2, 10_000);
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  it("mengekstrak IP client dari x-forwarded-for, x-real-ip, dan fallback", () => {
    const reqForwarded = new NextRequest("http://localhost:3000/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });
    expect(getClientIp(reqForwarded)).toBe("203.0.113.5");

    const reqRealIp = new NextRequest("http://localhost:3000/api/auth/login", {
      headers: { "x-real-ip": "198.51.100.7" },
    });
    expect(getClientIp(reqRealIp)).toBe("198.51.100.7");

    const reqFallback = new NextRequest("http://localhost:3000/api/auth/login");
    expect(getClientIp(reqFallback)).toBe("127.0.0.1");
  });

  it("mengembalikan 429 RATE_LIMITED pada POST /api/auth/login setelah melebihi batas", async () => {
    for (let i = 0; i < RATE_LIMITS.login.limit; i += 1) {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.99",
        },
        body: JSON.stringify({
          email: "brute@ikhlascipta.id",
          password: "wrong-password",
        }),
      });
      const res = await loginPost(req);
      expect(res.status).toBe(401);
    }

    const blockedReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.99",
      },
      body: JSON.stringify({
        email: "brute@ikhlascipta.id",
        password: "wrong-password",
      }),
    });
    const blockedRes = await loginPost(blockedReq);
    expect(blockedRes.status).toBe(429);
    const body = (await blockedRes.json()) as { code: string };
    expect(body.code).toBe("RATE_LIMITED");
    expect(blockedRes.headers.get("Retry-After")).toBeTruthy();
  });
});
