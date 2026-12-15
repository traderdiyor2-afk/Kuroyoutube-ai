"use client";

import { useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, AudioLines, BookOpen, Boxes, Building2,
  ChevronRight, Clock3, Crown, Film, LayoutDashboard,
  Map, Monitor, Search, ShieldCheck, Sparkles, Users, WandSparkles, X,
} from "lucide-react";
import { KURO_AGENT_ROLES } from "@/lib/agent-roles";

const NAMES: Record<string, string> = {
  "project-director": "KURO",
  "chief-engineering-quality-officer": "Akira Mori",
  "chief-production-systems-officer": "Yuna Kisaragi",
  "chief-quality-delivery-officer": "Ren Takahashi",
  "chief-creative-continuity-officer": "Sora Kuroda",
  "chief-animation-and-character-systems-officer": "Daichi Arata",
  "chief-2d-and-explanatory-animation-officer": "Natsumi Akiyama",
  "chief-web-3d-animation-officer": "Shin Kazehara",
  "chief-ai-visual-pipeline-officer": "Toma Fujita",
  "chief-video-editing-and-finishing-officer": "Kaede Ishikawa",
  "chief-mobile-operations-officer": "Riku Hayama",
  "chief-story-preproduction-officer": "Haru Minazuki",
  "chief-2d-character-animation-officer": "Aoi Tachibana",
  "chief-audio-voice-director": "Kaito Shimizu",
  "chief-character-continuity-officer": "Mei Hoshino",
  "post-production-compositing-lead": "Eiji Nakamura",
  "youtube-growth-intelligence-lead": "Mika Aoyama",
  "editorial-research-rights-lead": "Takumi Endo",
  "asset-pipeline-engineering-lead": "Nozomi Fujimura",
  "specialist-skill-pool": "Specialist Skill Pool",
};

const DEPARTMENTS = [
  { id: "leadership", label: "Leadership", floor: 1, room: "Director suite", icon: Crown, ids: ["project-director", "chief-engineering-quality-officer", "chief-production-systems-officer", "chief-quality-delivery-officer"] },
  { id: "story", label: "Story & Design", floor: 1, room: "Story atelier", icon: BookOpen, ids: ["chief-story-preproduction-officer", "chief-creative-continuity-officer", "chief-character-continuity-officer"] },
  { id: "animation", label: "Animation Lab", floor: 2, room: "2D animation floor", icon: WandSparkles, ids: ["chief-2d-character-animation-officer", "chief-animation-and-character-systems-officer", "chief-2d-and-explanatory-animation-officer", "chief-web-3d-animation-officer"] },
  { id: "visual", label: "Visual & Audio", floor: 2, room: "Media lab", icon: AudioLines, ids: ["chief-ai-visual-pipeline-officer", "chief-audio-voice-director", "asset-pipeline-engineering-lead", "specialist-skill-pool"] },
  { id: "finishing", label: "Finishing", floor: 3, room: "Post-production", icon: Film, ids: ["chief-video-editing-and-finishing-officer", "post-production-compositing-lead"] },
  { id: "growth", label: "Growth & Research", floor: 3, room: "Strategy room", icon: Activity, ids: ["youtube-growth-intelligence-lead", "editorial-research-rights-lead", "chief-mobile-operations-officer"] },
] as const;

const FLOORS = [
  { id: 1, title: "First floor", subtitle: "Leadership · Story · Design", rooms: ["Director suite", "Story atelier", "Character design", "Reception & lounge"] },
  { id: 2, title: "Second floor", subtitle: "Animation · Visual · Audio", rooms: ["2D animation floor", "Media lab", "Audio booth", "Interactive lab"] },
  { id: 3, title: "Third floor", subtitle: "Finishing · Growth · Research", rooms: ["Post-production", "Strategy room", "Screening room", "Conference room"] },
] as const;

const STAFF = KURO_AGENT_ROLES.filter((role) => role.id !== "project-owner").map((role) => {
  const department = DEPARTMENTS.find((item) => (item.ids as readonly string[]).includes(role.id));
  return {
    id: role.id,
    name: NAMES[role.id] ?? role.holder,
    role: role.title,
    holder: role.holder,
    reportsTo: role.reportsTo,
    mandate: role.mandate,
    department: department?.label ?? "Studio",
    floor: department?.floor ?? 1,
    room: department?.room ?? "Main studio",
    status: "ROLE_ONLY" as const,
  };
});

const INITIALS = (name: string) => name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
const COLORS = ["from-violet-400 to-indigo-600", "from-cyan-400 to-blue-600", "from-rose-400 to-fuchsia-600", "from-amber-300 to-orange-600", "from-emerald-300 to-teal-600"];

export function OfficeExperience() {
  const [mode, setMode] = useState<"office" | "director">("office");
  const [floor, setFloor] = useState(1);
  const [room, setRoom] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>("project-director");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");

  const visibleStaff = useMemo(() => STAFF.filter((person) => {
    const matchesText = [person.name, person.role, person.department].join(" ").toLowerCase().includes(query.toLowerCase());
    const matchesDepartment = department === "all" || person.department === department;
    const matchesFloor = mode === "director" || person.floor === floor;
    const matchesRoom = mode === "director" || !room || person.room === room;
    return matchesText && matchesDepartment && matchesFloor && matchesRoom;
  }), [query, department, floor, room, mode]);
  const active = STAFF.find((person) => person.id === selected) ?? null;
  const currentFloor = FLOORS.find((item) => item.id === floor)!;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[2rem] border border-violet-300/15 bg-[radial-gradient(ellipse_at_80%_0%,rgba(139,92,246,.23),transparent_42%),linear-gradient(135deg,rgba(30,27,54,.96),rgba(12,15,29,.98))] p-5 shadow-2xl sm:p-8">
        <div className="absolute -right-10 -top-20 size-64 rounded-full border border-white/5" />
        <div className="absolute -right-1 top-5 size-44 rounded-full border border-white/5" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-1 text-[11px] font-semibold tracking-[.18em] text-violet-200">
              <Sparkles className="size-3.5" /> KURO ANIME STUDIOS
            </div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Living <span className="text-violet-300">Headquarters</span></h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">Ijodiy ishlab chiqarish markazi. Xonalarni aylan, jamoa tarkibini ko‘r va direktor panelidan boshqar.</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Metric value={String(STAFF.length)} label="Staff roles" />
            <Metric value="3" label="Floors" />
            <Metric value="0" label="Live workers" />
          </div>
        </div>
        <div className="relative mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex rounded-xl border border-white/10 bg-black/20 p-1">
            <ModeButton active={mode === "office"} onClick={() => { setMode("office"); setRoom(null); }} icon={<Map className="size-4" />}>Free Roam</ModeButton>
            <ModeButton active={mode === "director"} onClick={() => setMode("director")} icon={<LayoutDashboard className="size-4" />}>Director Mode</ModeButton>
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-slate-300"><span className="size-2 rounded-full bg-amber-300" /> Role registry connected · execution telemetry unavailable</div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(310px,.8fr)]">
        <section className="min-w-0 space-y-4">
          {mode === "office" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-violet-300">Explore the studio</p><h2 className="mt-1 text-2xl font-semibold">{currentFloor.title}</h2><p className="text-sm text-muted-foreground">{currentFloor.subtitle}</p></div>
                <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
                  {FLOORS.map((item) => <button key={item.id} onClick={() => { setFloor(item.id); setRoom(null); }} className={`rounded-lg px-3 py-2 text-xs font-medium transition ${floor === item.id ? "bg-violet-500 text-white shadow-lg shadow-violet-950/50" : "text-slate-400 hover:text-white"}`}>F{item.id}</button>)}
                </div>
              </div>
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#101626] p-3 sm:p-5">
                <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(rgba(167,139,250,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(167,139,250,.08) 1px,transparent 1px)", backgroundSize: "28px 28px" }} />
                <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {currentFloor.rooms.map((item, index) => {
                    const people = STAFF.filter((person) => person.floor === floor && person.room === item);
                    const Icon = index === 0 ? Building2 : index === 1 ? BookOpen : index === 2 ? Boxes : Monitor;
                    return <button key={item} onClick={() => setRoom(room === item ? null : item)} className={`group min-h-32 rounded-2xl border p-3 text-left transition-all sm:min-h-40 ${room === item ? "border-violet-300/70 bg-violet-500/15 shadow-[0_0_30px_rgba(139,92,246,.13)]" : "border-white/10 bg-gradient-to-br from-white/[0.07] to-white/[0.015] hover:border-violet-300/30"}`}>
                      <div className="flex items-start justify-between"><span className="grid size-9 place-items-center rounded-xl bg-violet-300/10 text-violet-200"><Icon className="size-4" /></span><ChevronRight className="size-4 text-slate-600 transition group-hover:translate-x-1" /></div>
                      <RoomScene room={item} people={people} /><p className="mt-3 text-sm font-semibold">{item}</p><p className="mt-1 text-xs text-slate-400">{people.length} profiles · open room</p>
                    </button>;
                  })}
                </div>
                <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-slate-400"><span>Studio floor map · conceptual 2D navigation</span><span>Tanlang: xona → xodim → profil</span></div>
              </div>
            </>
          ) : (
            <DirectorPanel onSelect={(id) => { setSelected(id); setMode("office"); setFloor(STAFF.find((person) => person.id === id)?.floor ?? 1); setRoom(null); }} />
          )}

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-violet-300">{mode === "director" ? "Company directory" : room ?? "People on this floor"}</p><h2 className="mt-1 text-xl font-semibold">{visibleStaff.length} profiles</h2></div>
            <div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or role..." className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-3 text-sm outline-none transition focus:border-violet-400/50" /></div>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <FilterChip active={department === "all"} onClick={() => setDepartment("all")}>All teams</FilterChip>
            {DEPARTMENTS.map((item) => <FilterChip key={item.id} active={department === item.label} onClick={() => setDepartment(item.label)}>{item.label}</FilterChip>)}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {visibleStaff.map((person, index) => <button key={person.id} onClick={() => setSelected(person.id)} className={`flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition ${selected === person.id ? "border-violet-300/50 bg-violet-400/[0.09]" : "border-white/10 bg-white/[0.025] hover:bg-white/[0.05]"}`}>
              <CharacterFigure id={person.id} name={person.name} size="card" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{person.name}</span><span className="block truncate text-xs text-slate-400">{person.role}</span><span className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-300"><span className="size-1.5 rounded-full bg-amber-300" /> Role only</span></span>
              <ChevronRight className="size-4 shrink-0 text-slate-500" />
            </button>)}
            {visibleStaff.length === 0 && <div className="col-span-full rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">Hech qanday profil topilmadi. Qidiruv yoki filtrni o‘zgartir.</div>}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#201d38] to-[#111827] p-5">
            <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[.18em] text-violet-300">Personnel file</p><ShieldCheck className="size-4 text-violet-300" /></div>
            {active ? <div className="mt-5">
              <CharacterFigure id={active.id} name={active.name} size="large" />
              <h3 className="mt-4 text-2xl font-semibold">{active.name}</h3><p className="mt-1 text-sm text-violet-200">{active.role}</p>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.07] px-3 py-2 text-xs text-amber-200"><Clock3 className="size-4" /> ROLE ONLY · not an executing agent</div>
              <p className="mt-4 text-sm leading-6 text-slate-300">{active.mandate}</p>
              <dl className="mt-5 space-y-3 border-t border-white/10 pt-4 text-xs"><div><dt className="text-slate-500">Department</dt><dd className="mt-1 text-slate-200">{active.department}</dd></div><div><dt className="text-slate-500">Reports to</dt><dd className="mt-1 text-slate-200">{active.reportsTo}</dd></div><div><dt className="text-slate-500">Skill / system</dt><dd className="mt-1 text-slate-200">{active.holder}</dd></div></dl>
              <button onClick={() => setMode("director")} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-400">Open director overview <ArrowUpRight className="size-4" /></button>
            </div> : <p className="mt-5 text-sm text-slate-400">Xodim profilini tanlang.</p>}
          </section>
          <section className="rounded-3xl border border-white/10 bg-white/[0.025] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4 text-violet-300" /> Project ownership</div>
            <div className="mt-4 flex items-center gap-3"><CharacterFigure id="project-owner" name="Project Owner" size="card" /><div><p className="text-sm font-semibold">Project Owner</p><p className="text-xs text-slate-400">Final approval authority · You</p></div><Crown className="ml-auto size-4 text-amber-300" /></div>
            <p className="mt-3 text-xs leading-5 text-slate-400">To‘lov, production deploy, xavfsizlikka oid o‘zgarishlar va YouTube nashri egasining aniq tasdig‘ini talab qiladi.</p>
          </section>
          <section className="rounded-3xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-slate-400">Operational truth</p>
            <p className="mt-3 text-sm leading-6 text-slate-300">Hozirgi tizimda bu xodimlar — lavozim va skill profillari. Jonli worker telemetry yoki vazifa bajarish hodisalari ulanmaguncha hech kimni “ishlayapti” deb ko‘rsatmaymiz.</p>
          </section>
        </aside>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-slate-500"><span>KURO Studio OS · Office preview</span><span>{STAFF.length} staff roles · owner approval protected</span></footer>
    </div>
  );
}

function CharacterFigure({ id, name, size = "card" }: { id: string; name: string; size?: "tiny" | "card" | "large" }) {
  const idx = Math.max(0, STAFF.findIndex((p) => p.id === id));
  const palette = [
    ["#f2c5a5", "#202334", "#6f58a8"], ["#e6b38f", "#30231f", "#28728a"],
    ["#f4cfb2", "#4b2737", "#9b4777"], ["#d9a783", "#171b28", "#9b713b"],
    ["#efc29e", "#493b2d", "#347a68"],
  ][idx % 5];
  const [skin, hair, coat] = palette;
  const longHair = /yuna|sora|natsumi|aoi|kaede|mei|mika|nozomi/i.test(name);
  const dims = size === "large" ? "h-28 w-24" : size === "tiny" ? "h-9 w-8" : "h-14 w-12";
  return <span title={name} className={`relative inline-flex ${dims} shrink-0 items-end justify-center overflow-hidden rounded-xl border border-white/15 bg-gradient-to-b from-[#393653] to-[#171d31] shadow-lg`}>
    <svg viewBox="0 0 80 96" className="h-full w-full" role="img" aria-label={name}>
      <ellipse cx="40" cy="93" rx="27" ry="4" fill="#080d18" opacity=".6" />
      {longHair && <path d="M18 26 Q8 54 18 82 L27 71 L24 42 M62 26 Q72 54 62 82 L53 71 L56 42" fill={hair}/>}
      <path d="M10 96 Q13 68 31 65 L49 65 Q67 68 70 96" fill={coat}/>
      <path d="M31 65 L40 80 L49 65" fill="#f3eee9" opacity=".9"/>
      <path d="M26 31 Q25 12 40 12 Q56 12 55 31 L53 53 Q50 65 40 66 Q29 64 26 52Z" fill={skin}/>
      <path d="M23 38 Q17 7 41 7 Q64 8 57 38 L53 28 Q44 32 35 25 Q29 33 23 38Z" fill={hair}/>
      {id === "project-director" && <path d="M47 13 Q56 20 53 34" stroke="#c7cbd4" strokeWidth="3" fill="none"/>}
      <path d="M31 43 Q35 40 38 43 M43 43 Q47 40 50 43" stroke="#342b31" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
      <path d="M36 54 Q40 57 44 54" stroke="#9d5e59" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
      <path d="M29 70 L40 84 L51 70" fill="none" stroke="#ffffff" strokeOpacity=".35" strokeWidth="2"/>
    </svg>
  </span>;
}

function RoomScene({ room, people }: { room: string; people: typeof STAFF }) {
  const lounge = /lounge|reception|break|dam/i.test(room);
  const studio = /animation|media|audio|lab/i.test(room);
  const shown = people.length ? people.slice(0, 3) : [];
  return <div className="relative mt-3 h-[86px] overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b from-[#343958] via-[#222a43] to-[#151b2d]">
    <div className="absolute inset-x-0 top-0 h-7 bg-white/[0.035]"/>
    <div className="absolute left-3 top-2 h-5 w-8 rounded border border-cyan-200/20 bg-cyan-200/10 shadow-[0_0_14px_rgba(103,232,249,.12)]"/>
    <div className="absolute right-3 top-2 h-5 w-8 rounded border border-violet-200/20 bg-violet-200/10"/>
    {lounge ? <>
      <div className="absolute bottom-3 left-1/2 h-4 w-24 -translate-x-1/2 rounded-full border border-amber-100/20 bg-amber-200/20"/>
      <div className="absolute bottom-1 left-[18%] h-5 w-8 rounded-t-lg bg-rose-400/50"/>
      <div className="absolute bottom-1 right-[18%] h-5 w-8 rounded-t-lg bg-rose-400/50"/>
    </> : <>
      {[14, 43, 72].map((left) => <div key={left} className="absolute bottom-2 h-7 w-10 rounded-t-md border border-white/10 bg-[#9278bd]/30" style={{left: left+"%"}}><div className="absolute -top-4 left-2 h-3 w-6 rounded-sm border border-cyan-200/30 bg-cyan-200/25"/></div>)}
    </>}
    {shown.map((person, i) => <span key={person.id} className="absolute bottom-1 z-10" style={{left: (20+i*29)+"%"}}><CharacterFigure id={person.id} name={person.name} size="tiny"/></span>)}
    {!shown.length && <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-slate-400">Room ready · no assigned profiles</span>}
    <span className="absolute bottom-1 right-2 rounded bg-black/35 px-1.5 py-0.5 text-[8px] uppercase tracking-wider text-slate-300">{lounge ? "Rest area" : studio ? "Creative lab" : "Work room"}</span>
  </div>;
}

function Metric({ value, label }: { value: string; label: string }) {
  return <div className="min-w-20 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-center"><p className="text-xl font-semibold tabular-nums text-white">{value}</p><p className="text-[10px] text-slate-400">{label}</p></div>;
}
function ModeButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${active ? "bg-violet-500 text-white" : "text-slate-400 hover:text-white"}`}>{icon}{children}</button>;
}
function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs transition ${active ? "border-violet-300/40 bg-violet-400/15 text-violet-200" : "border-white/10 text-slate-400 hover:text-white"}`}>{children}</button>;
}
function DirectorPanel({ onSelect }: { onSelect: (id: string) => void }) {
  const departmentCounts = DEPARTMENTS.map((item) => ({ ...item, count: STAFF.filter((person) => (item.ids as readonly string[]).includes(person.id)).length }));
  return <section className="rounded-3xl border border-white/10 bg-[#111827] p-4 sm:p-5">
    <div className="flex items-center gap-2"><LayoutDashboard className="size-5 text-violet-300" /><div><h2 className="text-xl font-semibold">Director overview</h2><p className="text-xs text-slate-400">Company structure and staffing registry</p></div></div>
    <div className="mt-5 grid gap-2 sm:grid-cols-3">{departmentCounts.map((item) => { const Icon = item.icon; return <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3"><Icon className="size-4 text-violet-300" /><p className="mt-3 text-sm font-semibold">{item.label}</p><p className="text-xs text-slate-400">{item.count} profiles</p></div>; })}</div>
    <div className="mt-5 rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-4"><div className="flex items-center gap-2 text-sm font-semibold text-amber-200"><ShieldCheck className="size-4" /> Honest status reporting</div><p className="mt-2 text-xs leading-5 text-slate-300">20 ta lavozim ro‘yxatda. Hozircha real agent ijrosi yoki jonli telemetry tasdiqlanmagan; shu sababli barcha profillar ROLE ONLY holatida.</p></div>
    <div className="mt-5 space-y-1">{STAFF.map((person) => <button key={person.id} onClick={() => onSelect(person.id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/[0.05]"><CharacterFigure id={person.id} name={person.name} size="tiny" /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{person.name}</span><span className="block truncate text-[10px] text-slate-500">{person.role}</span></span><span className="text-[10px] text-amber-300">ROLE ONLY</span><ChevronRight className="size-3 text-slate-500" /></button>)}</div>
  </section>;
}
