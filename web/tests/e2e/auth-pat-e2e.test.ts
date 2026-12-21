import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPat } from "@/lib/auth/pat";
import { resetRateLimitStore } from "@/lib/rate-limit";
import { SESSION_COOKIE_NAME } from "@/types/domain";

interface FakeUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  avatarUrl: string | null;
  createdAt: Date;
}

interface FakePat {
  id: string;
  name: string;
  tokenHash: string;
  tokenHint: string;
  userId: string;
  lastUsedAt: Date | null;
  createdAt: Date;
}

interface FakeBoard {
  id: string;
  ownerId: string;
  members: Array<{ userId: string; role: "OWNER" | "COLLABORATOR" }>;
}

interface FakeTraceLog {
  id: string;
  boardId: string;
  actorType: string;
  actorName: string;
  category: string;
  action: string;
  status: string;
  metadata?: unknown;
}

const { db, mockPrisma } = vi.hoisted(() => {
  const store = {
    users: new Map<string, FakeUser>(),
    pats: new Map<string, FakePat>(),
    boards: new Map<string, FakeBoard>(),
    traceLogs: [] as FakeTraceLog[],
    seq: 1,
    reset() {
      this.users.clear();
      this.pats.clear();
      this.boards.clear();
      this.traceLogs = [];
      this.seq = 1;
    },
    nextId(prefix: string) {
      return `${prefix}_${this.seq++}`;
    },
  };

  function pickUser(
    user: FakeUser,
    select?: Record<string, boolean>
  ): Record<string, unknown> {
    if (!select) return { ...user };
    const out: Record<string, unknown> = {};
    const record: Record<string, unknown> = { ...user };
    for (const [k, v] of Object.entries(select)) {
      if (v) out[k] = record[k];
    }
    return out;
  }

  function pickPat(
    pat: FakePat,
    select?: Record<string, boolean>
  ): Record<string, unknown> {
    if (!select) return { ...pat };
    const out: Record<string, unknown> = {};
    const record: Record<string, unknown> = { ...pat };
    for (const [k, v] of Object.entries(select)) {
      if (v) out[k] = record[k];
    }
    return out;
  }

  const prismaFake = {
    user: {
      findUnique: vi.fn(
        async (args: {
          where: { id?: string; email?: string };
          select?: Record<string, boolean>;
        }) => {
          let found: FakeUser | undefined;
          if (args.where.id) {
            found = store.users.get(args.where.id);
          } else if (args.where.email) {
            found = Array.from(store.users.values()).find(
              (u) => u.email === args.where.email
            );
          }
          if (!found) return null;
          return pickUser(found, args.select);
        }
      ),
      create: vi.fn(
        async (args: {
          data: { name: string; email: string; passwordHash: string };
          select?: Record<string, boolean>;
        }) => {
          const user: FakeUser = {
            id: store.nextId("usr"),
            name: args.data.name,
            email: args.data.email,
            passwordHash: args.data.passwordHash,
            avatarUrl: null,
            createdAt: new Date(),
          };
          store.users.set(user.id, user);
          return pickUser(user, args.select);
        }
      ),
    },
    personalAccessToken: {
      findMany: vi.fn(
        async (args: {
          where: { userId: string };
          select?: Record<string, boolean>;
        }) => {
          const list = Array.from(store.pats.values())
            .filter((p) => p.userId === args.where.userId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          return list.map((p) => pickPat(p, args.select));
        }
      ),
      findUnique: vi.fn(
        async (args: {
          where: { id?: string; tokenHash?: string };
          select?: Record<string, boolean>;
          include?: { user?: { select?: Record<string, boolean> } };
        }) => {
          let found: FakePat | undefined;
          if (args.where.id) {
            found = store.pats.get(args.where.id);
          } else if (args.where.tokenHash) {
            found = Array.from(store.pats.values()).find(
              (p) => p.tokenHash === args.where.tokenHash
            );
          }
          if (!found) return null;
          if (args.include?.user) {
            const owner = store.users.get(found.userId);
            if (!owner) return null;
            return {
              ...found,
              user: pickUser(owner, args.include.user.select),
            };
          }
          return pickPat(found, args.select);
        }
      ),
      create: vi.fn(
        async (args: {
          data: {
            name: string;
            tokenHash: string;
            tokenHint: string;
            userId: string;
          };
          select?: Record<string, boolean>;
        }) => {
          const pat: FakePat = {
            id: store.nextId("pat"),
            name: args.data.name,
            tokenHash: args.data.tokenHash,
            tokenHint: args.data.tokenHint,
            userId: args.data.userId,
            lastUsedAt: null,
            createdAt: new Date(),
          };
          store.pats.set(pat.id, pat);
          return pickPat(pat, args.select);
        }
      ),
      update: vi.fn(
        async (args: {
          where: { id: string };
          data: { lastUsedAt?: Date };
        }) => {
          const found = store.pats.get(args.where.id);
          if (!found) throw new Error("PAT not found");
          if (args.data.lastUsedAt) {
            found.lastUsedAt = args.data.lastUsedAt;
          }
          return { ...found };
        }
      ),
      delete: vi.fn(async (args: { where: { id: string } }) => {
        const found = store.pats.get(args.where.id);
        if (!found) throw new Error("PAT not found");
        store.pats.delete(args.where.id);
        return { ...found };
      }),
    },
    board: {
      findUnique: vi.fn(
        async (args: {
          where: { id: string };
          select?: {
            members?: { where?: { userId?: string } };
          };
        }) => {
          const board = store.boards.get(args.where.id);
          if (!board) return null;
          const memberUserId = args.select?.members?.where?.userId;
          const members = memberUserId
            ? board.members.filter((m) => m.userId === memberUserId)
            : board.members;
          return {
            id: board.id,
            ownerId: board.ownerId,
            members: members.map((m) => ({ role: m.role })),
          };
        }
      ),
    },
    traceLog: {
      create: vi.fn(
        async (args: {
          data: {
            boardId: string;
            actorType: string;
            actorName: string;
            category: string;
            action: string;
            status: string;
            metadata?: unknown;
          };
        }) => {
          const log: FakeTraceLog = {
            id: store.nextId("log"),
            ...args.data,
          };
          store.traceLogs.push(log);
          return log;
        }
      ),
    },
  };

  return { db: store, mockPrisma: prismaFake };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as loginPOST } from "@/app/api/auth/login/route";
import { POST as logoutPOST } from "@/app/api/auth/logout/route";
import { GET as meGET } from "@/app/api/auth/me/route";
import { POST as registerPOST } from "@/app/api/auth/register/route";
import { DELETE as tokenDELETE } from "@/app/api/tokens/[id]/route";
import { GET as tokensGET, POST as tokensPOST } from "@/app/api/tokens/route";
import { requireAuth, requireBoardAccess } from "@/lib/auth/rbac";

const BASE_URL = "http://localhost:3000";

function makeJsonRequest(
  path: string,
  method: string,
  body?: unknown,
  options: { sessionCookie?: string; bearerPat?: string } = {}
): NextRequest {
  const headers = new Headers();
  if (body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (options.sessionCookie) {
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${options.sessionCookie}`);
  }
  if (options.bearerPat) {
    headers.set("authorization", `Bearer ${options.bearerPat}`);
  }
  return new NextRequest(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]*)`));
  return match?.[1] ?? "";
}

async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<{
  status: number;
  body: Record<string, unknown>;
  cookie: string;
  setCookieHeader: string;
}> {
  const res = await registerPOST(
    makeJsonRequest("/api/auth/register", "POST", { name, email, password })
  );
  const body = (await res.json()) as Record<string, unknown>;
  return {
    status: res.status,
    body,
    cookie: extractSessionCookie(res),
    setCookieHeader: res.headers.get("set-cookie") ?? "",
  };
}

describe("E2E Fitur 1 — Autentikasi Web & Manajemen PAT (feature-auth-pat)", () => {
  beforeEach(() => {
    db.reset();
    resetRateLimitStore();
    vi.clearAllMocks();
  });

  // =========================================================================
  // GRUP A: REGISTRASI
  // =========================================================================
  describe("Grup A — Registrasi Pengguna (POST /api/auth/register)", () => {
    it("TC-AUTH-01: registrasi berhasil, normalisasi email/nama, hash bcryptjs, set cookie hb_session & tanpa passwordHash", async () => {
      const res = await registerUser(
        "  Kresna Yuda  ",
        "  KRESNA.E2E@IkhlasCipta.ID ",
        "KuatRahasia123!"
      );

      expect(res.status).toBe(201);
      const data = res.body.data as { user: Record<string, unknown> };
      expect(data.user.name).toBe("Kresna Yuda");
      expect(data.user.email).toBe("kresna.e2e@ikhlascipta.id");
      expect(data.user).not.toHaveProperty("passwordHash");

      // Cookie security attributes
      expect(res.cookie.length).toBeGreaterThan(20);
      expect(res.setCookieHeader.toLowerCase()).toContain("httponly");
      expect(res.setCookieHeader.toLowerCase()).toContain("samesite=lax");
      expect(res.setCookieHeader.toLowerCase()).toContain("path=/");
      expect(res.setCookieHeader).toContain("Max-Age=604800");

      // Stored password must be bcryptjs hash (cost >= 10), not plaintext
      const storedUser = Array.from(db.users.values())[0];
      expect(storedUser).toBeDefined();
      expect(storedUser?.passwordHash).not.toBe("KuatRahasia123!");
      expect(storedUser?.passwordHash).toMatch(/^\$2[ab]\$10\$/);
    });

    it("TC-AUTH-02: menolak registrasi email duplikat (case-insensitive) dengan 409 CONFLICT", async () => {
      await registerUser(
        "Kresna Yuda",
        "kresna.e2e@ikhlascipta.id",
        "KuatRahasia123!"
      );

      const dup = await registerUser(
        "Kresna Duplikat",
        "KRESNA.E2E@ikhlascipta.id",
        "PasswordBaru123!"
      );

      expect(dup.status).toBe(409);
      expect(dup.body.code).toBe("CONFLICT");
      expect(dup.cookie).toBe("");
      expect(db.users.size).toBe(1);
    });

    it("TC-AUTH-03: menolak payload registrasi tidak valid via Zod dengan 400 VALIDATION_ERROR", async () => {
      const badShort = await registerUser("A", "bukan-email", "1234567");
      expect(badShort.status).toBe(400);
      expect(badShort.body.code).toBe("VALIDATION_ERROR");
      const details = badShort.body.details as Array<{ path?: string }>;
      expect(details.map((d) => d.path)).toEqual(
        expect.arrayContaining(["name", "email", "password"])
      );

      const badLong = await registerUser(
        "X".repeat(81),
        "valid@ikhlascipta.id",
        "P".repeat(129)
      );
      expect(badLong.status).toBe(400);
      expect(badLong.body.code).toBe("VALIDATION_ERROR");
    });
  });

  // =========================================================================
  // GRUP B: LOGIN, SESSION & LOGOUT
  // =========================================================================
  describe("Grup B — Login, Session & Logout (/api/auth/*)", () => {
    it("TC-AUTH-04: login sukses menyetel hb_session dan terverifikasi di GET /api/auth/me", async () => {
      await registerUser(
        "Kresna Yuda",
        "kresna.e2e@ikhlascipta.id",
        "KuatRahasia123!"
      );

      const loginRes = await loginPOST(
        makeJsonRequest("/api/auth/login", "POST", {
          email: "KRESNA.E2E@ikhlascipta.id",
          password: "KuatRahasia123!",
        })
      );
      expect(loginRes.status).toBe(200);
      const loginJson = (await loginRes.json()) as {
        data: { user: Record<string, unknown> };
      };
      expect(loginJson.data.user).not.toHaveProperty("passwordHash");

      const sessionCookie = extractSessionCookie(loginRes);
      expect(sessionCookie.length).toBeGreaterThan(20);

      const meRes = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, { sessionCookie })
      );
      expect(meRes.status).toBe(200);
      const meJson = (await meRes.json()) as {
        data: { authMethod: string; user: { email: string } };
      };
      expect(meJson.data.authMethod).toBe("SESSION");
      expect(meJson.data.user.email).toBe("kresna.e2e@ikhlascipta.id");
    });

    it("TC-AUTH-05: anti-user-enumeration — password salah & email tak terdaftar mengembalikan 401 identik", async () => {
      await registerUser(
        "Kresna Yuda",
        "kresna.e2e@ikhlascipta.id",
        "KuatRahasia123!"
      );

      const wrongPass = await loginPOST(
        makeJsonRequest("/api/auth/login", "POST", {
          email: "kresna.e2e@ikhlascipta.id",
          password: "SalahPassword123",
        })
      );
      const unknownEmail = await loginPOST(
        makeJsonRequest("/api/auth/login", "POST", {
          email: "tidakada@ikhlascipta.id",
          password: "SembarangPassword",
        })
      );

      expect(wrongPass.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(extractSessionCookie(wrongPass)).toBe("");
      expect(extractSessionCookie(unknownEmail)).toBe("");

      const body1 = (await wrongPass.json()) as { error: string; code: string };
      const body2 = (await unknownEmail.json()) as {
        error: string;
        code: string;
      };
      expect(body1).toEqual(body2);
      expect(body1.error).toBe("Email atau password salah.");
    });

    it("TC-AUTH-06: menolak akses /api/auth/me tanpa auth atau dengan JWT cookie yang dimodifikasi", async () => {
      const noAuth = await meGET(makeJsonRequest("/api/auth/me", "GET"));
      expect(noAuth.status).toBe(401);

      const tampered = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          sessionCookie: "eyJhbGciOiJIUzI1NiJ9.tampered.signature",
        })
      );
      expect(tampered.status).toBe(401);
    });

    it("TC-AUTH-07: logout mengosongkan cookie hb_session (Max-Age=0)", async () => {
      const logoutRes = await logoutPOST();
      expect(logoutRes.status).toBe(200);
      const body = (await logoutRes.json()) as {
        data: { loggedOut: boolean };
      };
      expect(body.data.loggedOut).toBe(true);

      const setCookie = logoutRes.headers.get("set-cookie") ?? "";
      expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=;`);
      expect(setCookie).toContain("Max-Age=0");
    });
  });

  // =========================================================================
  // GRUP C: MANAJEMEN PAT (/api/tokens)
  // =========================================================================
  describe("Grup C — Manajemen PAT Zero Trust (/api/tokens)", () => {
    it("TC-PAT-01..04: buat PAT (plaintext 1x + SHA-256 DB), validasi Zod, list tanpa secret, & update lastUsedAt", async () => {
      const userA = await registerUser(
        "Kresna Yuda",
        "kresna.e2e@ikhlascipta.id",
        "KuatRahasia123!"
      );

      // TC-PAT-02: validasi nama token < 2 karakter
      const badPat = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "A" },
          { sessionCookie: userA.cookie }
        )
      );
      expect(badPat.status).toBe(400);

      // TC-PAT-01: buat PAT valid
      const createRes = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Antigravity MCP" },
          { sessionCookie: userA.cookie }
        )
      );
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as {
        data: {
          rawToken: string;
          token: {
            id: string;
            name: string;
            tokenHint: string;
            lastUsedAt: string | null;
          };
        };
      };

      expect(created.data.rawToken).toMatch(/^hb_pat_[a-f0-9]{64}$/);
      expect(created.data.token).not.toHaveProperty("tokenHash");
      expect(created.data.token.tokenHint).toContain("...");
      expect(created.data.token.lastUsedAt).toBeNull();

      // Verifikasi penyimpanan SHA-256 di DB (plaintext tidak disimpan)
      const storedPat = db.pats.get(created.data.token.id);
      expect(storedPat?.tokenHash).toBe(hashPat(created.data.rawToken));
      expect(storedPat?.tokenHash).not.toBe(created.data.rawToken);

      // TC-PAT-04: pakai PAT di /api/auth/me -> 200 & lastUsedAt terisi
      const patMe = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          bearerPat: created.data.rawToken,
        })
      );
      expect(patMe.status).toBe(200);
      const patMeJson = (await patMe.json()) as {
        data: { authMethod: string; user: { email: string } };
      };
      expect(patMeJson.data.authMethod).toBe("PAT");
      expect(patMeJson.data.user.email).toBe("kresna.e2e@ikhlascipta.id");

      // TC-PAT-03: list PAT tidak pernah menampilkan rawToken/tokenHash & lastUsedAt sudah terisi
      const listRes = await tokensGET(
        makeJsonRequest("/api/tokens", "GET", undefined, {
          sessionCookie: userA.cookie,
        })
      );
      expect(listRes.status).toBe(200);
      const listJson = (await listRes.json()) as {
        data: { tokens: Array<Record<string, unknown>> };
      };
      expect(listJson.data.tokens).toHaveLength(1);
      expect(listJson.data.tokens[0]).not.toHaveProperty("rawToken");
      expect(listJson.data.tokens[0]).not.toHaveProperty("tokenHash");
      expect(listJson.data.tokens[0]?.lastUsedAt).not.toBeNull();
    });

    it("TC-PAT-05..09: Separation of Auth (403), proteksi IDOR (403), 404, pencabutan instan (401), & header invalid (401)", async () => {
      const userA = await registerUser(
        "Kresna Yuda",
        "kresna.e2e@ikhlascipta.id",
        "KuatRahasia123!"
      );
      const userB = await registerUser(
        "Andi Outsider",
        "andi.e2e@ikhlascipta.id",
        "PasswordLain123!"
      );

      const createRes = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Cursor IDE" },
          { sessionCookie: userA.cookie }
        )
      );
      const created = (await createRes.json()) as {
        data: { rawToken: string; token: { id: string } };
      };
      const patId = created.data.token.id;
      const rawToken = created.data.rawToken;

      // TC-PAT-05: PAT ditolak mengakses GET/POST/DELETE /api/tokens (403)
      const patGetTokens = await tokensGET(
        makeJsonRequest("/api/tokens", "GET", undefined, {
          bearerPat: rawToken,
        })
      );
      const patPostTokens = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Escalated" },
          { bearerPat: rawToken }
        )
      );
      const patDeleteTokens = await tokenDELETE(
        makeJsonRequest(`/api/tokens/${patId}`, "DELETE", undefined, {
          bearerPat: rawToken,
        }),
        { params: Promise.resolve({ id: patId }) }
      );
      expect(patGetTokens.status).toBe(403);
      expect(patPostTokens.status).toBe(403);
      expect(patDeleteTokens.status).toBe(403);

      // TC-PAT-06: IDOR — User B tidak bisa menghapus PAT milik User A
      const idorDelete = await tokenDELETE(
        makeJsonRequest(`/api/tokens/${patId}`, "DELETE", undefined, {
          sessionCookie: userB.cookie,
        }),
        { params: Promise.resolve({ id: patId }) }
      );
      expect(idorDelete.status).toBe(403);
      expect(db.pats.has(patId)).toBe(true);

      // TC-PAT-07: Hapus PAT tidak ditemukan -> 404
      const notFoundDelete = await tokenDELETE(
        makeJsonRequest("/api/tokens/pat_tidak_ada", "DELETE", undefined, {
          sessionCookie: userA.cookie,
        }),
        { params: Promise.resolve({ id: "pat_tidak_ada" }) }
      );
      expect(notFoundDelete.status).toBe(404);

      // TC-PAT-08: Owner revoke PAT -> 200, request berikutnya langsung 401
      const ownerDelete = await tokenDELETE(
        makeJsonRequest(`/api/tokens/${patId}`, "DELETE", undefined, {
          sessionCookie: userA.cookie,
        }),
        { params: Promise.resolve({ id: patId }) }
      );
      expect(ownerDelete.status).toBe(200);

      const afterRevoke = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          bearerPat: rawToken,
        })
      );
      expect(afterRevoke.status).toBe(401);

      // TC-PAT-09: Format Authorization header tidak valid -> 401
      const invalidPrefix = await meGET(
        new NextRequest(`${BASE_URL}/api/auth/me`, {
          headers: { authorization: "Bearer invalid_prefix_12345" },
        })
      );
      const basicAuth = await meGET(
        new NextRequest(`${BASE_URL}/api/auth/me`, {
          headers: { authorization: "Basic dXNlcjpwYXNz" },
        })
      );
      expect(invalidPrefix.status).toBe(401);
      expect(basicAuth.status).toBe(401);
    });
  });

  // =========================================================================
  // GRUP D: ZERO TRUST BOARD RBAC MATRIX (401 / 403 / 200)
  // =========================================================================
  describe("Grup D — Zero Trust RBAC Matrix dengan PAT (401 / 403 / 200)", () => {
    it("TC-SEC-01: PAT invalid -> 401, PAT non-member -> 403 + TraceLog DENIED, PAT member -> 200", async () => {
      const userA = await registerUser(
        "Kresna Owner",
        "owner@ikhlascipta.id",
        "KuatRahasia123!"
      );
      const userB = await registerUser(
        "Andi Outsider",
        "outsider@ikhlascipta.id",
        "PasswordLain123!"
      );

      const ownerId = (userA.body.data as { user: { id: string } }).user.id;
      db.boards.set("board_zt", {
        id: "board_zt",
        ownerId,
        members: [{ userId: ownerId, role: "OWNER" }],
      });

      const patARes = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Owner MCP" },
          { sessionCookie: userA.cookie }
        )
      );
      const patBRes = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Outsider MCP" },
          { sessionCookie: userB.cookie }
        )
      );
      const patA = ((await patARes.json()) as { data: { rawToken: string } })
        .data.rawToken;
      const patB = ((await patBRes.json()) as { data: { rawToken: string } })
        .data.rawToken;

      // 1) Invalid PAT -> 401
      await expect(
        requireAuth(
          makeJsonRequest("/api/mcp", "POST", undefined, {
            bearerPat: "hb_pat_" + "f".repeat(64),
          })
        )
      ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });

      // 2) Valid PAT milik non-member -> 403 + TraceLog MCP_CALL DENIED
      const outsiderActor = await requireAuth(
        makeJsonRequest("/api/mcp", "POST", undefined, { bearerPat: patB })
      );
      await expect(
        requireBoardAccess("board_zt", outsiderActor, {
          logDeniedAsMcp: true,
          action: "get_board",
        })
      ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

      expect(db.traceLogs).toHaveLength(1);
      expect(db.traceLogs[0]).toMatchObject({
        boardId: "board_zt",
        actorType: "AI",
        actorName: "Outsider MCP",
        category: "MCP_CALL",
        action: "get_board",
        status: "DENIED",
      });

      // 3) Valid PAT milik OWNER -> 200 (akses diizinkan)
      const ownerActor = await requireAuth(
        makeJsonRequest("/api/mcp", "POST", undefined, { bearerPat: patA })
      );
      const access = await requireBoardAccess("board_zt", ownerActor);
      expect(access).toEqual({ boardId: "board_zt", role: "OWNER" });
    });
  });

  // =========================================================================
  // GRUP E: FULL END-TO-END LIFECYCLE (10 TAHAP)
  // =========================================================================
  describe("Grup E — Full End-to-End Lifecycle (TC-E2E-01)", () => {
    it("TC-E2E-01: menjalankan siklus penuh 10 tahap dari Register -> PAT -> Isolasi -> Revoke -> Logout -> Re-Login", async () => {
      // 1. Register User A
      const regA = await registerUser(
        "Kresna Yuda",
        "kresna.full@ikhlascipta.id",
        "KuatRahasia123!"
      );
      expect(regA.status).toBe(201);
      expect(regA.cookie).not.toBe("");

      // 2. Cek sesi Web di /api/auth/me
      const meSession = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          sessionCookie: regA.cookie,
        })
      );
      expect(meSession.status).toBe(200);
      expect(
        ((await meSession.json()) as { data: { authMethod: string } }).data
          .authMethod
      ).toBe("SESSION");

      // 3. Buat PAT baru
      const patRes = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Harness CLI v2" },
          { sessionCookie: regA.cookie }
        )
      );
      expect(patRes.status).toBe(201);
      const { rawToken, token: patMeta } = (
        (await patRes.json()) as {
          data: { rawToken: string; token: { id: string } };
        }
      ).data;
      expect(db.pats.get(patMeta.id)?.tokenHash).toBe(hashPat(rawToken));

      // 4. Pakai PAT untuk akses /api/auth/me
      const mePat = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          bearerPat: rawToken,
        })
      );
      expect(mePat.status).toBe(200);
      expect(db.pats.get(patMeta.id)?.lastUsedAt).not.toBeNull();

      // 5. Cek list PAT tidak bocorkan rahasia & tampilkan lastUsedAt
      const listRes = await tokensGET(
        makeJsonRequest("/api/tokens", "GET", undefined, {
          sessionCookie: regA.cookie,
        })
      );
      const listData = (
        (await listRes.json()) as {
          data: { tokens: Array<Record<string, unknown>> };
        }
      ).data.tokens;
      expect(listData).toHaveLength(1);
      expect(listData[0]).not.toHaveProperty("rawToken");
      expect(listData[0]).not.toHaveProperty("tokenHash");
      expect(listData[0]?.lastUsedAt).not.toBeNull();

      // 6. Separation of Auth: PAT ditolak buat token baru
      const patCreateAttempt = await tokensPOST(
        makeJsonRequest(
          "/api/tokens",
          "POST",
          { name: "Illegal PAT" },
          { bearerPat: rawToken }
        )
      );
      expect(patCreateAttempt.status).toBe(403);

      // 7. Register User B & uji IDOR
      const regB = await registerUser(
        "Andi Outsider",
        "andi.full@ikhlascipta.id",
        "PasswordLain123!"
      );
      const idorAttempt = await tokenDELETE(
        makeJsonRequest(`/api/tokens/${patMeta.id}`, "DELETE", undefined, {
          sessionCookie: regB.cookie,
        }),
        { params: Promise.resolve({ id: patMeta.id }) }
      );
      expect(idorAttempt.status).toBe(403);

      // 8. Owner revoke PAT
      const revokeRes = await tokenDELETE(
        makeJsonRequest(`/api/tokens/${patMeta.id}`, "DELETE", undefined, {
          sessionCookie: regA.cookie,
        }),
        { params: Promise.resolve({ id: patMeta.id }) }
      );
      expect(revokeRes.status).toBe(200);

      // 9. PAT langsung ditolak 401
      const rejectedPat = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          bearerPat: rawToken,
        })
      );
      expect(rejectedPat.status).toBe(401);

      // 10. Logout & Re-Login
      const logoutRes = await logoutPOST();
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");

      const reLogin = await loginPOST(
        makeJsonRequest("/api/auth/login", "POST", {
          email: "kresna.full@ikhlascipta.id",
          password: "KuatRahasia123!",
        })
      );
      expect(reLogin.status).toBe(200);
      const newCookie = extractSessionCookie(reLogin);
      const meAfterReLogin = await meGET(
        makeJsonRequest("/api/auth/me", "GET", undefined, {
          sessionCookie: newCookie,
        })
      );
      expect(meAfterReLogin.status).toBe(200);
    });
  });
});
