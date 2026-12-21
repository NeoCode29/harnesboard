import crypto from "node:crypto";
import { requireBoardAccess, type AuthenticatedActor } from "@/lib/auth/rbac";
import {
  HARNESS_BUNDLE,
  type HarnessFilePolicy,
  type HarnessMergeStrategy,
  type HarnessTemplateFile,
} from "@/lib/mcp/harness-bundle.generated";
import { prisma } from "@/lib/prisma";

export type HarnessBundleMode = "init" | "upgrade";

export type HarnessFileAction =
  | "CREATE"
  | "UPDATE"
  | "MERGE_MANAGED_BLOCK"
  | "CONFLICT"
  | "UP_TO_DATE"
  | "PRESERVE";

export interface HarnessBundleInput {
  boardId?: string;
  mode?: HarnessBundleMode;
  currentVersion?: string;
  manifestHashes?: Record<string, string>;
  localHashes?: Record<string, string>;
  includeContextDocs?: boolean;
}

export interface HarnessPlannedFile {
  path: string;
  policy: HarnessFilePolicy;
  mergeStrategy: HarnessMergeStrategy;
  action: HarnessFileAction;
  sha256: string;
  localSha256?: string;
  manifestSha256?: string;
  reason: string;
  content?: string;
}

export interface HarnessContextDocBundleItem {
  fileName: string;
  title: string;
  scope: "CORE" | "FEATURE";
  version: number;
  content: string;
}

export interface HarnessBootstrapPlan {
  mode: HarnessBundleMode;
  boardId: string | null;
  harnessVersion: string;
  currentVersion: string | null;
  upgradeAvailable: boolean;
  managedBlockMarkers: {
    start: string;
    end: string;
  };
  directories: string[];
  gitignoreEntries: string[];
  protectedPatterns: string[];
  deprecatedPaths: string[];
  files: HarnessPlannedFile[];
  contextDocs: HarnessContextDocBundleItem[];
  nextManifest: {
    boardId: string;
    harnessVersion: string;
    harnessFiles: Record<string, string>;
    contextVersions: Record<string, number>;
  };
  agentInstructions: string[];
}

function sha256Hex(content: string): string {
  const normalized = content.replace(/\r\n/g, "\n");
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

function normalizeHashMap(
  input?: Record<string, string>
): Record<string, string> {
  if (!input) return {};
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === "string" && value.trim().length > 0) {
      normalized[key] = value.trim().toLowerCase();
    }
  }
  return normalized;
}

function planSingleFile(
  file: HarnessTemplateFile,
  mode: HarnessBundleMode,
  localHash?: string,
  manifestHash?: string
): HarnessPlannedFile {
  const base: Omit<HarnessPlannedFile, "action" | "reason" | "content"> = {
    path: file.path,
    policy: file.policy,
    mergeStrategy: file.mergeStrategy,
    sha256: file.sha256,
    ...(localHash ? { localSha256: localHash } : {}),
    ...(manifestHash ? { manifestSha256: manifestHash } : {}),
  };

  if (mode === "init") {
    if (localHash && localHash === file.sha256) {
      return {
        ...base,
        action: "UP_TO_DATE",
        reason: "File lokal sudah identik dengan template terbaru.",
      };
    }
    if (localHash && file.policy === "create_only") {
      return {
        ...base,
        action: "PRESERVE",
        reason:
          "File create_only sudah ada di lokal dan dipertahankan tanpa ditimpa.",
      };
    }
    return {
      ...base,
      action: "CREATE",
      reason: "Buat file template awal harness di workspace lokal.",
      content: file.content,
    };
  }

  // mode === "upgrade"
  if (file.policy === "create_only") {
    if (localHash) {
      return {
        ...base,
        action: "PRESERVE",
        reason:
          "File create_only milik proyek lokal dipertahankan saat upgrade.",
      };
    }
    return {
      ...base,
      action: "CREATE",
      reason: "File konfigurasi belum ada di lokal; buat dari template.",
      content: file.content,
    };
  }

  // file.policy === "managed"
  if (!localHash) {
    return {
      ...base,
      action: "CREATE",
      reason: "File managed baru belum ada di lokal; tambahkan ke workspace.",
      content: file.content,
    };
  }

  if (localHash === file.sha256) {
    return {
      ...base,
      action: "UP_TO_DATE",
      reason: "Checksum lokal sudah sama dengan versi terbaru di server.",
    };
  }

  const isCleanLocal = Boolean(manifestHash && localHash === manifestHash);
  if (isCleanLocal) {
    if (file.mergeStrategy === "managed_block") {
      return {
        ...base,
        action: "MERGE_MANAGED_BLOCK",
        reason:
          "File belum diubah lokal sejak sync terakhir; perbarui blok managed sesuai template baru.",
        content: file.content,
      };
    }
    return {
      ...base,
      action: "UPDATE",
      reason:
        "File belum diubah lokal sejak sync terakhir; aman diperbarui ke versi terbaru.",
      content: file.content,
    };
  }

  if (file.mergeStrategy === "managed_block") {
    return {
      ...base,
      action: "MERGE_MANAGED_BLOCK",
      reason:
        "File terdeteksi berubah di lokal. Ganti HANYA bagian di antara marker HARNESBOARD:MANAGED:START..END dan pertahankan aturan custom di luar marker.",
      content: file.content,
    };
  }

  return {
    ...base,
    action: "CONFLICT",
    reason:
      "File terdeteksi dimodifikasi di lokal (localSha256 != manifestSha256). Jangan menimpa langsung; lakukan diff/merge selektif atau konfirmasi ke developer.",
    content: file.content,
  };
}

export async function buildHarnessBootstrapPlan(
  actor: AuthenticatedActor,
  input: HarnessBundleInput,
  options: { logDeniedAsMcp?: boolean } = {}
): Promise<HarnessBootstrapPlan> {
  const mode: HarnessBundleMode = input.mode ?? "init";
  const boardId = input.boardId?.trim() || null;

  if (boardId) {
    await requireBoardAccess(boardId, actor, {
      logDeniedAsMcp: options.logDeniedAsMcp,
      action: "get_harness_bundle",
    });
  }

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");

  const configContent = `${JSON.stringify(
    {
      baseUrl,
      boardId: boardId ?? "REPLACE_WITH_BOARD_ID",
    },
    null,
    2
  )}\n`;

  const configTemplateFile: HarnessTemplateFile = {
    path: "harnesboard.config.json",
    policy: "create_only",
    mergeStrategy: "create_only",
    sha256: sha256Hex(configContent),
    content: configContent,
  };

  const localHashes = normalizeHashMap(input.localHashes);
  const manifestHashes = normalizeHashMap(input.manifestHashes);

  const allTemplateFiles: HarnessTemplateFile[] = [
    ...HARNESS_BUNDLE.files,
    configTemplateFile,
  ];

  const plannedFiles = allTemplateFiles.map((file) =>
    planSingleFile(
      file,
      mode,
      localHashes[file.path],
      manifestHashes[file.path]
    )
  );

  const shouldIncludeContext =
    input.includeContextDocs ?? (mode === "init" && Boolean(boardId));

  const contextDocs: HarnessContextDocBundleItem[] =
    shouldIncludeContext && boardId
      ? await prisma.contextDoc.findMany({
          where: { boardId },
          orderBy: [{ scope: "asc" }, { order: "asc" }, { fileName: "asc" }],
          select: {
            fileName: true,
            title: true,
            scope: true,
            version: true,
            content: true,
          },
        })
      : [];

  const harnessFilesManifest: Record<string, string> = {};
  for (const file of HARNESS_BUNDLE.files) {
    harnessFilesManifest[file.path] = file.sha256;
  }

  const contextVersions: Record<string, number> = {};
  for (const doc of contextDocs) {
    contextVersions[doc.fileName] = doc.version;
  }

  const hasPendingChanges = plannedFiles.some(
    (f) =>
      f.action === "CREATE" ||
      f.action === "UPDATE" ||
      f.action === "MERGE_MANAGED_BLOCK" ||
      f.action === "CONFLICT"
  );

  const upgradeAvailable =
    (input.currentVersion !== undefined &&
      input.currentVersion !== HARNESS_BUNDLE.harnessVersion) ||
    hasPendingChanges;

  const agentInstructions = [
    "1. Buat seluruh direktori pada `directories` bila belum ada (`docs/context`, `docs/ui`, `.agents/skills`).",
    "2. Pastikan entri pada `gitignoreEntries` (`harnesboard.config.json`, `.harnesboard-manifest.json`) tercantum di `.gitignore` proyek.",
    "3. Terapkan setiap item pada `files` sesuai `action`: `CREATE`/`UPDATE` tulis konten langsung; `MERGE_MANAGED_BLOCK` ganti hanya blok di antara `HARNESBOARD:MANAGED:START`..`END`; `CONFLICT` lakukan merge selektif/konfirmasi developer; `PRESERVE`/`UP_TO_DATE` lewati.",
    "4. Jangan pernah menyimpan PAT mentah di file yang ter-commit; gunakan env `HARNESBOARD_PAT` atau isi `pat` hanya di `harnesboard.config.json` yang ter-ignore.",
    "5. Jika `contextDocs` tersedia, tulis ke `docs/context/<fileName>` lalu simpan `nextManifest` ke `.harnesboard-manifest.json` (pertahankan `versions` yang sudah ada bila `mode=upgrade`).",
  ];

  return {
    mode,
    boardId,
    harnessVersion: HARNESS_BUNDLE.harnessVersion,
    currentVersion: input.currentVersion ?? null,
    upgradeAvailable,
    managedBlockMarkers: HARNESS_BUNDLE.managedBlockMarkers,
    directories: HARNESS_BUNDLE.directories,
    gitignoreEntries: HARNESS_BUNDLE.gitignoreEntries,
    protectedPatterns: HARNESS_BUNDLE.protectedPatterns,
    deprecatedPaths: HARNESS_BUNDLE.deprecatedPaths,
    files: plannedFiles,
    contextDocs,
    nextManifest: {
      boardId: boardId ?? "REPLACE_WITH_BOARD_ID",
      harnessVersion: HARNESS_BUNDLE.harnessVersion,
      harnessFiles: harnessFilesManifest,
      contextVersions,
    },
    agentInstructions,
  };
}
