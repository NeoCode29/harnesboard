import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/rbac";
import { AppError } from "@/lib/http";
import {
  getBoardDetail,
  listAccessibleBoards,
} from "@/lib/services/board-service";
import {
  listContextDocs,
  pullContextDoc,
  upsertContextDoc,
} from "@/lib/services/context-hub";
import { buildHarnessBootstrapPlan } from "@/lib/services/harness-bundle";
import {
  addCardComment,
  createCard,
  getCardDetail,
  moveCard,
  submitContextReport,
} from "@/lib/services/review-gate";
import {
  listUiPages,
  updateUiAnnotationStatus,
  upsertUiPage,
} from "@/lib/services/ui-studio";
import { recordTraceLog } from "@/lib/trace-logger";
import {
  prioritySchema,
  reportClaimItemSchema,
} from "@/lib/validators/card";
import { contextScopeSchema } from "@/lib/validators/context";
import { FIXED_COLUMN_TITLES } from "@/types/domain";

export const CORE_MCP_TOOL_NAMES = [
  "list_boards",
  "get_board",
  "get_card",
  "create_card",
  "move_card",
  "list_context_docs",
  "pull_context_doc",
  "push_context_doc",
  "list_ui_pages",
  "push_ui_page",
  "resolve_ui_pin",
  "submit_context_report",
  "add_card_comment",
  "get_harness_bundle",
] as const;

function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(err: unknown) {
  if (err instanceof AppError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({
            error: err.message,
            code: err.code,
            status: err.status,
          }),
        },
      ],
    };
  }
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          error: "Terjadi kesalahan saat mengeksekusi tool MCP.",
          code: "INTERNAL_ERROR",
          status: 500,
        }),
      },
    ],
  };
}

async function logMcpSuccess(
  actor: AuthenticatedActor,
  boardId: string,
  action: string,
  cardId?: string | null
) {
  await recordTraceLog({
    boardId,
    cardId: cardId ?? null,
    actorType: "AI",
    actorName: actor.patName ?? actor.user.name,
    category: "MCP_CALL",
    action,
    status: "SUCCESS",
  });
}

export function registerCoreMcpTools(
  server: McpServer,
  actor: AuthenticatedActor
): void {
  // 1. list_boards
  server.tool(
    "list_boards",
    "Daftar board yang dapat diakses oleh pemilik PAT.",
    {},
    async () => {
      try {
        const boards = await listAccessibleBoards(actor.user.id);
        return jsonResult({ boards });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 2. get_board
  server.tool(
    "get_board",
    "Mengambil 5 kolom tetap, kartu di dalamnya, dan ringkasan pin UI terbuka.",
    { boardId: z.string().min(1) },
    async ({ boardId }) => {
      try {
        const board = await getBoardDetail(boardId, actor, {
          logDeniedAsMcp: true,
          action: "get_board",
        });
        await logMcpSuccess(actor, boardId, "get_board");
        return jsonResult({ board });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 3. get_card
  server.tool(
    "get_card",
    "Mengambil detail kartu, reportStatus, reportItems, komentar, dan pin UI terkait.",
    { cardId: z.string().min(1) },
    async ({ cardId }) => {
      try {
        const card = await getCardDetail(cardId, actor, {
          logDeniedAsMcp: true,
        });
        await logMcpSuccess(actor, card.column.boardId, "get_card", card.id);
        return jsonResult({ card });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 4. create_card
  server.tool(
    "create_card",
    "Membuat kartu Kanban baru pada board (default kolom Backlog).",
    {
      boardId: z.string().min(1),
      columnTitle: z.enum(FIXED_COLUMN_TITLES).optional(),
      title: z.string().trim().min(2).max(200),
      description: z.string().max(10000).optional(),
      priority: prioritySchema.optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    },
    async ({ boardId, columnTitle, title, description, priority, tags }) => {
      try {
        const card = await createCard(
          boardId,
          actor,
          {
            columnTitle: columnTitle ?? "Backlog",
            title,
            description,
            priority,
            tags,
          },
          { logDeniedAsMcp: true }
        );
        await logMcpSuccess(actor, boardId, "create_card", card.id);
        return jsonResult({ card });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 5. move_card (enforces Review Gate + Never Auto-Done)
  server.tool(
    "move_card",
    "Memindahkan kartu antar kolom. Menolak pindah ke Review tanpa Context Report dan selalu menolak pindah ke Done (Never Auto-Done).",
    {
      cardId: z.string().min(1),
      targetColumn: z.enum(FIXED_COLUMN_TITLES),
    },
    async ({ cardId, targetColumn }) => {
      try {
        const card = await moveCard(
          cardId,
          actor,
          { targetColumn },
          { logDeniedAsMcp: true }
        );
        await logMcpSuccess(actor, card.column.boardId, "move_card", card.id);
        return jsonResult({ card });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 6. list_context_docs
  server.tool(
    "list_context_docs",
    "Daftar fileName, scope, dan version dokumen di folder datar docs/context/.",
    { boardId: z.string().min(1) },
    async ({ boardId }) => {
      try {
        const documents = await listContextDocs(boardId, actor, {
          logDeniedAsMcp: true,
        });
        await logMcpSuccess(actor, boardId, "list_context_docs");
        return jsonResult({ documents });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 7. pull_context_doc
  server.tool(
    "pull_context_doc",
    "Menarik isi dan versi dokumen konteks. Mendeteksi OUTDATED bila localVersion < serverVersion.",
    {
      boardId: z.string().min(1),
      fileName: z.string().min(1),
      localVersion: z.number().int().min(0).optional(),
    },
    async ({ boardId, fileName, localVersion }) => {
      try {
        const result = await pullContextDoc(boardId, fileName, actor, {
          localVersion,
          logDeniedAsMcp: true,
        });
        await logMcpSuccess(actor, boardId, "pull_context_doc");
        return jsonResult(result);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 8. push_context_doc
  server.tool(
    "push_context_doc",
    "Upsert dokumen konteks di docs/context/ dan menaikkan version otomatis.",
    {
      boardId: z.string().min(1),
      fileName: z.string().min(1),
      title: z.string().trim().min(1).max(200),
      scope: contextScopeSchema.optional(),
      content: z.string().max(500_000),
    },
    async ({ boardId, fileName, title, scope, content }) => {
      try {
        const document = await upsertContextDoc(
          boardId,
          fileName,
          actor,
          { title, scope, content },
          { logDeniedAsMcp: true }
        );
        await logMcpSuccess(actor, boardId, "push_context_doc");
        return jsonResult({ document });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 9. list_ui_pages
  server.tool(
    "list_ui_pages",
    "Daftar UiPage (PAGE/TEMPLATE) pada UI Studio beserta pin revisi OPEN.",
    {
      boardId: z.string().min(1),
      kind: z.enum(["PAGE", "TEMPLATE"]).optional(),
    },
    async ({ boardId, kind }) => {
      try {
        const pages = await listUiPages(boardId, actor, {
          kind,
          logDeniedAsMcp: true,
        });
        await logMcpSuccess(actor, boardId, "list_ui_pages");
        return jsonResult({ pages });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 10. push_ui_page
  server.tool(
    "push_ui_page",
    "Upsert preview HTML + CSS statis ke UI Studio (UI-First Preview).",
    {
      boardId: z.string().min(1),
      kind: z.enum(["PAGE", "TEMPLATE"]).default("PAGE"),
      title: z.string().trim().min(2).max(160),
      path: z.string().trim().min(1).max(160),
      htmlContent: z.string().min(1).max(500_000),
      cssContent: z.string().max(200_000).optional(),
      description: z.string().max(1000).optional(),
    },
    async ({
      boardId,
      kind,
      title,
      path,
      htmlContent,
      cssContent,
      description,
    }) => {
      try {
        const page = await upsertUiPage(
          boardId,
          actor,
          { kind, title, path, htmlContent, cssContent, description },
          { logDeniedAsMcp: true }
        );
        await logMcpSuccess(actor, boardId, "push_ui_page");
        return jsonResult({ page });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 11. resolve_ui_pin
  server.tool(
    "resolve_ui_pin",
    "Menandai pin revisi UI Studio sebagai RESOLVED setelah preview & kode diperbaiki.",
    {
      pinId: z.string().min(1),
      resolutionNote: z.string().trim().max(2000).optional(),
    },
    async ({ pinId, resolutionNote }) => {
      try {
        const annotation = await updateUiAnnotationStatus(
          pinId,
          actor,
          { status: "RESOLVED", resolutionNote },
          { logDeniedAsMcp: true }
        );
        return jsonResult({ annotation });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 12. submit_context_report
  server.tool(
    "submit_context_report",
    "Mengirim daftar bukti kepatuhan konteks (rule, file, lines) berstatus CLAIMED.",
    {
      cardId: z.string().min(1),
      items: z.array(reportClaimItemSchema).min(1),
    },
    async ({ cardId, items }) => {
      try {
        const card = await submitContextReport(
          cardId,
          actor,
          { items },
          { logDeniedAsMcp: true }
        );
        return jsonResult({ card });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 13. add_card_comment
  server.tool(
    "add_card_comment",
    "Menambahkan komentar progres AI Agent pada kartu Kanban.",
    {
      cardId: z.string().min(1),
      content: z.string().trim().min(1).max(5000),
    },
    async ({ cardId, content }) => {
      try {
        const comment = await addCardComment(
          cardId,
          actor,
          { content, isAiGenerated: true },
          { logDeniedAsMcp: true }
        );
        return jsonResult({ comment });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 14. get_harness_bundle
  server.tool(
    "get_harness_bundle",
    "Mengambil paket template Agentic Harness v2 (AGENTS.md + 4 Local AI Skills + manifest checksum SHA-256) untuk bootstrap awal (mode=init) maupun sinkronisasi/upgrade aman tanpa menimpa edit lokal (mode=upgrade).",
    {
      boardId: z.string().min(1).optional(),
      mode: z.enum(["init", "upgrade"]).default("init"),
      currentVersion: z.string().trim().max(40).optional(),
      manifestHashes: z.record(z.string(), z.string()).optional(),
      localHashes: z.record(z.string(), z.string()).optional(),
      includeContextDocs: z.boolean().optional(),
    },
    async ({
      boardId,
      mode,
      currentVersion,
      manifestHashes,
      localHashes,
      includeContextDocs,
    }) => {
      try {
        const plan = await buildHarnessBootstrapPlan(
          actor,
          {
            boardId,
            mode,
            currentVersion,
            manifestHashes,
            localHashes,
            includeContextDocs,
          },
          { logDeniedAsMcp: true }
        );
        if (boardId) {
          await logMcpSuccess(actor, boardId, "get_harness_bundle");
        }
        return jsonResult(plan);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
}
