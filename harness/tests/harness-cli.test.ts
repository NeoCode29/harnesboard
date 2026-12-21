import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HarnessApiClient } from "../src/api-client.js";
import { runGate } from "../src/commands/gate.js";
import { runInit } from "../src/commands/init.js";
import { runStatus } from "../src/commands/status.js";
import { runSyncPull, runSyncPush } from "../src/commands/sync.js";
import { loadManifest } from "../src/config.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hb-harness-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function makeJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Agentic Harness v2 CLI (init, sync, status, gate)", () => {
  it("harness init menghasilkan AGENTS.md (< 100 baris), 4 Local AI Skills, docs/context/, dan docs/ui/", () => {
    const cwd = createTempDir();
    const res = runInit({
      cwd,
      baseUrl: "http://localhost:3000",
      boardId: "board_1",
      pat: "hb_pat_testtoken",
    });

    const agentsContent = fs.readFileSync(res.agentsPath, "utf-8");
    expect(agentsContent.split(/\r?\n/).length).toBeLessThan(100);
    expect(agentsContent).toContain("<!-- HARNESBOARD:MANAGED:START -->");
    expect(agentsContent).toContain("<!-- HARNESBOARD:MANAGED:END -->");
    expect(res.skillsInstalled).toEqual([
      "kanban-workflow",
      "ui-ux-designer",
      "engineering-discipline",
      "security-audit",
    ]);
    for (const slug of res.skillsInstalled) {
      expect(
        fs.existsSync(path.join(cwd, ".agents", "skills", slug, "SKILL.md"))
      ).toBe(true);
    }
    expect(fs.existsSync(res.contextDir)).toBe(true);
    expect(fs.existsSync(res.uiDir)).toBe(true);
    expect(fs.readFileSync(path.join(cwd, ".gitignore"), "utf-8")).toContain(
      "harnesboard.config.json"
    );

    const manifest = loadManifest(cwd);
    expect(manifest?.harnessVersion).toBeTruthy();
    expect(Object.keys(manifest?.harnessFiles ?? {})).toHaveLength(5);
    for (const hash of Object.values(manifest?.harnessFiles ?? {})) {
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it("harness sync --push lalu --pull menjaga keselarasan konten & manifest version", async () => {
    const cwd = createTempDir();
    runInit({ cwd, boardId: "board_1", pat: "hb_pat_test" });
    fs.writeFileSync(
      path.join(cwd, "docs", "context", "PRD.md"),
      "# PRD HarnesBoard v2\nKonten awal",
      "utf-8"
    );

    const store = new Map<
      string,
      { fileName: string; title: string; scope: "CORE" | "FEATURE"; content: string; version: number }
    >();

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (init?.method === "PUT" && url.includes("/context/")) {
        const fileName = decodeURIComponent(url.split("/context/")[1] ?? "");
        const body = JSON.parse(String(init.body)) as {
          title: string;
          scope: "CORE" | "FEATURE";
          content: string;
        };
        const prev = store.get(fileName);
        const nextVer = (prev?.version ?? 0) + 1;
        const doc = { fileName, ...body, version: nextVer };
        store.set(fileName, doc);
        return makeJsonResponse({ document: doc });
      }
      if (url.endsWith("/context")) {
        return makeJsonResponse({ documents: Array.from(store.values()) });
      }
      if (url.includes("/context/")) {
        const fileWithQuery = url.split("/context/")[1] ?? "";
        const fileName = decodeURIComponent(fileWithQuery.split("?")[0] ?? "");
        const doc = store.get(fileName);
        return makeJsonResponse({ doc, syncStatus: "UP_TO_DATE" });
      }
      return makeJsonResponse({}, 404);
    };

    const pushRes = await runSyncPush(cwd, mockFetch);
    expect(pushRes.pushed).toEqual([{ fileName: "PRD.md", version: 1 }]);
    expect(loadManifest(cwd)?.versions["PRD.md"]).toBe(1);
    expect(loadManifest(cwd)?.harnessVersion).toBeTruthy();
    expect(Object.keys(loadManifest(cwd)?.harnessFiles ?? {})).toHaveLength(5);

    // Simulasikan update di server menjadi v2 lalu tarik
    const existing = store.get("PRD.md")!;
    store.set("PRD.md", { ...existing, content: "# PRD v2", version: 2 });

    const pullRes = await runSyncPull(cwd, mockFetch);
    expect(pullRes.pulled).toEqual(["PRD.md"]);
    expect(loadManifest(cwd)?.versions["PRD.md"]).toBe(2);
    expect(loadManifest(cwd)?.harnessVersion).toBeTruthy();
    expect(Object.keys(loadManifest(cwd)?.harnessFiles ?? {})).toHaveLength(5);
    expect(
      fs.readFileSync(path.join(cwd, "docs", "context", "PRD.md"), "utf-8")
    ).toBe("# PRD v2");
  });

  it("harness status mendeteksi dokumen OUTDATED saat versi server lebih baru dari manifest lokal", async () => {
    const cwd = createTempDir();
    runInit({ cwd, boardId: "board_1", pat: "hb_pat_test" });
    fs.writeFileSync(
      path.join(cwd, ".harnesboard-manifest.json"),
      JSON.stringify({
        boardId: "board_1",
        syncedAt: new Date().toISOString(),
        versions: { "PRD.md": 1 },
      }),
      "utf-8"
    );

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/context")) {
        return makeJsonResponse({
          documents: [{ fileName: "PRD.md", version: 3 }],
        });
      }
      return makeJsonResponse({
        board: {
          columns: [
            {
              title: "To Do",
              cards: [
                {
                  id: "c1",
                  title: "Task A",
                  reportStatus: "NONE",
                  uiAnnotations: [],
                },
              ],
            },
          ],
        },
      });
    };

    const report = await runStatus(cwd, mockFetch);
    expect(report.hasOutdatedDocs).toBe(true);
    expect(report.contextStatus[0]).toEqual({
      fileName: "PRD.md",
      localVersion: 1,
      serverVersion: 3,
      state: "OUTDATED",
    });
  });

  it("harness gate mengembalikan passed=false bila test lokal gagal atau ada pin UI OPEN", async () => {
    const cwd = createTempDir();
    runInit({ cwd, boardId: "board_1", pat: "hb_pat_test" });
    fs.writeFileSync(
      path.join(cwd, ".harnesboard-manifest.json"),
      JSON.stringify({
        boardId: "board_1",
        syncedAt: new Date().toISOString(),
        versions: { "PRD.md": 1 },
      }),
      "utf-8"
    );

    const mockFetchOpenPin: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/context")) {
        return makeJsonResponse({
          documents: [{ fileName: "PRD.md", version: 1 }],
        });
      }
      if (url.includes("/api/cards/")) {
        return makeJsonResponse({
          card: {
            id: "card_1",
            uiAnnotations: [{ id: "pin_1", status: "OPEN" }],
          },
        });
      }
      return makeJsonResponse({ board: { columns: [] } });
    };

    const failGate = await runGate({
      cwd,
      cardId: "card_1",
      commands: ["npm test"],
      fetchImpl: mockFetchOpenPin,
      runCmd: () => {
        throw new Error("test failed");
      },
    });
    expect(failGate.passed).toBe(false);
    expect(failGate.failures.length).toBe(2);

    const mockFetchClean: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/context")) {
        return makeJsonResponse({
          documents: [{ fileName: "PRD.md", version: 1 }],
        });
      }
      if (url.includes("/api/cards/")) {
        return makeJsonResponse({
          card: {
            id: "card_1",
            uiAnnotations: [{ id: "pin_1", status: "RESOLVED" }],
          },
        });
      }
      return makeJsonResponse({ board: { columns: [] } });
    };

    const passGate = await runGate({
      cwd,
      cardId: "card_1",
      commands: ["npm test"],
      fetchImpl: mockFetchClean,
      runCmd: () => {},
    });
    expect(passGate.passed).toBe(true);
    expect(passGate.failures).toEqual([]);
  });

  it("HarnessApiClient menangani respons non-JSON (502 HTML) tanpa SyntaxError", async () => {
    const htmlFetch: typeof fetch = async () =>
      new Response("<html><body><h1>502 Bad Gateway</h1></body></html>", {
        status: 502,
        statusText: "Bad Gateway",
        headers: { "content-type": "text/html; charset=utf-8" },
      });

    const client = new HarnessApiClient(
      { baseUrl: "https://board.example.com", boardId: "b1", pat: "hb_pat_123" },
      htmlFetch
    );

    await expect(client.request("/api/boards/b1")).rejects.toThrow(
      /API 502 \(Bad Gateway\): Respons bukan JSON/
    );
  });

  it("HarnessApiClient memberi peringatan saat memakai http:// untuk host non-localhost", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      new HarnessApiClient({
        baseUrl: "http://localhost:3000",
        boardId: "b1",
        pat: "hb_pat_123",
      });
      expect(warnSpy).not.toHaveBeenCalled();

      new HarnessApiClient({
        baseUrl: "https://prod.example.com",
        boardId: "b1",
        pat: "hb_pat_123",
      });
      expect(warnSpy).not.toHaveBeenCalled();

      new HarnessApiClient({
        baseUrl: "http://prod.example.com",
        boardId: "b1",
        pat: "hb_pat_123",
      });
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
