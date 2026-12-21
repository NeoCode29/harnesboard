import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HARNESS_ROOT = path.resolve(__dirname, "..");
const TEMPLATES_DIR = path.resolve(HARNESS_ROOT, "templates");
const PACKAGE_JSON_PATH = path.resolve(HARNESS_ROOT, "package.json");
const OUTPUT_PATH = path.resolve(
  HARNESS_ROOT,
  "../web/src/lib/mcp/harness-bundle.generated.ts"
);

const SKILL_SLUGS = [
  "kanban-workflow",
  "ui-ux-designer",
  "engineering-discipline",
  "security-audit",
] as const;

type FilePolicy = "managed" | "create_only";
type MergeStrategy = "managed_block" | "overwrite_if_clean" | "create_only";

interface GeneratedTemplateFile {
  path: string;
  policy: FilePolicy;
  mergeStrategy: MergeStrategy;
  sha256: string;
  content: string;
}

function normalizeLf(content: string): string {
  return content.replace(/\r\n/g, "\n");
}

function sha256Hex(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function readNormalized(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Template tidak ditemukan: ${filePath}`);
  }
  return normalizeLf(fs.readFileSync(filePath, "utf-8"));
}

function buildBundleSource(): string {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, "utf-8")) as {
    version?: string;
  };
  const harnessVersion = pkg.version ?? "2.0.0";

  const agentsContent = readNormalized(path.join(TEMPLATES_DIR, "AGENTS.md"));
  const files: GeneratedTemplateFile[] = [
    {
      path: "AGENTS.md",
      policy: "managed",
      mergeStrategy: "managed_block",
      sha256: sha256Hex(agentsContent),
      content: agentsContent,
    },
  ];

  for (const slug of SKILL_SLUGS) {
    const skillContent = readNormalized(
      path.join(TEMPLATES_DIR, "skills", slug, "SKILL.md")
    );
    files.push({
      path: `.agents/skills/${slug}/SKILL.md`,
      policy: "managed",
      mergeStrategy: "overwrite_if_clean",
      sha256: sha256Hex(skillContent),
      content: skillContent,
    });
  }

  const bundleData = {
    harnessVersion,
    managedBlockMarkers: {
      start: "<!-- HARNESBOARD:MANAGED:START -->",
      end: "<!-- HARNESBOARD:MANAGED:END -->",
    },
    directories: ["docs/context", "docs/ui", ".agents/skills"],
    gitignoreEntries: ["harnesboard.config.json", ".harnesboard-manifest.json"],
    protectedPatterns: [
      "docs/context/**",
      "docs/ui/**",
      "harnesboard.config.json",
      ".harnesboard-manifest.json",
      "src/**",
    ],
    deprecatedPaths: [] as string[],
    files,
  };

  return `// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
// Source of truth: project/v2/harness/templates/
// Regenerate via: cd project/v2/harness && npm run sync:bundle

export type HarnessFilePolicy = "managed" | "create_only";
export type HarnessMergeStrategy =
  | "managed_block"
  | "overwrite_if_clean"
  | "create_only";

export interface HarnessTemplateFile {
  path: string;
  policy: HarnessFilePolicy;
  mergeStrategy: HarnessMergeStrategy;
  sha256: string;
  content: string;
}

export interface HarnessBundleData {
  harnessVersion: string;
  managedBlockMarkers: {
    start: string;
    end: string;
  };
  directories: string[];
  gitignoreEntries: string[];
  protectedPatterns: string[];
  deprecatedPaths: string[];
  files: HarnessTemplateFile[];
}

export const HARNESS_BUNDLE: HarnessBundleData = ${JSON.stringify(bundleData, null, 2)};
`;
}

function main() {
  const isCheck = process.argv.includes("--check");
  const nextSource = buildBundleSource();

  if (isCheck) {
    if (!fs.existsSync(OUTPUT_PATH)) {
      console.error(
        `Bundle belum digenerate: ${OUTPUT_PATH}. Jalankan "npm run sync:bundle".`
      );
      process.exit(1);
    }
    const existing = normalizeLf(fs.readFileSync(OUTPUT_PATH, "utf-8"));
    if (existing !== nextSource) {
      console.error(
        "Bundle Web tidak sinkron dengan project/v2/harness/templates/. Jalankan \"npm run sync:bundle\"."
      );
      process.exit(1);
    }
    console.log("OK: harness-bundle.generated.ts sinkron dengan templates/.");
    return;
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, nextSource, "utf-8");
  console.log(`Generated ${OUTPUT_PATH}`);
}

main();
