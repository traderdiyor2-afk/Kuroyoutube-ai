# ChatGPT ↔ KURO Director Bridge

The first bridge milestone adds a private task inbox to KURO.

## Configure
Set `KURO_DIRECTOR_API_KEY` as a server-only Vercel environment variable (Production and Preview as needed). Generate a long random secret; never put it in browser code, Git, chat, or a public URL.

## API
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

Every task is created as `PENDING_APPROVAL`. This bridge does not execute rendering, upload, schedule, or publish actions. A separate KURO worker and explicit approval workflow are required for execution.
