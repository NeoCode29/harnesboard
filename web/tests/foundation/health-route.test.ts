import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $queryRaw: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { GET as healthGet } from "@/app/api/health/route";

describe("GET /api/health — Real Database Health Check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan 200 dengan db=up dan latencyMs saat PostgreSQL merespons", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);

    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        status: string;
        db: string;
        latencyMs: number;
        service: string;
        timestamp: string;
      };
    };
    expect(body.data.status).toBe("ok");
    expect(body.data.db).toBe("up");
    expect(typeof body.data.latencyMs).toBe("number");
    expect(body.data.service).toBe("harnesboard-v2-web");
  });

  it("mengembalikan 503 SERVICE_UNAVAILABLE saat database gagal tanpa membocorkan kredensial", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.$queryRaw.mockRejectedValueOnce(
      new Error("ECONNREFUSED postgresql://user:supersecret@localhost:5433/db")
    );

    try {
      const res = await healthGet();
      expect(res.status).toBe(503);
      const body = (await res.json()) as {
        error: string;
        code: string;
      };
      expect(body.code).toBe("SERVICE_UNAVAILABLE");
      expect(body.error).not.toContain("supersecret");
      expect(body.error).not.toContain("postgresql://");
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
