# KURO Living Headquarters Implementation Plan

> **For agentic workers:** Use the host's available task-by-task implementation workflow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an authenticated, mobile-first anime-studio headquarters with an interactive office floor view and director dashboard, showing the full role roster without inventing agent activity.

**Architecture:** Add a dedicated `/office` route inside the existing authenticated studio route group. A client-side OfficeExperience component owns view, floor, room, search, and selected-profile state; a typed static roster is derived from the existing role registry and explicitly labels profiles as role-only until a real execution source exists. Add one navigation entry without replacing the existing video dashboard.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Tailwind CSS 4, lucide-react, existing `requireOperator` studio layout.

## Global Constraints

- Android-first responsive layout; desktop remains supported.
- Visual direction: premium anime-studio aesthetic using lightweight CSS/SVG-like surfaces; no paid assets.
- Provide both free-roam floor navigation and director dashboard mode.
- Show all 20 staff roles and the project owner separately.
- Never imply a role profile is an autonomous agent or that work is happening without execution evidence.
- Initial profile state is `ROLE_ONLY`; no fake working, waiting, break, or meeting activity.
- No new dependencies, paid APIs, production deploy, production database changes, YouTube publishing, or auto-publish changes.
- Preserve the existing dashboard and authentication boundary.

---

### Task 1: Authenticated Office Experience

**Files:**
- Create: `cloud/src/app/(studio)/office/page.tsx`
- Create: `cloud/src/components/office/office-experience.tsx`
- Modify: `cloud/src/components/app-nav.tsx`

**Interfaces:**
- Consumes: `KURO_AGENT_ROLES` from `@/lib/agent-roles`.
- Produces: `OfficeExperience` client component and `/office` route.
- Each roster item exposes `id`, `name`, `role`, `department`, `reportsTo`, `mandate`, and `status: "ROLE_ONLY"`.

- [ ] Add the route under the existing `(studio)` group so `requireOperator` remains enforced by the parent layout.
- [ ] Build a roster adapter from the canonical role registry; exclude the project owner from staff and render the owner as a separate owner card.
- [ ] Implement floor selection, room selection, Free Roam/Director Mode switching, search, department filters, and profile inspection.
- [ ] Show role-only status with explicit copy: no connected worker/execution telemetry is currently available.
- [ ] Ensure mobile layout uses stacked cards and horizontally scrollable floor navigation; desktop uses a multi-column floor plan and roster.
- [ ] Add an Office navigation link while retaining existing navigation destinations.
- [ ] Verify TypeScript, lint, and tests; inspect the route and changed files before marking ready.

### Task 2: Verification and Preview Gate

**Files:**
- Review: `cloud/src/app/(studio)/office/page.tsx`
- Review: `cloud/src/components/office/office-experience.tsx`
- Review: `cloud/src/components/app-nav.tsx`

**Interfaces:**
- Consumes: authenticated `/office` route and the role registry.
- Produces: verified branch commit and preview deployment evidence.

- [ ] Run focused tests and repository typecheck/lint/build checks available in CI.
- [ ] Confirm all 20 staff roles render, project owner is separate, and all initial statuses are role-only.
- [ ] Confirm no publish, deploy, database, OAuth, or automation setting was changed.
- [ ] Inspect preview deployment status and share a preview URL only if a deployment is actually ready.
- [ ] Keep production untouched; report blocked checks explicitly.
