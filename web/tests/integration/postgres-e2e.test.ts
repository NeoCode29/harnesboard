import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/rbac";
import { resetRateLimitStore } from "@/lib/rate-limit";
import { SESSION_COOKIE_NAME } from "@/types/domain";

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

let prisma: typeof import("@/lib/prisma").prisma;
let healthGet: typeof import("@/app/api/health/route").GET;
let registerPost: typeof import("@/app/api/auth/register/route").POST;
let loginPost: typeof import("@/app/api/auth/login/route").POST;
let meGet: typeof import("@/app/api/auth/me/route").GET;
let tokensPost: typeof import("@/app/api/tokens/route").POST;
let tokenDelete: typeof import("@/app/api/tokens/[id]/route").DELETE;
let createBoardWithFixedColumns: typeof import("@/lib/services/board-service").createBoardWithFixedColumns;
let getBoardDetail: typeof import("@/lib/services/board-service").getBoardDetail;
let createCard: typeof import("@/lib/services/review-gate").createCard;
let moveCard: typeof import("@/lib/services/review-gate").moveCard;
let submitContextReport: typeof import("@/lib/services/review-gate").submitContextReport;
let verifyContextReport: typeof import("@/lib/services/review-gate").verifyContextReport;
let upsertUiPage: typeof import("@/lib/services/ui-studio").upsertUiPage;
let createUiAnnotation: typeof import("@/lib/services/ui-studio").createUiAnnotation;
let updateUiAnnotationStatus: typeof import("@/lib/services/ui-studio").updateUiAnnotationStatus;
let getBoardTraceLogsAndMetrics: typeof import("@/lib/services/trace-metrics").getBoardTraceLogsAndMetrics;

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const ownerEmail = `inttest-${runId}-owner@ikhlascipta.test`;
const outsiderEmail = `inttest-${runId}-outsider@ikhlascipta.test`;
const password = "IntegrationPassword123!";
const createdUserIds: string[] = [];

function makeJsonReq(
  urlPath: string,
  method: string,
  body?: unknown,
  opts: { cookie?: string; pat?: string } = {}
): NextRequest {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookie) headers.cookie = `${SESSION_COOKIE_NAME}=${opts.cookie}`;
  if (opts.pat) headers.authorization = `Bearer ${opts.pat}`;
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  return match?.[1] ?? "";
}

describe("Real PostgreSQL 16 Integration E2E — HarnesBoard v2", () => {
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET: healthGet } = await import("@/app/api/health/route"));
    ({ POST: registerPost } = await import("@/app/api/auth/register/route"));
    ({ POST: loginPost } = await import("@/app/api/auth/login/route"));
    ({ GET: meGet } = await import("@/app/api/auth/me/route"));
    ({ POST: tokensPost } = await import("@/app/api/tokens/route"));
    ({ DELETE: tokenDelete } = await import("@/app/api/tokens/[id]/route"));
    ({ createBoardWithFixedColumns, getBoardDetail } = await import(
      "@/lib/services/board-service"
    ));
    ({ createCard, moveCard, submitContextReport, verifyContextReport } =
      await import("@/lib/services/review-gate"));
    ({ upsertUiPage, createUiAnnotation, updateUiAnnotationStatus } =
      await import("@/lib/services/ui-studio"));
    ({ getBoardTraceLogsAndMetrics } = await import(
      "@/lib/services/trace-metrics"
    ));

    await prisma.$queryRaw`SELECT 1`;
  });

  beforeEach(() => {
    resetRateLimitStore();
  });

  afterAll(async () => {
    if (prisma && createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it("menjalankan siklus lengkap Auth, PAT, Anti-IDOR, UI Pin -> To Do, Review Gate & Trace Metrics di PostgreSQL nyata", async () => {
    // 1. Health check DB nyata
    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as {
      data: { status: string; db: string };
    };
    expect(healthJson.data.status).toBe("ok");
    expect(healthJson.data.db).toBe("up");

    // 2. Register Owner + Duplicate Email (409 P2002) + Login
    const regOwnerRes = await registerPost(
      makeJsonReq("/api/auth/register", "POST", {
        name: "Owner Integration",
        email: ownerEmail,
        password,
      })
    );
    expect(regOwnerRes.status).toBe(201);
    const regOwnerJson = (await regOwnerRes.json()) as {
      data: { user: { id: string; email: string; name: string } };
    };
    const ownerUser = regOwnerJson.data.user;
    createdUserIds.push(ownerUser.id);

    const dupRes = await registerPost(
      makeJsonReq("/api/auth/register", "POST", {
        name: "Duplicate Owner",
        email: ownerEmail,
        password,
      })
    );
    expect(dupRes.status).toBe(409);

    const loginRes = await loginPost(
      makeJsonReq("/api/auth/login", "POST", { email: ownerEmail, password })
    );
    expect(loginRes.status).toBe(200);
    const ownerCookie = extractSessionCookie(loginRes);
    expect(ownerCookie.length).toBeGreaterThan(20);

    // 3. PAT Lifecycle: Create -> Auth /api/auth/me -> Revoke -> 401
    const patCreateRes = await tokensPost(
      makeJsonReq(
        "/api/tokens",
        "POST",
        { name: "CI Integration PAT" },
        { cookie: ownerCookie }
      )
    );
    expect(patCreateRes.status).toBe(201);
    const patJson = (await patCreateRes.json()) as {
      data: { token: { id: string }; rawToken: string };
    };
    const activePat = patJson.data.rawToken;

    const mePatRes = await meGet(
      makeJsonReq("/api/auth/me", "GET", undefined, { pat: activePat })
    );
    expect(mePatRes.status).toBe(200);

    // Buat PAT kedua untuk dipakai AI Agent setelah PAT pertama dicabut
    const pat2Res = await tokensPost(
      makeJsonReq(
        "/api/tokens",
        "POST",
        { name: "AI Agent PAT" },
        { cookie: ownerCookie }
      )
    );
    expect(pat2Res.status).toBe(201);
    const pat2Json = (await pat2Res.json()) as {
      data: { token: { id: string }; rawToken: string };
    };

    const revokeRes = await tokenDelete(
      makeJsonReq(`/api/tokens/${patJson.data.token.id}`, "DELETE", undefined, {
        cookie: ownerCookie,
      }),
      { params: Promise.resolve({ id: patJson.data.token.id }) }
    );
    expect(revokeRes.status).toBe(200);

    const meRevokedRes = await meGet(
      makeJsonReq("/api/auth/me", "GET", undefined, { pat: activePat })
    );
    expect(meRevokedRes.status).toBe(401);

    // 4. Register Outsider & Test 403 Non-Member + TraceLog DENIED
    const regOutsiderRes = await registerPost(
      makeJsonReq("/api/auth/register", "POST", {
        name: "Outsider User",
        email: outsiderEmail,
        password,
      })
    );
    expect(regOutsiderRes.status).toBe(201);
    const outsiderUser = (
      (await regOutsiderRes.json()) as {
        data: { user: { id: string; email: string; name: string } };
      }
    ).data.user;
    createdUserIds.push(outsiderUser.id);

    const ownerSessionActor: AuthenticatedActor = {
      user: {
        id: ownerUser.id,
        email: ownerUser.email,
        name: ownerUser.name,
        avatarUrl: null,
      },
      authMethod: "SESSION",
    };

    const aiActor: AuthenticatedActor = {
      user: ownerSessionActor.user,
      authMethod: "PAT",
      patId: pat2Json.data.token.id,
      patName: "AI Agent PAT",
    };

    const outsiderActor: AuthenticatedActor = {
      user: {
        id: outsiderUser.id,
        email: outsiderUser.email,
        name: outsiderUser.name,
        avatarUrl: null,
      },
      authMethod: "PAT",
      patId: "pat_outsider",
      patName: "Outsider PAT",
    };

    const boardA = await createBoardWithFixedColumns(ownerUser.id, {
      title: `Board A ${runId}`,
    });
    expect(boardA.columns).toHaveLength(5);

    await expect(
      getBoardDetail(boardA.id, outsiderActor, { logDeniedAsMcp: true })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // 5. Anti-IDOR Cross-Board Card Linking
    const boardB = await createBoardWithFixedColumns(ownerUser.id, {
      title: `Board B ${runId}`,
    });
    const cardInBoardB = await createCard(boardB.id, ownerSessionActor, {
      title: "Kartu Rahasia Board B",
      columnTitle: "To Do",
    });

    const pageA = await upsertUiPage(boardA.id, aiActor, {
      kind: "PAGE",
      title: "Login Preview",
      path: "/login",
      htmlContent: "<main><h1>Login</h1></main>",
      cssContent: "h1 { color: #09090b; }",
    });

    await expect(
      createUiAnnotation(boardA.id, pageA.id, ownerSessionActor, {
        posX: 25,
        posY: 40,
        comment: "Coba tautkan kartu dari Board B",
        cardId: cardInBoardB.id,
      })
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    // 6. Auto-Link UI Pin -> To Do
    const pin = await createUiAnnotation(boardA.id, pageA.id, ownerSessionActor, {
      posX: 40,
      posY: 50,
      comment: "Perjelas kontras tombol login",
    });
    expect(pin.cardId).toBeTruthy();
    expect(pin.card?.column.title).toBe("To Do");
    const linkedCardId = pin.cardId!;

    // 7. Review Gate Penuh terhadap PostgreSQL nyata
    await expect(
      moveCard(linkedCardId, aiActor, { targetColumn: "Review" })
    ).rejects.toMatchObject({ status: 422, code: "REVIEW_GATE_BLOCKED" });

    await submitContextReport(linkedCardId, aiActor, {
      items: [
        {
          id: "rule-ui-contrast",
          rule: "DESIGN_SYSTEM.md: Gunakan aksen CTA kontras WCAG AA",
          file: "web/src/components/auth/LoginForm.tsx",
          lines: "70-85",
        },
      ],
    });

    const movedToReview = await moveCard(linkedCardId, aiActor, {
      targetColumn: "Review",
    });
    expect(movedToReview.column.title).toBe("Review");

    await expect(
      moveCard(linkedCardId, aiActor, { targetColumn: "Done" })
    ).rejects.toMatchObject({ status: 422, code: "AI_CANNOT_MARK_DONE" });

    const verified = await verifyContextReport(linkedCardId, ownerSessionActor, {
      items: [{ id: "rule-ui-contrast", status: "VERIFIED" }],
      comment: "Terverifikasi sesuai standar kontras.",
    });
    expect(verified.reportStatus).toBe("VERIFIED");
    expect(verified.score).toBe(100);

    await expect(
      moveCard(linkedCardId, ownerSessionActor, { targetColumn: "Done" })
    ).rejects.toMatchObject({ status: 422, code: "OPEN_UI_PINS_REMAINING" });

    const resolvedPin = await updateUiAnnotationStatus(pin.id, aiActor, {
      status: "RESOLVED",
      resolutionNote: "Kontras tombol sudah diperbarui.",
    });
    expect(resolvedPin.status).toBe("RESOLVED");

    const movedToDone = await moveCard(linkedCardId, ownerSessionActor, {
      targetColumn: "Done",
    });
    expect(movedToDone.column.title).toBe("Done");

    // 8. Verifikasi 4 Metrik KPI Trace Log
    const traceSummary = await getBoardTraceLogsAndMetrics(
      boardA.id,
      ownerSessionActor
    );
    expect(traceSummary.metrics.contextAdherenceScore).toBe(100);
    expect(traceSummary.metrics.uiPins).toEqual({ open: 0, resolved: 1 });
    expect(traceSummary.metrics.mcpCalls.denied).toBeGreaterThanOrEqual(1);
  });
});
