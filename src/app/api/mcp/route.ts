import { and, desc, eq, isNull } from "drizzle-orm";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { AppSpecSchema } from "@/lib/app-spec";
import { proposeRecordAction } from "@/lib/agent-actions";
import { withUserContext } from "@/lib/db";
import {
  agentActions,
  appVersions,
  mcpTokens,
  projects,
  records,
} from "@/lib/db/schema";
import { hashMcpToken, readMcpTokenUserId } from "@/lib/security";

async function authenticate(request: Request) {
  const match = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get("authorization") ?? "",
  );
  const token = match?.[1];
  const userId = token ? readMcpTokenUserId(token) : null;
  if (!token || !userId) {
    return null;
  }

  return withUserContext(userId, async (transaction) => {
    const [credential] = await transaction
      .select({ id: mcpTokens.id })
      .from(mcpTokens)
      .where(
        and(
          eq(mcpTokens.tokenHash, hashMcpToken(token)),
          isNull(mcpTokens.revokedAt),
        ),
      )
      .limit(1);
    if (!credential) {
      return null;
    }

    await transaction
      .update(mcpTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(mcpTokens.id, credential.id));

    return { userId, tokenId: credential.id };
  });
}

async function createServer(userId: string) {
  const server = new McpServer(
    { name: "ai-studio", version: "0.1.0" },
    { capabilities: { tools: {}, resources: {} }, maxToolInputElements: 100 },
  );

  server.registerTool(
    "list_apps",
    {
      title: "List your AI Studio apps",
      description: "List the private apps belonging to this MCP token's account.",
    },
    async () => {
      const apps = await withUserContext(userId, async (transaction) =>
        transaction
          .select({ id: projects.id, name: projects.name })
          .from(projects)
          .orderBy(desc(projects.updatedAt))
          .limit(50),
      );
      return {
        content: [{ type: "text", text: JSON.stringify(apps) }],
      };
    },
  );

  server.registerTool(
    "get_app",
    {
      title: "Get an app specification",
      description:
        "Read one of your versioned app specifications. Use list_apps to discover IDs.",
      inputSchema: { projectId: z.string().uuid() },
    },
    async ({ projectId }) => {
      const app = await withUserContext(userId, async (transaction) => {
        const [project] = await transaction
          .select({ id: projects.id, name: projects.name })
          .from(projects)
          .where(eq(projects.id, projectId))
          .limit(1);
        if (!project) {
          return null;
        }
        const [version] = await transaction
          .select()
          .from(appVersions)
          .where(eq(appVersions.projectId, projectId))
          .orderBy(desc(appVersions.version))
          .limit(1);
        const parsedSpec = AppSpecSchema.safeParse(version?.spec);
        if (!parsedSpec.success || !version) {
          throw new Error("The saved app specification is invalid.");
        }
        return {
          id: project.id,
          name: project.name,
          version: version.version,
          spec: parsedSpec.data,
        };
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              app ?? { error: "Project not found." },
            ),
          },
        ],
        isError: !app,
      };
    },
  );

  server.registerTool(
    "list_records",
    {
      title: "List app records",
      description: "Read up to 100 records from one of your private apps.",
      inputSchema: {
        projectId: z.string().uuid(),
      },
    },
    async ({ projectId }) => {
      const result = await withUserContext(userId, async (transaction) => {
        const [project] = await transaction
          .select({ id: projects.id })
          .from(projects)
          .where(eq(projects.id, projectId))
          .limit(1);
        if (!project) {
          return null;
        }
        return transaction
          .select({
            id: records.id,
            data: records.data,
            createdAt: records.createdAt,
          })
          .from(records)
          .where(eq(records.projectId, projectId))
          .orderBy(desc(records.createdAt))
          .limit(100);
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              result ?? { error: "Project not found." },
            ),
          },
        ],
        isError: !result,
      };
    },
  );

  server.registerTool(
    "propose_record",
    {
      title: "Propose a record for approval",
      description:
        "Create a pending, validated record proposal for a human to review. This tool never writes a record. A human must approve it in AI Studio before the record is saved.",
      inputSchema: {
        projectId: z.string().uuid(),
        data: z.record(z.string(), z.unknown()),
      },
    },
    async ({ projectId, data }) => {
      const proposal = await proposeRecordAction(
        userId,
        projectId,
        data,
      );
      if (proposal.kind !== "created") {
        const message =
          proposal.kind === "missing"
            ? "Project not found."
            : proposal.kind === "limit"
              ? "This app has too many pending approvals."
              : "Record values do not match the app's current fields.";
        return {
          content: [{ type: "text", text: message }],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              status: "pending_approval",
              actionId: proposal.action.id,
              message:
                "A human must review this proposal in AI Studio before it is saved.",
            }),
          },
        ],
      };
    },
  );

  server.registerResource(
    "apps",
    "ai-studio://apps",
    {
      title: "Your AI Studio apps",
      description: "A private, read-only list of the apps available to this token.",
      mimeType: "application/json",
    },
    async (uri) => {
      const apps = await withUserContext(userId, async (transaction) =>
        transaction
          .select({ id: projects.id, name: projects.name })
          .from(projects)
          .orderBy(desc(projects.updatedAt))
          .limit(50),
      );
      return {
        contents: [
          { uri: uri.href, mimeType: "application/json", text: JSON.stringify(apps) },
        ],
      };
    },
  );

  server.registerResource(
    "pending-approvals",
    "ai-studio://approvals",
    {
      title: "Pending human approvals",
      description: "Actions waiting for a human to approve or reject them.",
      mimeType: "application/json",
    },
    async (uri) => {
      const pending = await withUserContext(userId, async (transaction) =>
        transaction
          .select({
            id: agentActions.id,
            projectId: agentActions.projectId,
            kind: agentActions.kind,
            payload: agentActions.payload,
            createdAt: agentActions.createdAt,
          })
          .from(agentActions)
          .where(eq(agentActions.status, "pending"))
          .orderBy(desc(agentActions.createdAt))
          .limit(50),
      );
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(pending),
          },
        ],
      };
    },
  );

  return server;
}

async function handle(request: Request) {
  const credential = await authenticate(request);
  if (!credential) {
    return Response.json(
      { error: "A valid AI Studio MCP token is required." },
      { status: 401, headers: { "www-authenticate": "Bearer" } },
    );
  }

  const server = await createServer(credential.userId);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 32_768,
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    console.error("MCP request failed.", error);
    await server.close();
    return Response.json(
      {
        jsonrpc: "2.0",
        error: { code: -32603, message: "AI Studio could not process this MCP request." },
        id: null,
      },
      { status: 500 },
    );
  }
}

export { handle as GET, handle as POST, handle as DELETE };
