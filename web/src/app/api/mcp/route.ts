import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { NextRequest } from "next/server";
import { extractBearerPat, hashPat } from "@/lib/auth/pat";
import { requireAuth } from "@/lib/auth/rbac";
import { fail, handleRouteError } from "@/lib/http";
import { createHarnesBoardMcpServer } from "@/lib/mcp/server";
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const rawPat = extractBearerPat(request.headers.get("authorization"));
    const rlKey = rawPat
      ? `mcp:pat:${hashPat(rawPat)}`
      : `mcp:ip:${getClientIp(request)}`;
    const rl = await checkRateLimit(
      rlKey,
      RATE_LIMITS.mcp.limit,
      RATE_LIMITS.mcp.windowMs
    );
    if (!rl.allowed) {
      return fail(
        "Batas laju permintaan MCP terlampaui. Coba lagi sesaat lagi.",
        "RATE_LIMITED",
        429,
        [],
        rateLimitHeaders(rl)
      );
    }

    const actor = await requireAuth(request, {
      allowSession: false,
      allowPat: true,
    });

    const server = createHarnesBoardMcpServer(actor);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    await server.connect(transport);
    const response = await transport.handleRequest(request);
    await server.close();
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function GET() {
  return fail(
    "Remote MCP endpoint menggunakan POST Streamable HTTP (stateless).",
    "BAD_REQUEST",
    405
  );
}

export async function DELETE() {
  return fail(
    "Remote MCP endpoint bersifat stateless; tidak ada sesi untuk dihapus.",
    "BAD_REQUEST",
    405
  );
}
