import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthenticatedActor } from "@/lib/auth/rbac";
import { registerCoreMcpTools } from "@/lib/mcp/tools";

export function createHarnesBoardMcpServer(
  actor: AuthenticatedActor
): McpServer {
  const server = new McpServer({
    name: "harnesboard-v2-remote-mcp",
    version: "2.0.0",
  });

  registerCoreMcpTools(server, actor);
  return server;
}
