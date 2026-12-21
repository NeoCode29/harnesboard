#!/usr/bin/env node
import { runGate } from "./commands/gate.js";
import { runInit } from "./commands/init.js";
import { runStatus } from "./commands/status.js";
import { runSyncPull, runSyncPush, runSyncUi } from "./commands/sync.js";

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const cwd = process.cwd();

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(`HarnesBoard Agentic Harness v2 CLI

Usage:
  harness init [--base-url <url>] [--board-id <id>] [--pat <token>]
  harness sync --pull | --push | --ui
  harness status
  harness gate <cardId>`);
    return;
  }

  if (cmd === "init") {
    const res = runInit({
      cwd,
      baseUrl: getFlag(args, "--base-url"),
      boardId: getFlag(args, "--board-id"),
      pat: getFlag(args, "--pat"),
    });
    console.log("Harness v2 berhasil diinisialisasi:");
    console.log(`  - Config : ${res.configPath}`);
    console.log(`  - Agents : ${res.agentsPath}`);
    console.log(`  - Skills : ${res.skillsInstalled.join(", ")}`);
    return;
  }

  if (cmd === "sync") {
    if (args.includes("--pull")) {
      const res = await runSyncPull(cwd);
      console.log(
        `Sync pull selesai (${res.pulled.length} file, ${res.outdated.length} sebelumnya OUTDATED).`
      );
      return;
    }
    if (args.includes("--push")) {
      const res = await runSyncPush(cwd);
      console.log(`Sync push selesai (${res.pushed.length} file didorong).`);
      return;
    }
    if (args.includes("--ui")) {
      const res = await runSyncUi(cwd);
      console.log(`Sync UI Studio selesai (${res.synced.length} halaman/template).`);
      return;
    }
    throw new Error("Pilih mode sync: --pull, --push, atau --ui.");
  }

  if (cmd === "status") {
    const report = await runStatus(cwd);
    console.log(`Board: ${report.boardId}`);
    console.log(`Active Cards (${report.activeCards.length}):`);
    for (const c of report.activeCards) {
      console.log(
        `  - [${c.column}] ${c.title} (${c.id}) | report=${c.reportStatus} | openPins=${c.openPins}`
      );
    }
    console.log(`Context Docs (${report.contextStatus.length}):`);
    for (const d of report.contextStatus) {
      console.log(
        `  - ${d.fileName}: local=v${d.localVersion ?? 0} server=v${d.serverVersion} [${d.state}]`
      );
    }
    return;
  }

  if (cmd === "gate") {
    const cardId = args[1];
    if (!cardId) {
      throw new Error("Sertakan cardId: harness gate <cardId>");
    }
    const result = await runGate({ cwd, cardId });
    if (!result.passed) {
      console.error("Pre-flight Gate GAGAL:");
      for (const f of result.failures) {
        console.error(`  - ${f}`);
      }
      process.exit(1);
    }
    console.log(`Pre-flight Gate LULUS untuk kartu ${cardId}. Siap submit_context_report.`);
    return;
  }

  throw new Error(`Perintah tidak dikenal: ${cmd}`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${message}`);
  process.exit(1);
});
