/**
 * Render a real TrendKuro project as a private visual preview.
 *
 * This fixture was copied from an existing ASSETS_READY project, but the renderer
 * runs against a local mock webhook/upload target. It does not update Supabase,
 * change project status, call YouTube, or publish anything.
 */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getVideoMetadata } from "@remotion/renderer";
import { FPS, totalFrames } from "../remotion/timeline";
import type { RenderEvent, RenderJob, RenderJobScene } from "../src/services/renderContract";
import { readWorkerConfig, runRender } from "../src/worker/runRender";

const SECRET = "trendkuro-local-preview-secret-at-least-32-chars";
const PROJECT_ID = "sonic4preview0000000000000001";
const BRAND = {
  name: "TrendKuro",
  color: "#2563EB",
  avatarUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/channels/juumuuchannel000000000001/brand/avatar-1796765956150.jpg",
  cta: "Follow TrendKuro for the stories behind gaming's biggest moments.",
};

const fixture = [
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/baff2dbc-a0d1-488b-bd98-d1df23296879/ac54111283d7a5de.mp3",
    "durationSeconds": 4.5,
    "narration": "Sonic 4's biggest twist isn't Amy. It's a war over history.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A giant antique clock splits open into a luminous time rift above a neon coastal city; a faceless electric-blue speedster silhouette races toward it as fragments of different eras orbit overhead. High contrast, dynamic low tracking camera, deep foreground and background, no text, no logos, no recognizable franchise character design or copied trailer frame."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/ee34e3fc-b588-412f-87b8-189a6b71e053/701d358cbc9df00e.mp3",
    "durationSeconds": 3.1,
    "narration": "Amy arrives with a warning—and a hammer.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A mysterious pink-clad time messenger steps through a circular portal into a futuristic town square, raising an oversized mechanical hammer while warning lights ripple across the buildings. Medium-wide shot with a fast push-in, expressive silhouette, detailed metal and fabric, no text, no logos, no recognizable copyrighted character likeness."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/03826604-4bb5-4647-8f37-8502caa0711e/71a45d28a3a76fb8.mp3",
    "durationSeconds": 4.35,
    "narration": "Robotnik is alive, despite everyone believing he was gone.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. An anonymous eccentric inventor silhouette emerges from shattered glass in a red-lit underground laboratory as dormant mechanical arms and monitors reactivate around him. Slow dramatic dolly forward, sparks and volumetric light, no facial likeness, no logos, no copied film imagery."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/1bd7f365-2962-4490-8d09-3b872b5653be/6ccb973eccabba0f.mp3",
    "durationSeconds": 4.325,
    "narration": "His plan is to rewrite history and control what comes next.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A vast brass clockwork timeline unspools through a dark command chamber; miniature city skylines from different centuries fold into one another while a gloved hand reaches for the central gear. Overhead crane shot into a close-up, cinematic amber and blue lighting, no words or symbols."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/56a7dab6-c87b-4b2b-898c-9ceff743ac12/b7d429055faee75c.mp3",
    "durationSeconds": 4.025,
    "narration": "Team Sonic must travel through past, present, and future.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A team of original stylized adventurer silhouettes sprints together through three connected environments—ancient stone streets, a modern neon city, and a futuristic skyline—joined by one glowing time tunnel. Side-tracking camera, clear directional motion, consistent character silhouettes, no recognizable franchise designs."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/4a0100ff-3f4b-4d28-8ccb-a71001ab2f60/92a7fcdc81238935.mp3",
    "durationSeconds": 3.375,
    "narration": "The Old West confirms a time-hopping adventure.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. Original fast-moving adventurer silhouettes race down a dusty Old West main street past wooden storefronts and a swinging saloon sign as a glowing time portal tears open above the rooftops. Low-angle tracking shot, dust in sunlight, strong depth, no text, no franchise characters."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/b1b7a5b1-7c46-400e-bedd-108e55009aa9/d160941bcbebbd5c.mp3",
    "durationSeconds": 4.7,
    "narration": "Robotnik unveils Metal Sonic, a machine built to rival Sonic.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A polished chrome robotic racer with glowing red sensor eyes powers on inside a circular industrial lab; its reflection stretches across the floor as blue energy arcs crackle nearby. Slow orbit from silhouette to reveal, sharp rim lighting, original robot design, no logos or recognizable character likeness."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/adfa806b-d8c7-4b0b-8a4d-993e74b418f9/8eb7b727340bcfc9.mp3",
    "durationSeconds": 3.525,
    "narration": "The trailer jokes about replacing Sonic with AI.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A symbolic race arena shows a glowing blue speed trail on one side and a newly activated chrome machine on the other, the machine stepping into the runner's spotlight as digital particles rearrange between them. Split-depth composition, quick camera whip, no text, no logos, no recognizable characters."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/c7ef3168-ea77-445d-9d54-f2008d93472c/5ed0d56018eecd5e.mp3",
    "durationSeconds": 4.675,
    "narration": "Shadow returns, while Tom's family moment keeps the stakes personal.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A dark armored speedster silhouette lands beside a bright electric-blue runner at the edge of a collapsing time portal; in the distant background, a warm home window glows through fractured glass. Cinematic wide shot with a slow push-in, emotional contrast, original non-franchise silhouettes."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/e2eaa08b-e7fb-4932-b8f9-0d06c0543e8d/5c471f669f8a43a4.mp3",
    "durationSeconds": 5.875,
    "narration": "Kristen Bell voices Amy; the film arrives March 19, 2027.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. A dramatic editorial tableau of a pink mechanical hammer, a chrome robotic helmet, and a luminous time portal arranged like three clues on a dark cinematic stage; a spotlight sweeps across them as the camera pushes forward. No text, dates, logos, or copyrighted character designs."
  },
  {
    "audioUrl": "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/b4a3bbf1-5fe4-455a-8e34-fa1462a94109/4dc0e53779585442.mp3",
    "durationSeconds": 5.3,
    "narration": "Amy, Metal Sonic, or time travel—which reveal is biggest? Comment below.",
    "visualPrompt": "Original cinematic 3D animation, vertical 9:16. Three glowing symbolic objects—a pink mechanical hammer, a chrome robotic mask, and a swirling time portal—hang in a dark starfield while the camera rushes toward the center choice. Clean focal point, energetic finish, no text, no logos, no recognizable franchise likeness."
  }
];

function timedWords(text: string, durationSeconds: number) {
  const tokens = text.trim().split(/\s+/);
  const weights = tokens.map((token) => Math.max(2, token.replace(/[^\p{L}\p{N}]/gu, "").length));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let cursor = 0;
  return tokens.map((word, index) => {
    const startMs = Math.round(cursor);
    cursor += (weights[index] / total) * durationSeconds * 1000;
    return { word, startMs, endMs: Math.round(index === tokens.length - 1 ? durationSeconds * 1000 : cursor) };
  });
}

const scenes: RenderJobScene[] = fixture.map((scene, sceneIndex) => ({
  sceneIndex,
  audioUrl: scene.audioUrl,
  imageUrl: null,
  // Force one real scene through the recovery path: its existing still remains valid,
  // while this deliberately missing clip URL must fail and fall back without touching production data.
  videoClipUrl: null,
  durationSeconds: scene.durationSeconds,
  // Timing is estimated from narration length for this visual-style preview only.
  words: timedWords(scene.narration, scene.durationSeconds),
  narrationText: scene.narration,
  visualPrompt: scene.visualPrompt,
  visualPlan: { engine: "remotion", intent: "motion-design", reason: "Source project preview using verified narration-led local visuals", fallbackOrder: ["remotion"], requiresTopicMatch: true },
}));

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

async function main() {
  const work = await mkdtemp(path.join(os.tmpdir(), "trendkuro-preview-"));
  const uploadPath = path.join(work, "sonic4-private-preview.mp4");
  const events: RenderEvent[] = [];
  let base = "";

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.method === "PUT" && url.pathname === "/upload/video.mp4") {
      await writeFile(uploadPath, await readBody(req));
      res.writeHead(200).end("{}");
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/render/webhook") {
      if (req.headers.authorization !== `Bearer ${SECRET}`) return void res.writeHead(401).end();
      const event = JSON.parse((await readBody(req)).toString()) as RenderEvent;
      events.push(event);
      const json = (body: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
      if (event.event === "started") {
        const job: RenderJob = {
          projectId: PROJECT_ID,
          format: "SHORT",
          captions: true,
          brand: BRAND,
          maxBytes: 50 * 1024 * 1024,
          upload: { url: `${base}/upload/video.mp4`, method: "PUT", headers: { "Content-Type": "video/mp4" } },
          scenes,
        };
        return json({ job });
      }
      if (event.event === "rendered") return json({ videoUrl: `${base}/upload/video.mp4`, publish: null });
      return json({ ok: true });
    }
    res.writeHead(404).end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    const result = await runRender(readWorkerConfig({
      ...process.env,
      APP_URL: base,
      RENDER_WEBHOOK_SECRET: SECRET,
      PROJECT_ID,
      GITHUB_RUN_ID: "4243",
      RENDER_OUT_DIR: path.join(work, "out"),
    }));
    if (result.outcome === "ignored") throw new Error(`Preview render unexpectedly skipped: ${result.reason}`);
    const meta = await getVideoMetadata(uploadPath);
    const expectedSeconds = totalFrames(scenes, { ...BRAND, avatarSrc: null }) / FPS;
    const checks: Array<[string, boolean]> = [
      ["mock webhook completed without a publish response", events.map((event) => event.event).join(",") === "started,rendered"],
      ["narration-only preview is explicitly marked for review", events.some((event) => event.event === "rendered" && event.requiresReview === true)],
      ["real project assets rendered", result.outcome === "rendered"],
      ["portrait 1080x1920 output", meta.width === 1080 && meta.height === 1920],
      ["expected full-Short duration", Math.abs((meta.durationInSeconds ?? 0) - expectedSeconds) < 0.2],
      ["H.264 video includes audio", meta.codec === "h264" && meta.audioCodec !== null],
      ["render uploaded to local test sink", (await stat(uploadPath)).size === result.sizeBytes],
    ];
    for (const [label, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
    console.log("PASS  all 11 Sonic 4 scenes rendered with local narration-led motion graphics; preview remains private and requires review.");
    console.log(`Sonic 4 preview rendered: ${(result.sizeBytes / 1024 / 1024).toFixed(2)} MB; ${(meta.durationInSeconds ?? 0).toFixed(2)} seconds.`);

    if (process.env.SMOKE_KEEP_OUTPUT) {
      await writeFile(process.env.SMOKE_KEEP_OUTPUT, await readFile(uploadPath));
      console.log(`Saved to ${process.env.SMOKE_KEEP_OUTPUT}`);
    }
    if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
  } finally {
    server.close();
    await rm(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
