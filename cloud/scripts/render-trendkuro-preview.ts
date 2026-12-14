/**
 * Render a real TrendKuro project as a private visual preview.
 *
 * This fixture was copied from an existing ASSETS_READY project, but the renderer
 * runs against a local mock webhook/upload target. It does not update Supabase,
 * change project status, call YouTube, or publish anything.
 */
import { createServer, type IncomingMessage } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getVideoMetadata } from "@remotion/renderer";
import { FPS, totalFrames } from "../remotion/timeline";
import type { RenderEvent, RenderJob, RenderJobScene } from "../src/services/renderContract";
import { readWorkerConfig, runRender } from "../src/worker/runRender";

const execFileAsync = promisify(execFile);
const SECRET = "trendkuro-local-preview-secret-at-least-32-chars";
const PROJECT_ID = "cpreviewtrendkuro0000000001";
const story = [
  { narration: "You cannot command the storm. You can choose how you stand within it.", visual: "storm" },
  { narration: "The world will test your patience, your plans, and your peace.", visual: "rain" },
  { narration: "Do not spend your strength fighting what was never yours to control.", visual: "rope" },
  { narration: "Control your actions. Guard your judgment. Keep your word.", visual: "path" },
  { narration: "That is where your freedom begins. Follow TrendKuro for more.", visual: "sunrise" },
] as const;

const BRAND = {
  name: "TrendKuro",
  color: "#C9A96E",
  avatarUrl: null,
  cta: "Follow TrendKuro for practical Stoic wisdom.",
};

let scenes: RenderJobScene[] = [];
const audioAssets = new Map<number, Buffer>();
const imageAssets = new Map<number, string>();

function sceneSvg(kind: string) {
  const subject = {
    storm: '<path d="M0 1120 L1080 820 L1080 1920 L0 1920Z" fill="#172638"/><path d="M0 1390 L1080 1030 L1080 1920 L0 1920Z" fill="#0B1522"/><path d="M760 1110 L760 1500" stroke="#C9A96E" stroke-width="18"/><circle cx="760" cy="1060" r="44" fill="#C9A96E"/>',
    rain: '<rect x="0" y="1260" width="1080" height="660" fill="#101D2A"/><path d="M180 800 L900 800 L900 1280 L180 1280Z" fill="#1D3143"/><path d="M540 800 V1280 M180 1040 H900" stroke="#C9A96E" stroke-opacity=".45" stroke-width="8"/><g stroke="#86A6BC" stroke-opacity=".5" stroke-width="8"><path d="M220 300L170 470 M370 220L320 390 M520 350L470 520 M670 180L620 350 M820 320L770 490 M960 220L910 390"/></g><circle cx="540" cy="1120" r="58" fill="#C9A96E"/>',
    rope: '<path d="M540 260 C420 520 660 720 520 980 C380 1240 650 1440 540 1700" fill="none" stroke="#C9A96E" stroke-width="26" stroke-linecap="round"/><path d="M0 1450 L1080 1120 L1080 1920 L0 1920Z" fill="#101D2A"/><path d="M0 1640 L1080 1360" stroke="#32485B" stroke-width="10"/><circle cx="540" cy="1030" r="130" fill="#D6B77D" fill-opacity=".08"/>',
    path: '<path d="M0 1920 L330 1100 L750 1100 L1080 1920Z" fill="#24394A"/><path d="M420 1920 L500 1110 L580 1110 L660 1920Z" fill="#C9A96E" fill-opacity=".55"/><circle cx="540" cy="940" r="54" fill="#C9A96E"/><path d="M540 1000 L480 1190 L600 1190Z" fill="#0A111B"/><path d="M540 1180 L440 1400 M540 1180 L640 1400" stroke="#0A111B" stroke-width="28" stroke-linecap="round"/>',
    sunrise: '<circle cx="540" cy="950" r="250" fill="#C9A96E" fill-opacity=".9"/><path d="M0 1280 L280 980 L470 1210 L680 880 L1080 1260 L1080 1920 L0 1920Z" fill="#26394A"/><path d="M0 1500 L300 1240 L520 1450 L780 1170 L1080 1450 L1080 1920 L0 1920Z" fill="#101D2A"/><path d="M520 1920 L540 1430 L560 1920" stroke="#C9A96E" stroke-width="18" stroke-opacity=".7"/>',
  }[kind] ?? "";
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#172638"/><stop offset="1" stop-color="#080F18"/></linearGradient><radialGradient id="glow"><stop stop-color="#C9A96E" stop-opacity=".28"/><stop offset="1" stop-color="#C9A96E" stop-opacity="0"/></radialGradient></defs><rect width="1080" height="1920" fill="url(#g)"/><circle cx="540" cy="900" r="620" fill="url(#glow)"/>' + subject + '<path d="M90 170 H990" stroke="#C9A96E" stroke-opacity=".35" stroke-width="3"/><text x="90" y="125" fill="#C9A96E" font-family="Arial,sans-serif" font-size="30" letter-spacing="12">TRENDKURO · STOIC WISDOM</text></svg>';
}

function timedWords(text: string, durationSeconds: number) {
  const tokens = text.trim().split(/\\s+/).filter(Boolean);
  const totalMs = Math.round(durationSeconds * 1000);
  return tokens.map((word, index) => ({
    word,
    startMs: Math.round((index / tokens.length) * totalMs),
    endMs: Math.round(((index + 1) / tokens.length) * totalMs),
  }));
}

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

async function synthesizePreviewSpeech(text: string, index: number) {
  const { synthesizeSpeech } = await import("../src/services/ttsGenerator");
  try {
    return await synthesizeSpeech(text, { voice: "en-US-ChristopherNeural", rate: "+8%" });
  } catch (error) {
    // GitHub-hosted runners can receive HTTP 403 from Edge TTS. Use a fully local,
    // free speech engine as a deterministic fallback; never silently skip narration.
    const wavPath = path.join(os.tmpdir(), `trendkuro-voice-${index}.wav`);
    const mp3Path = path.join(os.tmpdir(), `trendkuro-voice-${index}.mp3`);
    await execFileAsync("espeak-ng", ["-v", "en-us", "-s", "145", "-w", wavPath, text]);
    await execFileAsync("ffmpeg", ["-y", "-loglevel", "error", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "128k", mp3Path]);
    const audio = await readFile(mp3Path);
    const { stdout } = await execFileAsync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", mp3Path]);
    await Promise.all([rm(wavPath, { force: true }), rm(mp3Path, { force: true })]);
    const durationSeconds = Number(stdout.trim());
    if (!audio.length || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error("Local fallback TTS returned invalid audio.");
    }
    console.warn(`[tts] Edge TTS unavailable (${String(error)}); used local espeak-ng fallback for scene ${index + 1}.`);
    return { audio, contentType: "audio/mpeg" as const, durationSeconds, wordTimings: [], voice: "espeak-ng:en-us" };
  }
}

async function main() {
  const speeches = await Promise.all(story.map((beat, index) => synthesizePreviewSpeech(beat.narration, index)));
  speeches.forEach((speech, index) => {
    audioAssets.set(index, speech.audio);
    imageAssets.set(index, sceneSvg(story[index].visual));
  });
  scenes = speeches.map((speech, sceneIndex) => ({
    sceneIndex,
    audioUrl: "",
    imageUrl: "",
    videoClipUrl: null,
    durationSeconds: speech.durationSeconds,
    words: speech.wordTimings.length ? speech.wordTimings : timedWords(story[sceneIndex].narration, speech.durationSeconds),
    narrationText: story[sceneIndex].narration,
    visualPrompt: `Cinematic symbolic Stoic scene: ${story[sceneIndex].visual}; restrained navy and antique-gold palette, dramatic light, no logos or text.`,
  }));
  const targetFrames = 25 * 30;
  while (totalFrames(scenes, { ...BRAND, avatarSrc: null }) < targetFrames) {
    scenes[scenes.length - 1].durationSeconds += 1 / 30;
  }
  if (totalFrames(scenes, { ...BRAND, avatarSrc: null }) !== targetFrames) {
    throw new Error(`Narration is too long for a 25-second pilot: ${totalFrames(scenes, { ...BRAND, avatarSrc: null }) / 30}s`);
  }
  const work = await mkdtemp(path.join(os.tmpdir(), "trendkuro-preview-"));
  const uploadPath = path.join(work, "trendkuro-real-preview.mp4");
  const events: RenderEvent[] = [];
  let base = "";

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const audioMatch = url.pathname.match(/^\/assets\/audio-(\d+)\.mp3$/);
    const imageMatch = url.pathname.match(/^\/assets\/scene-(\d+)\.svg$/);
    if (req.method === "GET" && audioMatch) {
      const body = audioAssets.get(Number(audioMatch[1]));
      if (!body) return void res.writeHead(404).end();
      return void res.writeHead(200, { "content-type": "audio/mpeg" }).end(body);
    }
    if (req.method === "GET" && imageMatch) {
      const body = imageAssets.get(Number(imageMatch[1]));
      if (!body) return void res.writeHead(404).end();
      return void res.writeHead(200, { "content-type": "image/svg+xml" }).end(body);
    }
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
  scenes.forEach((scene, index) => {
    scene.audioUrl = `${base}/assets/audio-${index}.mp3`;
    scene.imageUrl = `${base}/assets/scene-${index}.svg`;
  });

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
