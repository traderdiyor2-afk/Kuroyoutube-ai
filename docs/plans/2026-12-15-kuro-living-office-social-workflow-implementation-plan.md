# KURO Living Office Social Workflow Implementation Plan

> **For agentic workers:** Use the host's available task-by-task implementation workflow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a truthful, mobile-first anime studio office where persisted work events drive readable conversations, accepted handoffs, director oversight, and visible staff presence.

**Architecture:** Keep existing DirectorTask, VideoProject, ClipJob, and WorkerHeartbeat records as the source of truth. Add an append-only OfficeEvent persistence layer and authenticated read API; build UI from those events; then add narrowly scoped, approval-safe workflow transitions. Dialogue is generated only from persisted event facts and never controls execution.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Prisma 7, PostgreSQL/Supabase, Vitest, existing GitHub Actions CI and Render preview.

## Global Constraints

- Never fabricate work, staff activity, completion, evidence, dialogue, or handoffs.
- Role profiles remain ROLE_ONLY unless persisted records prove a real state.
- Preserve owner authentication and every existing approval gate.
- Auto-publish remains OFF. No YouTube publishing.
- No paid API/GPU, new subscription, production deployment, secret/OAuth change, destructive database action, or security-policy change without separate explicit approval.
- Do not expose credentials or secrets to browser code or dialogue context.
- Provider exhaustion must produce a factual WAITING/BLOCKED state with retry/backoff, never simulated progress.
- All mutations are server-side, validated, idempotent, and auditable.
- User-facing preview is not called ready until CI, typecheck, lint, build, and relevant end-to-end checks pass.
- Seeded demonstration fixtures must be clearly labelled TEST DATA and isolated from real production work.

---

### Task 1: Persisted office event contract and truthful event projection

**Files:**
- Create: `cloud/prisma/schema.prisma` model `OfficeEvent` (additive only; inspect current schema relations before editing).
- Create: `cloud/prisma/migrations/<timestamp>_office_event_log/migration.sql` (generated from the reviewed additive schema change).
- Create: `cloud/src/lib/office/events.ts` event types, projection helpers, and safe payload types.
- Create: `cloud/src/lib/office/events.test.ts`.
- Modify: `cloud/src/app/api/office/telemetry/route.ts` only if a shared projection is needed; retain its existing response fields and policy flags.
- Test: `cloud/src/lib/office/events.test.ts`.

**Interfaces:**
- Produces `OfficeEventType`, `OfficeEventInput`, `appendOfficeEvent(input): Promise<OfficeEvent>`, and `projectPersistedOfficeEvents(records)`.
- Event records carry `eventType`, nullable `taskId/projectId/clipId`, nullable actor/target role IDs, JSON payload/evidence, visibility, correlation ID, and immutable creation time.
- Existing telemetry remains the authority for task/project/clip/heartbeat state; event projection may not upgrade ROLE_ONLY without a matching persisted record.

- [ ] **Step 1: Add focused failing tests**

Test valid event serialization; nullable references; stable chronological ordering; unknown event type rejection; payload redaction of secret-like keys; and that an absent task completion record cannot produce a TASK_COMPLETED event or Working status.

- [ ] **Step 2: Verify the relevant failure**

Run: `cd cloud && npm test -- src/lib/office/events.test.ts`

Expected: tests fail because the office event contract and projection do not yet exist.

- [ ] **Step 3: Implement the minimum behavior**

Add the additive Prisma model and migration. Make event append-only at the application layer: no update/delete helper is exported. Validate event type and bounded JSON payload at the server boundary. Add a projection that maps only persisted task/project/clip/heartbeat records into truthful statuses. Keep schema changes additive; do not alter existing approval columns or defaults.

- [ ] **Step 4: Verify the focused pass**

Run: `cd cloud && npm test -- src/lib/office/events.test.ts`

Expected: all event contract and projection tests pass.

- [ ] **Step 5: Run affected integration checks**

Run: `cd cloud && npx prisma validate && npm run typecheck`

Expected: Prisma schema validates and TypeScript reports no errors.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add cloud/prisma/schema.prisma cloud/prisma/migrations cloud/src/lib/office/events.ts cloud/src/lib/office/events.test.ts
git commit -m "feat: add persisted office event model"
```

### Task 2: Authenticated event feed API and mobile office conversation UI

**Files:**
- Create: `cloud/src/app/api/office/events/route.ts`.
- Create: `cloud/src/lib/office/event-feed.ts` read/query mapping.
- Create: `cloud/src/components/office/office-event-feed.tsx`.
- Modify: `cloud/src/components/office/office-experience.tsx` to add event feed, conversation drawer, and factual empty/error states.
- Test: `cloud/src/app/api/office/events/route.test.ts` and `cloud/src/lib/office/event-feed.test.ts`.

**Interfaces:**
- GET `/api/office/events?cursor=<opaque>&limit=<bounded integer>` returns `{ events, nextCursor, generatedAt }`; event rows include speaker/role, timestamp, linked task/project IDs, event type, safe message text, and evidence summary when present.
- UI consumes the API response and shows compact bubbles only for persisted events; longer conversation is retained in the transcript panel.
- API uses the existing `isOperator()` authorization pattern from `cloud/src/app/api/office/telemetry/route.ts`.

- [ ] **Step 1: Add focused failing tests**

Cover unauthorized 401, empty event list, stable newest-first pagination without duplicates, linked evidence metadata, hidden/internal event filtering, and safe text rendering. UI tests cover narrow mobile width, empty state, loading/error state, and transcript access.

- [ ] **Step 2: Verify the relevant failure**

Run: `cd cloud && npm test -- src/app/api/office/events/route.test.ts src/lib/office/event-feed.test.ts`

Expected: tests fail because the event endpoint and feed are absent.

- [ ] **Step 3: Implement the minimum behavior**

Add authenticated read-only pagination. Return no secrets or raw internal payloads. Add an event feed and slide-up conversation panel with speaker, time, linked event/task, and “why shown” detail. Poll with the existing 15-second cadence or a slower backoff after failures; clean up timers on unmount. If no events exist, say there are no recorded office conversations yet. Do not invent ambient chatter.

- [ ] **Step 4: Verify the focused pass**

Run: `cd cloud && npm test -- src/app/api/office/events/route.test.ts src/lib/office/event-feed.test.ts`

Expected: all API and feed tests pass.

- [ ] **Step 5: Run affected integration checks**

Run: `cd cloud && npm run lint && npm run typecheck`

Expected: lint and typecheck pass with the existing office experience intact.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add cloud/src/app/api/office/events/route.ts cloud/src/lib/office/event-feed.ts cloud/src/lib/office/event-feed.test.ts cloud/src/app/api/office/events/route.test.ts cloud/src/components/office/office-event-feed.tsx cloud/src/components/office/office-experience.tsx
git commit -m "feat: show persisted office conversations"
```

### Task 3: Approval-safe handoff state machine and director controls

**Files:**
- Create: `cloud/src/lib/office/handoffs.ts`.
- Create: `cloud/src/lib/office/handoffs.test.ts`.
- Create: `cloud/src/app/api/office/handoffs/route.ts`.
- Create: `cloud/src/app/api/office/control/route.ts` for pause/mute settings only if a safe existing persistence location is confirmed; otherwise keep controls session-local and label them accordingly.
- Modify: `cloud/src/app/api/director/tasks/route.ts` only where a validated event must be appended after an existing state transition; preserve current approval-required defaults.
- Test: focused route tests for authorization, duplicate requests, and blocked transitions.

**Interfaces:**
- `proposeHandoff({ taskId, fromRoleId, toRoleId, idempotencyKey })` creates a proposal only for a persisted completed task and a configured next assignee.
- `acceptHandoff({ handoffEventId, idempotencyKey })` records acceptance once; blocked or duplicate transitions return explicit conflict responses.
- `pauseOfficeCoordinator()` and `setDialogueMuted(boolean)` must not mutate task approval or publishing settings.

- [ ] **Step 1: Add focused failing tests**

Test that pending/unapproved, running, failed, or nonexistent tasks cannot hand off; a completed task without a configured next assignee returns HANDOFF_BLOCKED; a valid receiver can accept once; repeated idempotency key does not duplicate; a second receiver cannot accept; unauthorized requests return 401; pausing prevents new coordinator claims but does not cancel existing tasks.

- [ ] **Step 2: Verify the relevant failure**

Run: `cd cloud && npm test -- src/lib/office/handoffs.test.ts`

Expected: tests fail because handoff transitions are not implemented.

- [ ] **Step 3: Implement the minimum behavior**

Use database transactions and unique idempotency keys to make proposal/acceptance atomic. Derive eligibility from persisted task status and explicit assignment/dependency configuration. Never infer a receiver from a role title. Preserve approvalRequired and approvedAt checks. If no safe durable pause store exists, provide a clearly labelled local pause control and do not claim cross-device persistence.

- [ ] **Step 4: Verify the focused pass**

Run: `cd cloud && npm test -- src/lib/office/handoffs.test.ts`

Expected: transition, duplicate, authorization, and blocked-state tests pass.

- [ ] **Step 5: Run affected integration checks**

Run: `cd cloud && npm test && npm run typecheck`

Expected: all unit tests and typecheck pass; existing task creation and approval behavior remains unchanged.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add cloud/src/lib/office/handoffs.ts cloud/src/lib/office/handoffs.test.ts cloud/src/app/api/office/handoffs/route.ts cloud/src/app/api/office/control/route.ts cloud/src/app/api/director/tasks/route.ts
git commit -m "feat: add approval-safe office handoffs"
```

### Task 4: Evidence-based dialogue, review, escalation, and complete preview verification

**Files:**
- Create: `cloud/src/lib/office/dialogue.ts` deterministic fact-to-message templates and optional provider adapter interface.
- Create: `cloud/src/lib/office/dialogue.test.ts`.
- Create: `cloud/src/lib/office/review-rules.ts` evidence-based praise/coaching/escalation rules.
- Create: `cloud/src/lib/office/review-rules.test.ts`.
- Modify: `cloud/src/components/office/office-experience.tsx` and `office-event-feed.tsx` for role-specific bubbles, director timeline, overdue/review/handoff queues, room-linked meeting notes, and reduced-motion behavior.
- Modify: existing CI workflow only if new focused tests are not already covered by `npm test`.
- Test: office workflow integration tests and existing cloud CI suite.

**Interfaces:**
- `renderOfficeMessage(event, roleBrief)` returns a short safe message only from an existing event; no event means no dialogue.
- `deriveReviewEvents({ task, checks, evidence, deadline })` emits praise/coaching/escalation candidates only when the corresponding evidence exists.
- Optional dialogue provider adapter may return wording only; it cannot change task state, approval, handoff, or event evidence.

- [ ] **Step 1: Add focused failing tests**

Cover completion bubble requiring persisted completion plus output evidence; praise requiring passed review evidence; coaching requiring missed SLA or blocked state; escalation naming failed check and recovery action; strategic/council praise attributed to KURO and department praise to the relevant director; provider unavailable/exhausted yields a factual system message; no private/sensitive data appears in dialogue; ambience is disabled by default.

- [ ] **Step 2: Verify the relevant failure**

Run: `cd cloud && npm test -- src/lib/office/dialogue.test.ts src/lib/office/review-rules.test.ts`

Expected: tests fail because dialogue and evidence rules are absent.

- [ ] **Step 3: Implement the minimum behavior**

Start with deterministic templates from persisted facts so the feature works without a paid model. Add a provider interface only for optional phrasing, with timeout, rate limit, retry/backoff, and factual fallback. Keep friendly teasing opt-in. Show conversation bubbles near staff only when their event links to the current room/character; transcript remains accessible. Add director queues and pause/mute controls. Seeded fixtures must display a TEST DATA label.

- [ ] **Step 4: Verify the focused pass**

Run: `cd cloud && npm test -- src/lib/office/dialogue.test.ts src/lib/office/review-rules.test.ts`

Expected: evidence and fallback tests pass.

- [ ] **Step 5: Run complete integration and preview checks**

Run: `cd cloud && npm run db:validate && npm run lint && npm run typecheck && npm test && npm run build`

Expected: all checks pass. Then run the repository's existing render/office smoke workflows and verify Android-width layout, auth boundaries, no simulated activity, approval gates unchanged, and auto-publish OFF. Only after these checks should a new preview deployment be requested; do not promote to production.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add cloud/src/lib/office cloud/src/components/office cloud/src/app/api/office cloud/src/app/api/director/tasks/route.ts
git commit -m "feat: complete evidence-driven living office"
```

---

## Unresolved externally observable decisions

- Durable cross-device pause/mute settings require confirmation of an existing safe owner-settings store; absent that, the initial control is session-local and labelled.
- Dialogue languages default to Uzbek for the owner-facing UI, while role dialogue may use Uzbek, Russian, or English according to existing role context; exact per-role language preference remains a later product setting.
- The initial release uses deterministic event-backed message templates. Any external model provider for dialogue requires a separate quota/permission review and is not required for the first preview.
- A new preview URL/deployment is created only after verification and only on the preview service; production promotion and YouTube publishing remain excluded.
