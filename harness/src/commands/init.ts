import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG_FILE, MANIFEST_FILE, saveConfig } from "../config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = path.resolve(__dirname, "../../templates");

const SKILL_SLUGS = [
  "kanban-workflow",
  "ui-ux-designer",
  "engineering-discipline",
  "security-audit",
] as const;

export interface InitOptions {
  cwd: string;
  baseUrl?: string;
  boardId?: string;
  pat?: string;
}

export interface InitResult {
  configPath: string;
  agentsPath: string;
  skillsInstalled: string[];
  contextDir: string;
  uiDir: string;
}

export function runInit(options: InitOptions): InitResult {
  if (!fs.existsSync(TEMPLATES_DIR)) {
    throw new Error(
      `Folder templates Harness tidak ditemukan di ${TEMPLATES_DIR}.`
    );
  }

  const { cwd } = options;
  fs.mkdirSync(cwd, { recursive: true });

  // 1. harnesboard.config.json
  const configPath = saveConfig(cwd, {
    baseUrl: options.baseUrl ?? "http://localhost:3000",
    boardId: options.boardId ?? "REPLACE_WITH_BOARD_ID",
    ...(options.pat ? { pat: options.pat } : {}),
  });

  // 2. Amankan .gitignore bila menyimpan token / manifest
  const gitignorePath = path.resolve(cwd, ".gitignore");
  const currentIgnore = fs.existsSync(gitignorePath)
    ? fs.readFileSync(gitignorePath, "utf-8")
    : "";
  const additions: string[] = [];
  if (!currentIgnore.includes(CONFIG_FILE)) additions.push(CONFIG_FILE);
  if (!currentIgnore.includes(MANIFEST_FILE)) additions.push(MANIFEST_FILE);
  if (additions.length > 0) {
    const prefix = currentIgnore.endsWith("\n") || currentIgnore === "" ? "" : "\n";
    fs.writeFileSync(
      gitignorePath,
      `${currentIgnore}${prefix}${additions.join("\n")}\n`,
      "utf-8"
    );
  }

  // 3. Salin template AGENTS.md (< 100 baris)
  const agentsSrc = path.resolve(TEMPLATES_DIR, "AGENTS.md");
  const agentsPath = path.resolve(cwd, "AGENTS.md");
  fs.copyFileSync(agentsSrc, agentsPath);

  // 4. Salin 4 Local AI Skills ke .agents/skills/
  const skillsInstalled: string[] = [];
  for (const slug of SKILL_SLUGS) {
    const srcSkill = path.resolve(TEMPLATES_DIR, "skills", slug, "SKILL.md");
    const dstDir = path.resolve(cwd, ".agents", "skills", slug);
    fs.mkdirSync(dstDir, { recursive: true });
    fs.copyFileSync(srcSkill, path.join(dstDir, "SKILL.md"));
    skillsInstalled.push(slug);
  }

  // 5. Buat folder datar docs/context/ dan docs/ui/
  const contextDir = path.resolve(cwd, "docs", "context");
  const uiDir = path.resolve(cwd, "docs", "ui");
  fs.mkdirSync(contextDir, { recursive: true });
  fs.mkdirSync(uiDir, { recursive: true });

  return {
    configPath,
    agentsPath,
    skillsInstalled,
    contextDir,
    uiDir,
  };
}
