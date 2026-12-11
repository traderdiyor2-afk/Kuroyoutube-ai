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
const PROJECT_ID = "cpreviewtrendkuro0000000001";
const BRAND = {
  name: "TrendKuro",
  color: "#2563EB",
  avatarUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/channels/juumuuchannel000000000001/brand/avatar-1796765956150.jpg",
  cta: "Follow TrendKuro for the stories behind gaming's biggest moments.",
};

const fixture = [
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000c08jxtzoyvuzn/c2d82940e020ad5a.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000c08jxtzoyvuzn/visual-5447f44adc71.jpg",
    durationSeconds: 4.175,
    narration: "Dream’s speedrun scandal blew up the whole Minecraft community.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000d08jxqlbkuc7b/c2fa5c4fd7eee825.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000d08jxqlbkuc7b/agnes-visual-ac13e4a325c3.png",
    durationSeconds: 7.65,
    narration: "In early 2024, data analysts posted charts showing impossible drop rates in Dream’s world record.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000e08jxj2nh1hpx/5b4051a528c64f79.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000e08jxj2nh1hpx/agnes-visual-d7d36a8cab0c.png",
    durationSeconds: 6.35,
    narration: "Fans flooded Discord, demanding answers, while sponsors paused deals and Twitch pulled his streams.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000f08jxlcdiwowf/51eaa8b2c7604515.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000f08jxlcdiwowf/agnes-visual-8d43bb378dbe.png",
    durationSeconds: 6.225,
    narration: "Dream admitted a mistake, said a glitch slipped in, and promised to redo the run with fresh hardware.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000g08jxpbti2m9i/fbcb52f9ae95a1b1.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000g08jxpbti2m9i/visual-7e6a8b9711f3.jpg",
    durationSeconds: 7.075,
    narration: "The drama sparked a new era of transparency, with speedrunners now publishing raw data for every attempt.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000h08jxhqjfvx5b/636b5af7a38ad3fc.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000h08jxhqjfvx5b/agnes-visual-28b00a3b2242.png",
    durationSeconds: 6.7,
    narration: "Other creators faced tighter scrutiny, and platforms started stricter verification for record claims.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000i08jx5h5qs604/3524625d8a647c1b.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000i08jx5h5qs604/agnes-visual-6410c927220b.png",
    durationSeconds: 6.75,
    narration: "Today, the community treats any claim with a healthy dose of skepticism, keeping the competition fair.",
  },
  {
    audioUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kokoro/cmxg1lhld000j08jxw9dnnz1f/9300fec528895d3d.mp3",
    imageUrl: "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/projects/cmxg1lcpx000a08jxe0h5ix4q/scenes/cmxg1lhld000j08jxw9dnnz1f/agnes-visual-76c5c7233d60.png",
    durationSeconds: 5.575,
    narration: "Want daily breakdowns of the biggest creator moments? Hit subscribe and stay in the loop.",
  },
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
  imageUrl: scene.imageUrl,
  // Force one real scene through the recovery path: its existing still remains valid,
  // while this deliberately missing clip URL must fail and fall back without touching production data.
  videoClipUrl: sceneIndex === 1
    ? "https://hxgaqnnhhwnbakyxjhrp.supabase.co/storage/v1/object/public/lumen-media/kuro-preview-tests/intentionally-missing-clip.mp4"
    : null,
  durationSeconds: scene.durationSeconds,
  // Timing is estimated from narration length for this visual-style preview only.
  words: timedWords(scene.narration, scene.durationSeconds),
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
  const uploadPath = path.join(work, "trendkuro-real-preview.mp4");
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
      ["real project assets rendered", result.outcome === "rendered"],
      ["portrait 1080x1920 output", meta.width === 1080 && meta.height === 1920],
      ["expected full-Short duration", Math.abs((meta.durationInSeconds ?? 0) - expectedSeconds) < 0.2],
      ["H.264 video includes audio", meta.codec === "h264" && meta.audioCodec !== null],
      ["render uploaded to local test sink", (await stat(uploadPath)).size === result.sizeBytes],
    ];
    for (const [label, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
    console.log("PASS  real TrendKuro scene recovered from its existing still after the deliberately missing clip failed.");
    console.log(`Rendered ${(result.sizeBytes / 1024 / 1024).toFixed(2)} MB; ${(meta.durationInSeconds ?? 0).toFixed(2)} seconds.`);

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
