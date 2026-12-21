import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CONFIG_FILE = "harnesboard.config.json";
export const MANIFEST_FILE = ".harnesboard-manifest.json";
export const FLAT_CONTEXT_REGEX = /^[A-Za-z0-9._-]+\.(md|json)$/;

export interface HarnessConfig {
  baseUrl: string;
  boardId: string;
  pat?: string;
}

export interface ContextManifest {
  boardId: string;
  syncedAt: string;
  versions: Record<string, number>;
  harnessVersion?: string;
  harnessFiles?: Record<string, string>;
}

export function sha256Hex(content: string): string {
  const normalized = content.replace(/\r\n/g, "\n");
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

export function isValidContextFileName(fileName: string): boolean {
  return (
    FLAT_CONTEXT_REGEX.test(fileName) &&
    !fileName.includes("..") &&
    !fileName.includes("/") &&
    !fileName.includes("\\")
  );
}

export function loadConfig(cwd: string): HarnessConfig {
  const cfgPath = path.resolve(cwd, CONFIG_FILE);
  if (!fs.existsSync(cfgPath)) {
    throw new Error(
      `File ${CONFIG_FILE} tidak ditemukan di ${cwd}. Jalankan "harness init" terlebih dahulu.`
    );
  }
  const raw = JSON.parse(fs.readFileSync(cfgPath, "utf-8")) as Partial<HarnessConfig>;
  const pat = process.env.HARNESBOARD_PAT || raw.pat;
  if (!raw.baseUrl || !raw.boardId) {
    throw new Error(`${CONFIG_FILE} wajib memiliki field "baseUrl" dan "boardId".`);
  }
  return {
    baseUrl: raw.baseUrl.replace(/\/+$/, ""),
    boardId: raw.boardId,
    pat,
  };
}

export function saveConfig(cwd: string, config: HarnessConfig): string {
  const cfgPath = path.resolve(cwd, CONFIG_FILE);
  fs.writeFileSync(cfgPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");
  return cfgPath;
}

export function loadManifest(cwd: string): ContextManifest | null {
  const manifestPath = path.resolve(cwd, MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) return null;
  return JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as ContextManifest;
}

export function saveManifest(cwd: string, manifest: ContextManifest): string {
  const manifestPath = path.resolve(cwd, MANIFEST_FILE);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
  return manifestPath;
}
