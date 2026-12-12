# ChatGPT ↔ KURO Director Bridge

The director bridge exposes a private task inbox and a stateless Streamable HTTP MCP endpoint.

## Configure

Set `KURO_DIRECTOR_API_KEY` as a server-only Vercel environment variable for Production and Preview. Use a long random secret; never put it in browser code, Git, chat, or a public URL.

## MCP connection

Connect a remote MCP server at:

`https://kuroyoutube-ai.vercel.app/api/mcp`

Authenticate with HTTP Bearer authentication using the `KURO_DIRECTOR_API_KEY` value. The endpoint supports MCP initialization, tool discovery, and tool calls over JSON-RPC POST. Server-sent events are not enabled.

Available tools:
- `kuro_list_tasks` — list recent tasks and their status.
- `kuro_create_task` — create an approval-gated task.

Every created task is `PENDING_APPROVAL`. This bridge does not execute rendering, upload, schedule, or publish actions. A separate KURO worker and explicit approval workflow are required for execution.

## REST API

- `GET /api/director/tasks?limit=20` — list recent tasks.
- `POST /api/director/tasks` — create a task.

Both require `Authorization: Bearer <KURO_DIRECTOR_API_KEY>`.

Example body:
```json
{
  "source": "chatgpt",
  "action": "create_video_draft",
  "payload": { "channel": "TrendKuro", "format": "SHORT", "topic": "Example topic" }
}
```

Allowed actions: `research_topic`, `create_video_draft`, `generate_script`, `inspect_project`, `run_quality_check`.
