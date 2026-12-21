import { execSync } from "node:child_process";
import { HarnessApiClient, type FetchFn } from "../api-client.js";
import { loadConfig } from "../config.js";
import { runStatus } from "./status.js";

export type CommandRunner = (cmd: string, cwd: string) => void;

export interface GateOptions {
  cwd: string;
  cardId: string;
  commands?: string[];
  fetchImpl?: FetchFn;
  runCmd?: CommandRunner;
}

export interface GateResult {
  passed: boolean;
  failures: string[];
}

function defaultRunCmd(cmd: string, cwd: string): void {
  execSync(cmd, { cwd, stdio: "inherit" });
}

export async function runGate(options: GateOptions): Promise<GateResult> {
  const {
    cwd,
    cardId,
    commands = ["npm run typecheck", "npm run lint", "npm test"],
    fetchImpl,
    runCmd = defaultRunCmd,
  } = options;

  const failures: string[] = [];

  // 1. Pemeriksaan lokal berurutan: typecheck -> lint -> test
  for (const cmd of commands) {
    try {
      runCmd(cmd, cwd);
    } catch {
      failures.push(`Pre-flight lokal gagal: "${cmd}"`);
    }
  }

  // 2. Cek versi konteks lokal vs server (tidak boleh OUTDATED)
  const cfg = loadConfig(cwd);
  const api = new HarnessApiClient(cfg, fetchImpl);
  const status = await runStatus(cwd, fetchImpl);
  const outdatedFiles = status.contextStatus
    .filter((c) => c.state === "OUTDATED")
    .map((c) => `${c.fileName} (local v${c.localVersion ?? 0} < server v${c.serverVersion})`);

  if (outdatedFiles.length > 0) {
    failures.push(`Dokumen konteks OUTDATED: ${outdatedFiles.join(", ")}`);
  }

  // 3. Cek apakah kartu masih memiliki Pin Revisi UI Studio OPEN
  const { card } = await api.request<{
    card: {
      id: string;
      uiAnnotations?: Array<{ id: string; status: string }>;
    };
  }>(`/api/cards/${cardId}`);

  const openPins = (card.uiAnnotations ?? []).filter((p) => p.status === "OPEN");
  if (openPins.length > 0) {
    failures.push(
      `Kartu ${cardId} masih memiliki ${openPins.length} Pin Revisi UI Studio berstatus OPEN.`
    );
  }

  return {
    passed: failures.length === 0,
    failures,
  };
}
