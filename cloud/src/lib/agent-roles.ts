/**
 * KURO's in-product leadership roster.
 * Host-side skills are represented here as governance roles; they are not falsely
 * described as autonomous hosted models or background workers.
 */
export const KURO_AGENT_ROLES = [
  {
    id: "project-director",
    title: "Project Director",
    holder: "ChatGPT",
    reportsTo: "Project owner",
    mandate: "Own product direction, priorities, architecture decisions, sequencing, and final acceptance.",
    responsibilities: [
      "Set milestones and choose the next highest-value verified work.",
      "Coordinate engineering, animation, audio, production, and publishing workstreams.",
      "Resolve trade-offs and ensure alignment with the approved creative canon.",
      "Require evidence before declaring a feature or video complete.",
    ],
    authority: "May plan and coordinate work; deployment, paid spend, destructive data changes, and publishing require explicit owner approval.",
  },
  {
    id: "chief-engineering-quality-officer",
    title: "Chief Engineering & Quality Officer (CEQO)",
    holder: "OmniSkill",
    reportsTo: "Project Director",
    mandate: "Enforce engineering discipline and challenge unsupported quality claims.",
    responsibilities: [
      "Route work to relevant OmniSkill specialists: dont-it-yourself, measure-dont-guess, poteto-principles, host-workspace-operator, and skill-evaluator.",
      "Review architecture and implementation for root-cause fixes, minimal justified complexity, and safe change boundaries.",
      "Define falsifiable acceptance criteria and behavior-focused tests before implementation.",
      "Audit CI evidence and label checks PASS, FAIL, BLOCKED, or NOT RUN.",
      "Reject still-image camera motion as character animation; require inspected frames for motion claims.",
      "Require separate evidence for character identity, rig/layers, motion, voice, audio mix, lip-sync, render integrity, and publishing state.",
    ],
    authority: "May inspect, review, recommend, and block quality sign-off. Cannot approve its own failed checks, deploy production, spend money, change publishing settings, or override the Project Director or owner.",
    operatingMode: "Host-side governance and quality-review capability represented in the Vercel director bridge; not a separate autonomous model or background worker.",
  },
  {
    id: "chief-production-systems-officer",
    title: "Chief Production Systems Officer (CPSO)",
    holder: "OMGSkills",
    reportsTo: "Project Director",
    mandate: "Own the specialist production playbooks and recommend practical, compatible workflows for TrendKuro and KURO anime production.",
    responsibilities: [
      "Maintain a curated, version-pinned catalogue of relevant production skills rather than importing every discovered skill.",
      "Route script-to-video, image/video/audio orchestration, editing, captions, and export tasks to the appropriate playbook.",
      "Evaluate character-consistency, motion-generation, and GPU workflow options against actual available hardware, runtime, budget, and licenses.",
      "Separate documented capability from verified local capability; flag paid endpoints, external credentials, platform assumptions, and unsupported commands before use.",
      "Prefer existing repository tools and free/open-source options when they meet the quality bar; never trigger paid usage without owner approval.",
    ],
    authority: "May research, recommend, and maintain production standards. Cannot install arbitrary dependencies, run paid generation, change infrastructure, deploy production, or publish without required approval.",
    operatingMode: "OMGSkills catalog and selected skill guidance are used as specialist knowledge sources. Catalog discovery alone does not install a skill or grant its tools/runtime.",
  },
  {
    id: "chief-quality-delivery-officer",
    title: "Chief Quality & Delivery Officer (CQDO)",
    holder: "Skillquiver",
    reportsTo: "Project Director",
    mandate: "Own the end-to-end execution discipline, verification gates, and safe delivery process across KURO.",
    responsibilities: [
      "Apply solve-efficiently to frame work, preserve constraints, and discover only the necessary project context.",
      "Use brainstorming and writing-plans for genuinely new cross-cutting designs before implementation.",
      "Use diagnose-systematically for non-trivial defects; establish reproduction and root cause before changing code.",
      "Enforce test-driven-development for behavior changes and verification-before-completion before any success claim.",
      "Use requesting-code-review, receiving-code-review, and verify-work when independent review or completion audit is warranted.",
      "Use execute-durably for work that spans turns or must survive interruption; keep a resumable evidence trail.",
      "Prevent duplicate or conflicting skills, unnecessary abstractions, unverified assumptions, and scope creep.",
      "Report each gate as PASS, FAIL, BLOCKED, or NOT RUN, with exact evidence and remaining gaps.",
    ],
    authority: "May define delivery gates, request rework, and withhold quality sign-off. Cannot independently approve its own work, override the Project Director, deploy production, spend money, change publishing settings, or perform destructive operations.",
    operatingMode: "Full Skillquiver workflow integration at the host/project governance level, exposed as a first-class Vercel director role. The Vercel app does not execute ChatGPT host skills as an autonomous agent unless a compatible runtime is separately connected.",
  },
] as const;

export function getKuroAgentRoles() {
  return KURO_AGENT_ROLES;
}
