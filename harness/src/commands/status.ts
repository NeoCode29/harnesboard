import { HarnessApiClient, type FetchFn } from "../api-client.js";
import { loadConfig, loadManifest } from "../config.js";

export interface StatusReport {
  boardId: string;
  activeCards: Array<{
    id: string;
    title: string;
    column: string;
    reportStatus: string;
    openPins: number;
  }>;
  contextStatus: Array<{
    fileName: string;
    localVersion: number | null;
    serverVersion: number;
    state: "UP_TO_DATE" | "OUTDATED";
  }>;
  hasOutdatedDocs: boolean;
}

export async function runStatus(
  cwd: string,
  fetchImpl?: FetchFn
): Promise<StatusReport> {
  const cfg = loadConfig(cwd);
  const api = new HarnessApiClient(cfg, fetchImpl);
  const manifest = loadManifest(cwd);

  const [{ board }, { documents }] = await Promise.all([
    api.request<{
      board: {
        columns: Array<{
          title: string;
          cards: Array<{
            id: string;
            title: string;
            reportStatus: string;
            uiAnnotations?: Array<{ id: string }>;
          }>;
        }>;
      };
    }>(`/api/boards/${cfg.boardId}`),
    api.request<{
      documents: Array<{ fileName: string; version: number }>;
    }>(`/api/boards/${cfg.boardId}/context`),
  ]);

  const activeColumns = new Set(["To Do", "In Progress", "Review"]);
  const activeCards: StatusReport["activeCards"] = [];
  for (const col of board.columns) {
    if (!activeColumns.has(col.title)) continue;
    for (const card of col.cards) {
      activeCards.push({
        id: card.id,
        title: card.title,
        column: col.title,
        reportStatus: card.reportStatus,
        openPins: card.uiAnnotations?.length ?? 0,
      });
    }
  }

  const contextStatus = documents.map((doc) => {
    const localVersion = manifest?.versions[doc.fileName] ?? null;
    const isOutdated = localVersion === null || localVersion < doc.version;
    return {
      fileName: doc.fileName,
      localVersion,
      serverVersion: doc.version,
      state: isOutdated ? ("OUTDATED" as const) : ("UP_TO_DATE" as const),
    };
  });

  return {
    boardId: cfg.boardId,
    activeCards,
    contextStatus,
    hasOutdatedDocs: contextStatus.some((c) => c.state === "OUTDATED"),
  };
}
