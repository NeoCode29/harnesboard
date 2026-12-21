import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError, fail, handleRouteError, ok } from "@/lib/http";
import { recordTraceLog } from "@/lib/trace-logger";
import { FIXED_COLUMN_TITLES, PAT_PREFIX, SESSION_COOKIE_NAME } from "@/types/domain";

describe("Foundation Core Helpers (http, trace-logger, domain)", () => {
  it("mengembalikan respons JSON standar { data } pada helper ok()", async () => {
    const res = ok({ status: "ok" }, 201);
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({ data: { status: "ok" } });
  });

  it("mengembalikan respons error terstruktur pada fail() dan handleRouteError(AppError)", async () => {
    const direct = fail("Gate ditolak", "REVIEW_GATE_BLOCKED", 422);
    expect(direct.status).toBe(422);
    await expect(direct.json()).resolves.toEqual({
      error: "Gate ditolak",
      code: "REVIEW_GATE_BLOCKED",
      details: [],
    });

    const handled = handleRouteError(
      new AppError(403, "FORBIDDEN", "Bukan anggota board")
    );
    expect(handled.status).toBe(403);
    await expect(handled.json()).resolves.toEqual({
      error: "Bukan anggota board",
      code: "FORBIDDEN",
      details: [],
    });
  });

  it("memetakan ZodError ke 400 VALIDATION_ERROR dengan detail path", async () => {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse({ email: "bukan-email" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const res = handleRouteError(parsed.error);
      expect(res.status).toBe(400);
      const body = (await res.json()) as {
        code: string;
        details: Array<{ path?: string; message: string }>;
      };
      expect(body.code).toBe("VALIDATION_ERROR");
      expect(body.details[0]?.path).toBe("email");
    }
  });

  it("mencatat TraceLog append-only melalui recordTraceLog()", async () => {
    const createMock = vi.fn().mockResolvedValue({ id: "log_1" });
    await recordTraceLog(
      {
        boardId: "board_1",
        cardId: "card_1",
        actorType: "AI",
        actorName: "Antigravity",
        category: "MCP_CALL",
        action: "get_board",
        status: "SUCCESS",
        score: 100,
      },
      { traceLog: { create: createMock } }
    );

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith({
      data: {
        boardId: "board_1",
        cardId: "card_1",
        actorType: "AI",
        actorName: "Antigravity",
        category: "MCP_CALL",
        action: "get_board",
        status: "SUCCESS",
        score: 100,
        retryCount: null,
      },
    });
  });

  it("menjaga konstanta 5 kolom tetap, prefix PAT, dan nama cookie sesi", () => {
    expect(FIXED_COLUMN_TITLES).toEqual([
      "Backlog",
      "To Do",
      "In Progress",
      "Review",
      "Done",
    ]);
    expect(PAT_PREFIX).toBe("hb_pat_");
    expect(SESSION_COOKIE_NAME).toBe("hb_session");
  });

  it("memetakan SyntaxError dan Prisma error codes (P2002, P2003, P2025, ValidationError) secara terstruktur", async () => {
    const syntaxRes = handleRouteError(new SyntaxError("Unexpected token <"));
    expect(syntaxRes.status).toBe(400);
    await expect(syntaxRes.json()).resolves.toMatchObject({
      code: "BAD_REQUEST",
    });

    const p2002Res = handleRouteError(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "6.6.0",
      })
    );
    expect(p2002Res.status).toBe(409);
    await expect(p2002Res.json()).resolves.toMatchObject({
      code: "CONFLICT",
    });

    const p2003Res = handleRouteError(
      new Prisma.PrismaClientKnownRequestError("FK constraint", {
        code: "P2003",
        clientVersion: "6.6.0",
      })
    );
    expect(p2003Res.status).toBe(400);
    await expect(p2003Res.json()).resolves.toMatchObject({
      code: "BAD_REQUEST",
    });

    const p2025Res = handleRouteError(
      new Prisma.PrismaClientKnownRequestError("Record not found", {
        code: "P2025",
        clientVersion: "6.6.0",
      })
    );
    expect(p2025Res.status).toBe(404);
    await expect(p2025Res.json()).resolves.toMatchObject({
      code: "NOT_FOUND",
    });

    const prismaValRes = handleRouteError(
      new Prisma.PrismaClientValidationError("Invalid field", {
        clientVersion: "6.6.0",
      })
    );
    expect(prismaValRes.status).toBe(400);
    await expect(prismaValRes.json()).resolves.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });
});
