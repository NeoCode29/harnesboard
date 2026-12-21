import { fail, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return ok({
      status: "ok",
      db: "up",
      latencyMs: Date.now() - startedAt,
      service: "harnesboard-v2-web",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[HEALTH_CHECK_ERROR]", err);
    return fail("Database tidak dapat dijangkau.", "SERVICE_UNAVAILABLE", 503);
  }
}
