import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildTokenHint,
  extractBearerPat,
  generatePat,
  hashPat,
} from "@/lib/auth/pat";
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth/session";
import {
  createPatSchema,
  loginSchema,
  registerSchema,
} from "@/lib/validators/auth";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    personalAccessToken: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    board: {
      findUnique: vi.fn(),
    },
    traceLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { requireAuth, requireBoardAccess } from "@/lib/auth/rbac";

describe("Auth Core: Password, JWT Session, PAT SHA-256 & RBAC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("melakukan hashing password bcryptjs dan verifikasi benar/salah", async () => {
    const hash = await hashPassword("rahasia123");
    expect(hash).not.toBe("rahasia123");
    await expect(verifyPassword("rahasia123", hash)).resolves.toBe(true);
    await expect(verifyPassword("salah-pass", hash)).resolves.toBe(false);
  });

  it("membuat dan memverifikasi JWT session token hb_session", async () => {
    const token = await createSessionToken({
      sub: "user_1",
      email: "kresna@ikhlascipta.id",
      name: "Kresna Yuda",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded).toEqual({
      sub: "user_1",
      email: "kresna@ikhlascipta.id",
      name: "Kresna Yuda",
    });
    await expect(verifySessionToken("invalid.jwt.token")).resolves.toBeNull();
  });

  it("membangkitkan PAT hb_pat_<64-hex> dengan hash SHA-256 & tokenHint", () => {
    const pat = generatePat();
    expect(pat.rawToken).toMatch(/^hb_pat_[a-f0-9]{64}$/);
    expect(pat.tokenHash).toBe(hashPat(pat.rawToken));
    expect(pat.tokenHash).toHaveLength(64);
    expect(pat.tokenHint).toBe(buildTokenHint(pat.rawToken));
    expect(pat.tokenHint).toContain("...");
    expect(extractBearerPat(`Bearer ${pat.rawToken}`)).toBe(pat.rawToken);
    expect(extractBearerPat("Bearer invalid_prefix")).toBeNull();
  });

  it("memvalidasi payload register, login, dan create PAT via Zod", () => {
    expect(
      registerSchema.safeParse({
        name: "Kresna",
        email: "KRESNA@IkhlasCipta.id",
        password: "password123",
      }).success
    ).toBe(true);
    expect(
      registerSchema.safeParse({
        name: "K",
        email: "invalid",
        password: "123",
      }).success
    ).toBe(false);
    expect(
      loginSchema.safeParse({ email: "a@b.id", password: "x" }).success
    ).toBe(true);
    expect(createPatSchema.safeParse({ name: "Antigravity MCP" }).success).toBe(
      true
    );
  });

  it("menolak request tanpa auth atau PAT dicabut dengan 401 UNAUTHORIZED", async () => {
    const reqNoAuth = new NextRequest("http://localhost:3000/api/auth/me");
    await expect(requireAuth(reqNoAuth)).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    const pat = generatePat();
    mockPrisma.personalAccessToken.findUnique.mockResolvedValue(null);
    const reqRevoked = new NextRequest("http://localhost:3000/api/auth/me", {
      headers: { authorization: `Bearer ${pat.rawToken}` },
    });
    await expect(requireAuth(reqRevoked)).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("menolak PAT pada endpoint khusus sesi Web manusia dengan 403 FORBIDDEN", async () => {
    const pat = generatePat();
    const req = new NextRequest("http://localhost:3000/api/tokens", {
      headers: { authorization: `Bearer ${pat.rawToken}` },
    });
    await expect(
      requireAuth(req, { allowSession: true, allowPat: false })
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("menerapkan matriks RBAC board (403 non-member + TraceLog DENIED, 200 member/owner)", async () => {
    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [],
    });

    await expect(
      requireBoardAccess(
        "board_1",
        {
          user: {
            id: "outsider_1",
            email: "out@test.id",
            name: "Outsider",
            avatarUrl: null,
          },
          authMethod: "PAT",
          patName: "Outsider MCP",
        },
        { logDeniedAsMcp: true, action: "get_board" }
      )
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    expect(mockPrisma.traceLog.create).toHaveBeenCalledTimes(1);

    mockPrisma.board.findUnique.mockResolvedValue({
      id: "board_1",
      ownerId: "owner_1",
      members: [{ role: "COLLABORATOR" }],
    });

    const memberAccess = await requireBoardAccess("board_1", {
      user: {
        id: "collab_1",
        email: "collab@test.id",
        name: "Collab",
        avatarUrl: null,
      },
      authMethod: "PAT",
    });
    expect(memberAccess).toEqual({ boardId: "board_1", role: "COLLABORATOR" });

    await expect(
      requireBoardAccess(
        "board_1",
        {
          user: {
            id: "collab_1",
            email: "collab@test.id",
            name: "Collab",
            avatarUrl: null,
          },
          authMethod: "SESSION",
        },
        { requireOwner: true }
      )
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });
});
