import fs from "node:fs";
import path from "node:path";
import { HarnessApiClient, type FetchFn } from "../api-client.js";
import {
  isValidContextFileName,
  loadConfig,
  loadManifest,
  saveManifest,
} from "../config.js";

interface RemoteContextSummary {
  fileName: string;
  title: string;
  scope: "CORE" | "FEATURE";
  version: number;
}

interface RemoteContextFull extends RemoteContextSummary {
  content: string;
}

export async function runSyncPull(
  cwd: string,
  fetchImpl?: FetchFn
): Promise<{ pulled: string[]; outdated: string[] }> {
  const cfg = loadConfig(cwd);
  const api = new HarnessApiClient(cfg, fetchImpl);
  const manifest = loadManifest(cwd);
  const contextDir = path.resolve(cwd, "docs", "context");
  fs.mkdirSync(contextDir, { recursive: true });

  const { documents } = await api.request<{ documents: RemoteContextSummary[] }>(
    `/api/boards/${cfg.boardId}/context`
  );

  const versions: Record<string, number> = { ...(manifest?.versions ?? {}) };
  const pulled: string[] = [];
  const outdated: string[] = [];

  for (const summary of documents) {
    if (!isValidContextFileName(summary.fileName)) continue;
    const localVer = manifest?.versions[summary.fileName];
    const query =
      localVer !== undefined ? `?localVersion=${encodeURIComponent(localVer)}` : "";

    const { doc, syncStatus } = await api.request<{
      doc: RemoteContextFull;
      syncStatus: "OUTDATED" | "UP_TO_DATE";
    }>(
      `/api/boards/${cfg.boardId}/context/${encodeURIComponent(summary.fileName)}${query}`
    );

    fs.writeFileSync(path.join(contextDir, doc.fileName), doc.content, "utf-8");
    versions[doc.fileName] = doc.version;
    pulled.push(doc.fileName);
    if (syncStatus === "OUTDATED") {
      outdated.push(doc.fileName);
    }
  }

  saveManifest(cwd, {
    boardId: cfg.boardId,
    syncedAt: new Date().toISOString(),
    versions,
    ...(manifest?.harnessVersion
      ? { harnessVersion: manifest.harnessVersion }
      : {}),
    ...(manifest?.harnessFiles
      ? { harnessFiles: manifest.harnessFiles }
      : {}),
  });

  return { pulled, outdated };
}

export async function runSyncPush(
  cwd: string,
  fetchImpl?: FetchFn
): Promise<{ pushed: Array<{ fileName: string; version: number }> }> {
  const cfg = loadConfig(cwd);
  const api = new HarnessApiClient(cfg, fetchImpl);
  const manifest = loadManifest(cwd);
  const contextDir = path.resolve(cwd, "docs", "context");

  if (!fs.existsSync(contextDir)) {
    throw new Error(`Direktori ${contextDir} tidak ditemukan.`);
  }

  const entries = fs
    .readdirSync(contextDir, { withFileTypes: true })
    .filter((d) => d.isFile());

  const versions: Record<string, number> = { ...(manifest?.versions ?? {}) };
  const pushed: Array<{ fileName: string; version: number }> = [];

  for (const entry of entries) {
    if (!isValidContextFileName(entry.name)) {
      throw new Error(
        `Nama file "${entry.name}" tidak valid untuk folder datar docs/context/.`
      );
    }
    const content = fs.readFileSync(path.join(contextDir, entry.name), "utf-8");
    const headingMatch = content.match(/^#\s+(.+)$/m);
    const title = headingMatch?.[1]?.trim() || entry.name.replace(/\.(md|json)$/i, "");
    const scope = entry.name.toLowerCase().startsWith("feature-")
      ? "FEATURE"
      : "CORE";

    const { document } = await api.request<{ document: RemoteContextSummary }>(
      `/api/boards/${cfg.boardId}/context/${encodeURIComponent(entry.name)}`,
      {
        method: "PUT",
        body: { title, scope, content },
      }
    );

    versions[document.fileName] = document.version;
    pushed.push({ fileName: document.fileName, version: document.version });
  }

  saveManifest(cwd, {
    boardId: cfg.boardId,
    syncedAt: new Date().toISOString(),
    versions,
    ...(manifest?.harnessVersion
      ? { harnessVersion: manifest.harnessVersion }
      : {}),
    ...(manifest?.harnessFiles
      ? { harnessFiles: manifest.harnessFiles }
      : {}),
  });

  return { pushed };
}

export async function runSyncUi(
  cwd: string,
  fetchImpl?: FetchFn
): Promise<{ synced: string[] }> {
  const cfg = loadConfig(cwd);
  const api = new HarnessApiClient(cfg, fetchImpl);
  const uiDir = path.resolve(cwd, "docs", "ui");

  if (!fs.existsSync(uiDir)) {
    throw new Error(`Direktori ${uiDir} tidak ditemukan.`);
  }

  const tokensPath = path.join(uiDir, "tokens.css");
  const cssContent = fs.existsSync(tokensPath)
    ? fs.readFileSync(tokensPath, "utf-8")
    : "";

  const htmlFiles = fs
    .readdirSync(uiDir)
    .filter((f) => f.endsWith(".html") && !f.startsWith("."));

  const synced: string[] = [];
  for (const file of htmlFiles) {
    const htmlContent = fs.readFileSync(path.join(uiDir, file), "utf-8");
    const kind = file.startsWith("template-") ? "TEMPLATE" : "PAGE";
    const titleMatch = htmlContent.match(/<!--\s*(?:title|name):\s*(.*?)\s*-->/i);
    const pathMatch = htmlContent.match(/<!--\s*(?:path|route):\s*(.*?)\s*-->/i);
    const slug = file.replace(/\.html$/i, "");
    const title = titleMatch?.[1]?.trim() || slug;
    const pagePath =
      pathMatch?.[1]?.trim() || (kind === "TEMPLATE" ? slug : `/${slug}`);

    await api.request(`/api/boards/${cfg.boardId}/ui-pages`, {
      method: "PUT",
      body: { kind, title, path: pagePath, htmlContent, cssContent },
    });
    synced.push(pagePath);
  }

  return { synced };
}
