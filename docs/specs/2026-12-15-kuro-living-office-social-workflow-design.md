# KURO Living Office — Social Workflow Design

Date: 2026-12-15
Status: Proposed design approved by project owner for implementation planning
Branch: feature/minimalist-2d-storytelling

## Product intent
Turn the office preview into a believable, observable anime studio where real work events drive staff movement, dialogue, handoffs, praise, coaching, and escalation. The office must never present invented execution as real. The owner can observe conversations in compact speech bubbles and inspect a durable event feed.

## Recommended architecture: hybrid event-driven office
1. Work truth layer — persisted tasks, projects, clips, approvals, worker heartbeats, and verified outputs remain the source of truth. Role profiles alone never imply that an agent is executing.
2. Orchestration layer — an allowlisted coordinator assigns eligible work to capable agents/workers, tracks dependencies, and records handoffs. It may only start tasks that are explicitly approved or have approvalRequired=false. No approval gate is bypassed.
3. Office event layer — append-only events describe task assigned/started/progressed/completed/failed, handoff proposed/accepted, review requested, praise/coaching/escalation, and meeting notices. Events reference real task IDs and evidence where applicable.
4. Dialogue layer — role-specific agents generate short, natural Uzbek/Russian/English dialogue from event facts and role context. Dialogue is presentation, not authority: it cannot change task state, approve work, invent completion, or override policy. If no model is available, show a factual system notice rather than fabricated dialogue.
5. Presence & scene layer — UI derives staff location, pose, and bubble from current event/task. It uses truthful states: Working, Waiting, Review, Blocked, Idle, Role only. Movement is a visual representation of a recorded handoff/meeting, not proof of execution by itself.
6. Director console — owner sees live event stream, unread conversation count, task evidence, delayed work, failures, and approval requests. Owner can pause orchestration and mute dialogue.

## Interaction rules
- A completed task can nominate the next responsible person only when a dependency/assignment rule identifies that person. The receiving worker must accept or the coordinator records a blocked handoff.
- Example handoff: “Yuna, bu bosqich tayyor. Endi navbat senda.” / “Qabul qildim, Akira. Tekshiruvni boshlayman.” Display only after the corresponding persisted handoff event exists.
- Praise is triggered by verified quality/review evidence. Strategic or council-level work is praised by KURO in the council room; department work is praised by the relevant department director.
- Delay coaching is triggered by elapsed SLA or an explicit blocked state, not arbitrary timers. Light teasing such as “Sekinroq, toshbaqa — direktor holatni so‘rayapti” is opt-in in tone settings and must remain friendly. Staff explanations are captured as claims/reasons, not automatically accepted as facts.
- Failed or low-quality work is escalated to the accountable department director; council-owned work goes to the council. Reprimands cite concrete failed checks or missed milestones and include a recovery action. No humiliating or abusive language.
- Small talk is permitted only as clearly labelled ambience and must not imply real work, private knowledge, or unseen actions. Default ambience is low-frequency and can be disabled.
- Every bubble has a speaker, timestamp, event link, and optional “why am I seeing this?” details. Long dialogue collapses into the office event log.

## Event model (initial)
OfficeEvent records: id, eventType, taskId/projectId/clipId nullable, actorRoleId, targetRoleId nullable, payload JSON, evidence JSON nullable, createdAt, visibility, correlationId. Events are immutable; corrections are new events. The initial implementation may use an existing persistence store only if schema and retention behavior are confirmed; otherwise a dedicated Prisma model and migration are proposed for review.

Event types: TASK_ASSIGNED, TASK_STARTED, TASK_PROGRESS, TASK_COMPLETED, TASK_FAILED, HANDOFF_PROPOSED, HANDOFF_ACCEPTED, HANDOFF_BLOCKED, REVIEW_REQUESTED, REVIEW_PASSED, REVIEW_FAILED, PRAISE, COACHING, ESCALATION, MEETING_CALLED, MEETING_NOTE, AMBIENCE_DIALOGUE.

## UI design
- Speech bubbles appear beside the relevant character in the room and disappear into a transcript after a short display interval; they remain readable in the event feed.
- Bubbles are compact, non-overlapping, keyboard accessible, and mobile-first.
- A slide-up “Office conversations” panel groups by room, task, and staff member.
- Meeting room shows council messages and decisions with evidence links.
- Director mode includes event timeline, overdue queue, handoff queue, review queue, and agent/worker connectivity.
- Staff cards show current task, stage, last real event, result/error, elapsed time, responsible reviewer, and next handoff.
- Scene animation is subordinate to actual state and respects reduced-motion settings.

## Agent/plugin integrations
Use connected tools only where their schemas and permissions fit the specific work. Discover tool schemas before invoking. Prefer existing GitHub, Supabase, Render, Blender, and other connected integrations where relevant. External agents may propose content or research; KURO orchestration validates outputs before recording success. Never expose API keys to the browser. No paid API/GPU, new subscription, production deployment, YouTube publishing, secret/OAuth change, destructive database action, or security-policy change without separate explicit approval.

## Reliability, safety, and fallback
- Existing owner authentication remains required for office telemetry and event access.
- Read APIs are read-only; mutations are server-side and validated.
- Idempotency keys and atomic task claims prevent duplicate execution/handoffs.
- All tool calls have timeouts, retry/backoff, rate limits, and auditable errors.
- Model/provider exhaustion yields WAITING/BLOCKED with a factual explanation, never simulated progress.
- Auto-publish remains OFF; all external publishing remains behind explicit owner approval.
- The owner can pause the coordinator, disable ambience, and review all event history.
- Data minimization: dialogue context includes task facts and role briefs only, not secrets or unrelated personal data.

## Delivery sequence
1. Event contracts and tests; map existing persisted task/project/worker records into truthful office events.
2. Read-only event API and mobile-friendly event feed/bubble UI.
3. Handoff state machine with atomic transitions and tests.
4. Real worker/agent adapters for a small allowlisted set of actions, respecting approval gates and provider limits.
5. Review/evidence pipeline, praise/coaching/escalation rules.
6. Room presence, meeting scenes, animation polish, and final preview.
7. End-to-end verification with seeded test fixtures clearly labelled as test data; no production task or publishing side effects.

## Acceptance criteria
- No bubble claims completion without a persisted completion event and verifiable output/evidence.
- A handoff is visible only after a real accepted transition.
- Failed quality checks produce a specific escalation and recovery step.
- Praise is linked to verified review evidence.
- Delays are based on recorded deadlines/state, not fabricated timers.
- Every event is timestamped and inspectable; mobile layout works on a narrow Android screen.
- Owner pause/mute controls work.
- Authentication and approval gates remain intact; auto-publish remains OFF.
- CI tests, typecheck, lint, build, and relevant end-to-end tests pass before preview is called ready.