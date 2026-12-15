import { timingSafeEqual } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getKuroAgentRoles } from "@/lib/agent-roles";

export const dynamic = "force-dynamic";

const TaskSchema = z.object({
  action: z.enum(["research_topic", "create_video_draft", "generate_script", "inspect_project", "run_quality_check"]),
  payload: z.record(z.string(), z.unknown()).default({}),
  source: z.string().trim().min(1).max(40).default("chatgpt"),
});

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

function isAuthorized(request: Request): boolean {
  const expected = process.env.KURO_DIRECTOR_API_KEY;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

function response(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "MCP-Protocol-Version": "2025-03-26",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version",
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    },
  });
}

function rpcError(id: JsonRpcRequest["id"], code: number, message: string): Response {
  return response({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
}

async function listTasks(limitInput: unknown) {
  const limit = Math.min(50, Math.max(1, Number(limitInput) || 20));
  return prisma.directorTask.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true, source: true, action: true, payload: true, status: true,
      approvalRequired: true, approvedAt: true, startedAt: true,
      finishedAt: true, result: true, error: true, createdAt: true, updatedAt: true,
    },
  });
}

async function createTask(input: unknown) {
  const parsed = TaskSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid task arguments: " + parsed.error.message);
  return prisma.directorTask.create({
    data: {
      source: parsed.data.source,
      action: parsed.data.action,
      payload: parsed.data.payload as Prisma.InputJsonObject,
      status: "PENDING_APPROVAL",
      approvalRequired: true,
    },
    select: {
      id: true, source: true, action: true, payload: true,
      status: true, approvalRequired: true, createdAt: true,
    },
  });
}

/** Stateless Streamable HTTP MCP endpoint. All actions only read or queue approval-gated tasks. */
export async function POST(request: Request): Promise<Response> {
  if (!process.env.KURO_DIRECTOR_API_KEY) {
    return response({ error: "Director bridge is not configured." }, 503);
  }
  if (!isAuthorized(request)) return response({ error: "Unauthorized" }, 401);

  let message: JsonRpcRequest;
  try {
    message = await request.json() as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "Parse error");
  }
  if (message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return rpcError(message.id, -32600, "Invalid Request");
  }

  if (message.method === "notifications/initialized" || message.method.startsWith("notifications/")) {
    return new Response(null, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  if (message.method === "initialize") {
    return response({
      jsonrpc: "2.0",
      id: message.id ?? null,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "kuro-director", version: "1.0.0" },
        instructions: "KURO director bridge. ChatGPT is Project Director. OmniSkill is Chief Engineering & Quality Officer (CEQO), reporting to the Project Director and responsible for engineering governance, quality gates, and evidence-based sign-off. Use kuro_get_team_roles to inspect the roster. Creating a task only queues it as PENDING_APPROVAL; it never renders or publishes.",
      },
    });
  }

  if (message.method === "ping") {
    return response({ jsonrpc: "2.0", id: message.id ?? null, result: {} });
  }

  if (message.method === "tools/list") {
    return response({
      jsonrpc: "2.0",
      id: message.id ?? null,
      result: {
        tools: [
          {
            name: "kuro_list_tasks",
            description: "List recent KURO director tasks and their approval/execution status. Never returns API secrets.",
            inputSchema: {
              type: "object",
              properties: { limit: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
              additionalProperties: false,
            },
          },
          {
            name: "kuro_get_team_roles",
            description: "Read the KURO leadership roster and the delegated OmniSkill CEQO responsibilities and authority boundaries.",
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
          },
          {
            name: "kuro_create_task",
            description: "Queue a KURO task for explicit operator approval. This does not execute, render, upload, schedule, or publish anything.",
            inputSchema: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["research_topic", "create_video_draft", "generate_script", "inspect_project", "run_quality_check"] },
                payload: { type: "object", additionalProperties: true },
                source: { type: "string", minLength: 1, maxLength: 40, default: "chatgpt" },
              },
              required: ["action"],
              additionalProperties: false,
            },
          },
        ],
      },
    });
  }

  if (message.method === "tools/call") {
    const params = message.params ?? {};
    const name = params.name;
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    try {
      let result: unknown;
      if (name === "kuro_list_tasks") {
        result = { tasks: await listTasks(args.limit) };
      } else if (name === "kuro_get_team_roles") {
        result = { roles: getKuroAgentRoles() };
      } else if (name === "kuro_create_task") {
        result = {
          task: await createTask(args),
          note: "Saved as PENDING_APPROVAL. KURO must receive operator approval before execution.",
        };
      } else {
        return rpcError(message.id, -32602, "Unknown tool");
      }
      return response({
        jsonrpc: "2.0",
        id: message.id ?? null,
        result: { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result, isError: false },
      });
    } catch (error) {
      return response({
        jsonrpc: "2.0",
        id: message.id ?? null,
        result: { content: [{ type: "text", text: error instanceof Error ? error.message : "Tool failed" }], isError: true },
      });
    }
  }

  return rpcError(message.id, -32601, "Method not found");
}

export async function GET(): Promise<Response> {
  return response({ error: "This MCP endpoint uses stateless POST requests; SSE is not enabled." }, 405);
}

export async function OPTIONS(): Promise<Response> {
  return response(null, 204);
}
