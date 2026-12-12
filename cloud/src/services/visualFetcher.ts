import type { VideoFormat } from "@/generated/prisma/enums";
import { optionalEnv, requireEnv } from "@/lib/env";
import { PipelineError, errorMessage } from "@/lib/errors";

/**
 * Scene visuals from free sources and a local fallback:
 *  - Pollinations.ai: keyless text-to-image (an optional free token raises rate limits)
 *  - Pexels: free stock B-roll clips and photos (free API key, 200 requests/hour)
 *  - Procedural SVG: original no-key motion-design stills when hosted providers are unavailable
 */

export type Orientation = "portrait" | "landscape";

export interface Canvas {
  width: number;
  height: number;
  orientation: Orientation;
}

export function canvasFor(format: VideoFormat): Canvas {
  return format === "SHORT"
    ? { width: 1080, height: 1920, orientation: "portrait" }
    : { width: 1920, height: 1080, orientation: "landscape" };
}

// ─────────────────────────────────────────────────────────────
// Pollinations.ai
// ─────────────────────────────────────────────────────────────

const MAX_PROMPT_CHARS = 900; // the prompt travels in the URL path

export interface PollinationsOptions {
  width: number;
  height: number;
  seed?: number;
  model?: string;
  timeoutMs?: number;
}

export interface GeneratedImage {
  bytes: Buffer;
  contentType: string;
  seed: number;
  sourceUrl: string;
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2_147_483_647);
}

export function buildPollinationsUrl(prompt: string, options: PollinationsOptions & { seed: number }): string {
  const base = optionalEnv("POLLINATIONS_IMAGE_URL", "https://image.pollinations.ai/prompt").replace(/\/+$/, "");
  const params = new URLSearchParams({
    width: String(options.width),
    height: String(options.height),
    seed: String(options.seed),
    model: options.model ?? optionalEnv("POLLINATIONS_MODEL", "flux"),
    nologo: "true",
    safe: "true",
  });
  const cleanPrompt = prompt.replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT_CHARS);
  return `${base}/${encodeURIComponent(cleanPrompt)}?${params}`;
}

/** Generate an image and download it, so the render never depends on Pollinations re-serving it. */
export async function generatePollinationsImage(prompt: string, options: PollinationsOptions): Promise<GeneratedImage> {
  if (!prompt.trim()) throw new PipelineError("CONFLICT", "The scene has no visual prompt.");
  const seed = options.seed ?? randomSeed();
  const sourceUrl = buildPollinationsUrl(prompt, { ...options, seed });
  const token = optionalEnv("POLLINATIONS_TOKEN");

  let res: Response;
  try {
    res = await fetch(sourceUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.timeout(options.timeoutMs ?? 90_000),
    });
  } catch (error) {
    throw new PipelineError("PROVIDER", `Pollinations request failed: ${errorMessage(error)}`, { cause: error });
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!res.ok || !contentType.startsWith("image/")) {
    const detail = await res.text().catch(() => "");
    const hint =
      res.status === 429
        ? " (rate limited; wait a few seconds or set POLLINATIONS_TOKEN)"
        : res.status === 402
          ? " (payment required: Pollinations wants a token or credits for this request; set POLLINATIONS_TOKEN, or use Pexels visuals)"
          : "";
    throw new PipelineError("PROVIDER", `Pollinations returned ${res.status} ${contentType}${hint}: ${detail.slice(0, 200)}`);
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 2048) throw new PipelineError("PROVIDER", "Pollinations returned an unexpectedly small image.");
  return { bytes, contentType, seed, sourceUrl };
}


/**
 * Deterministic, no-key SVG artwork used only when hosted image providers are unavailable.
 * It creates original editorial motion-design assets; it never impersonates a real person or
 * reproduces a copyrighted character. Remotion adds the camera move and captions at render time.
 */
export function generateProceduralImage(
  prompt: string,
  options: Pick<PollinationsOptions, "width" | "height" | "seed">,
): GeneratedImage {
  if (!prompt.trim()) throw new PipelineError("CONFLICT", "The scene has no visual prompt.");
  const seed = options.seed ?? randomSeed();
  const width = Math.max(64, Math.min(1920, Math.round(options.width)));
  const height = Math.max(64, Math.min(1920, Math.round(options.height)));
  const text = prompt.toLowerCase();
  const palette = /hammer|amy|pink/.test(text)
    ? ["#FF5D9E", "#FFC46B", "#10172D"]
    : /old west|western|saloon/.test(text)
      ? ["#F2A65A", "#E56B4F", "#21182B"]
      : /robot|metal|machine|inventor|chrome/.test(text)
        ? ["#51D7FF", "#9AA9C5", "#0B1428"]
        : /family|home|tom/.test(text)
          ? ["#F7C879", "#7DB6E8", "#17233A"]
          : /ai|circuit|digital/.test(text)
            ? ["#8D7CFF", "#48E0C1", "#10172D"]
            : ["#4FA8FF", "#F5C45E", "#0B1428"];
  let state = seed >>> 0;
  const rand = () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const accent = palette[0], secondary = palette[1], dark = palette[2];
  const stars = Array.from({ length: 42 }, () => {
    const x = Math.round(rand() * width), y = Math.round(rand() * height);
    const radius = (0.8 + rand() * 3.2).toFixed(1);
    const opacity = (0.16 + rand() * 0.55).toFixed(2);
    return `<circle cx="${x}" cy="${y}" r="${radius}" fill="#FFFFFF" opacity="${opacity}"/>`;
  }).join("");
  const cx = width / 2, cy = height * 0.47;
  let motif = "";
  if (/old west|western|saloon/.test(text)) {
    motif = `
      <circle cx="${width * 0.72}" cy="${height * 0.27}" r="${width * 0.12}" fill="${secondary}" opacity=".72"/>
      <path d="M0 ${height*.67} L0 ${height*.52} L${width*.14} ${height*.52} L${width*.14} ${height*.43} L${width*.3} ${height*.43} L${width*.3} ${height*.57} L${width*.43} ${height*.57} L${width*.43} ${height*.48} L${width*.58} ${height*.48} L${width*.58} ${height*.67} Z" fill="#38283A" stroke="${secondary}" stroke-width="8"/>
      <path d="M${width*.62} ${height*.67} L${width*.62} ${height*.49} L${width*.8} ${height*.49} L${width*.8} ${height*.58} L${width} ${height*.58} L${width} ${height*.72} Z" fill="#4B2D38" stroke="${accent}" stroke-width="7"/>
      <path d="M0 ${height*.76} Q${width*.5} ${height*.65} ${width} ${height*.77}" fill="none" stroke="${accent}" stroke-width="12" opacity=".8"/>
    `;
  } else if (/hammer|amy|pink/.test(text)) {
    motif = `
      <circle cx="${cx}" cy="${cy}" r="${width*.27}" fill="none" stroke="${accent}" stroke-width="22" opacity=".35"/>
      <g transform="translate(${cx} ${cy}) rotate(-28)">
        <rect x="-18" y="-30" width="36" height="${height*.34}" rx="18" fill="${secondary}" stroke="#FFF0D7" stroke-width="7"/>
        <rect x="-${width*.19}" y="-${height*.22}" width="${width*.38}" height="${height*.13}" rx="28" fill="${accent}" stroke="#FFE7F1" stroke-width="10"/>
        <path d="M-${width*.12} -${height*.17} L${width*.12} -${height*.17}" stroke="#FFFFFF" stroke-width="8" opacity=".55"/>
      </g>
      <path d="M${width*.12} ${height*.72} Q${cx} ${height*.48} ${width*.88} ${height*.72}" fill="none" stroke="${secondary}" stroke-width="9" opacity=".6"/>
    `;
  } else if (/robot|metal|machine|inventor|chrome/.test(text)) {
    motif = `
      <circle cx="${cx}" cy="${cy}" r="${width*.29}" fill="none" stroke="${accent}" stroke-width="18" opacity=".3"/>
      <rect x="${cx-width*.22}" y="${cy-height*.15}" width="${width*.44}" height="${height*.3}" rx="54" fill="#27374F" stroke="${secondary}" stroke-width="12"/>
      <path d="M${cx-width*.13} ${cy-height*.04} L${cx-width*.05} ${cy-height*.04} M${cx+width*.05} ${cy-height*.04} L${cx+width*.13} ${cy-height*.04}" stroke="${accent}" stroke-width="24" stroke-linecap="round"/>
      <path d="M${cx-width*.1} ${cy+height*.09} Q${cx} ${cy+height*.16} ${cx+width*.1} ${cy+height*.09}" fill="none" stroke="#FFFFFF" stroke-width="9" opacity=".55"/>
      <path d="M${cx} ${cy-height*.15} L${cx} ${cy-height*.28} L${cx+width*.08} ${cy-height*.34}" fill="none" stroke="${secondary}" stroke-width="12"/>
      <circle cx="${cx+width*.08}" cy="${cy-height*.34}" r="15" fill="${accent}"/>
    `;
  } else if (/family|home|tom/.test(text)) {
    motif = `
      <path d="M${cx-width*.28} ${cy-height*.02} L${cx} ${cy-height*.25} L${cx+width*.28} ${cy-height*.02} V${cy+height*.27} H${cx-width*.28} Z" fill="#263A58" stroke="${secondary}" stroke-width="12"/>
      <rect x="${cx-width*.12}" y="${cy+height*.04}" width="${width*.24}" height="${height*.16}" rx="12" fill="${accent}" opacity=".9"/>
      <circle cx="${cx-width*.08}" cy="${cy+height*.11}" r="13" fill="#17233A"/>
      <circle cx="${cx+width*.08}" cy="${cy+height*.11}" r="13" fill="#17233A"/>
      <path d="M${cx-width*.22} ${cy+height*.33} Q${cx} ${cy+height*.2} ${cx+width*.22} ${cy+height*.33}" fill="none" stroke="${accent}" stroke-width="14" opacity=".8"/>
    `;
  } else if (/ai|circuit|digital|replace/.test(text)) {
    motif = `
      <g fill="none" stroke="${accent}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" opacity=".9">
        <path d="M${width*.16} ${cy-height*.18} H${width*.36} V${cy-height*.05} H${width*.48}"/>
        <path d="M${width*.84} ${cy+height*.18} H${width*.64} V${cy+height*.05} H${width*.52}"/>
        <path d="M${width*.2} ${cy+height*.2} V${cy+height*.08} H${width*.4}"/>
        <path d="M${width*.8} ${cy-height*.2} V${cy-height*.08} H${width*.6}"/>
      </g>
      <g fill="${secondary}"><circle cx="${width*.16}" cy="${cy-height*.18}" r="18"/><circle cx="${width*.84}" cy="${cy+height*.18}" r="18"/><circle cx="${width*.2}" cy="${cy+height*.2}" r="18"/><circle cx="${width*.8}" cy="${cy-height*.2}" r="18"/></g>
      <rect x="${cx-width*.12}" y="${cy-height*.12}" width="${width*.24}" height="${height*.24}" rx="34" fill="#263A58" stroke="${secondary}" stroke-width="10"/>
      <circle cx="${cx-width*.055}" cy="${cy}" r="13" fill="${accent}"/><circle cx="${cx+width*.055}" cy="${cy}" r="13" fill="${accent}"/>
    `;
  } else {
    motif = `
      <circle cx="${cx}" cy="${cy}" r="${width*.3}" fill="none" stroke="${accent}" stroke-width="18" opacity=".55"/>
      <circle cx="${cx}" cy="${cy}" r="${width*.22}" fill="none" stroke="${secondary}" stroke-width="8" stroke-dasharray="24 24"/>
      <path d="M${cx} ${cy-height*.27} L${cx+width*.04} ${cy-height*.03} L${cx+width*.23} ${cy+height*.04} L${cx+width*.03} ${cy+height*.1} L${cx-width*.08} ${cy+height*.27} L${cx-width*.09} ${cy+height*.05} L${cx-width*.25} ${cy-.02*height} Z" fill="${accent}" opacity=".72"/>
    `;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${dark}"/><stop offset="1" stop-color="#050914"/></linearGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="${accent}" stop-opacity=".42"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
      <pattern id="grid" width="72" height="72" patternUnits="userSpaceOnUse"><path d="M72 0H0V72" fill="none" stroke="#FFFFFF" stroke-opacity=".055" stroke-width="2"/></pattern>
      <filter id="blur"><feGaussianBlur stdDeviation="42"/></filter>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#bg)"/>
    <rect width="${width}" height="${height}" fill="url(#grid)"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${width*.46}" ry="${height*.23}" fill="url(#halo)" filter="url(#blur)"/>
    ${stars}
    <g opacity=".8" fill="none" stroke="${secondary}" stroke-width="5">
      <path d="M0 ${height*.18} Q${cx} ${height*.08} ${width} ${height*.18}" opacity=".3"/>
      <path d="M0 ${height*.82} Q${cx} ${height*.92} ${width} ${height*.82}" opacity=".25"/>
    </g>
    ${motif}
    <g fill="none" stroke="${accent}" stroke-width="7" opacity=".55">
      <path d="M${width*.12} ${height*.9} H${width*.88}"/>
      <circle cx="${width*.12}" cy="${height*.9}" r="11" fill="${accent}"/>
      <circle cx="${cx}" cy="${height*.9}" r="11" fill="${secondary}" stroke="none"/>
      <circle cx="${width*.88}" cy="${height*.9}" r="11" fill="${accent}"/>
    </g>
    <text x="${width*.08}" y="${height*.075}" fill="#FFFFFF" opacity=".68" font-family="Arial,sans-serif" font-size="${Math.round(width*.032)}" font-weight="700" letter-spacing="8">TRENDKURO</text>
  </svg>`;
  return { bytes: Buffer.from(svg, "utf8"), contentType: "image/svg+xml", seed, sourceUrl: `kuro-procedural-svg://${seed}` };
}

// ─────────────────────────────────────────────────────────────
// Agnes Image 2.5 Flash
// ─────────────────────────────────────────────────────────────

/** Generate a 1K scene still with Agnes and download it before handing it to the renderer. */
export async function generateAgnesImage(prompt: string, options: Pick<Canvas, "orientation"> & { timeoutMs?: number }): Promise<GeneratedImage> {
  if (!prompt.trim()) throw new PipelineError("CONFLICT", "The scene has no visual prompt.");
  const ratio = options.orientation === "portrait" ? "9:16" : "16:9";
  let res: Response;
  try {
    res = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("AGNES_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "agnes-image-2.5-flash",
        prompt: prompt.replace(/\s+/g, " ").trim().slice(0, 4000),
        size: "1K",
        n: 1,
        extra_body: { ratio, response_format: "url" },
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 90_000),
    });
  } catch (error) {
    if (error instanceof PipelineError) throw error;
    throw new PipelineError("PROVIDER", `Agnes Image request failed: ${errorMessage(error)}`, { cause: error });
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new PipelineError("PROVIDER", `Agnes Image returned ${res.status}: ${detail.slice(0, 300)}`);
  }
  const payload = (await res.json()) as {
    data?: Array<{ url?: string; b64_json?: string }>;
    error?: { message?: string };
  };
  const item = payload.data?.[0];
  if (item?.b64_json) {
    const bytes = Buffer.from(item.b64_json, "base64");
    if (bytes.length < 2048) throw new PipelineError("PROVIDER", "Agnes Image returned an unexpectedly small image.");
    return { bytes, contentType: "image/png", seed: randomSeed(), sourceUrl: "agnes-image-2.5-flash:base64" };
  }
  if (!item?.url) throw new PipelineError("PROVIDER", `Agnes Image returned no image URL: ${payload.error?.message ?? "empty response"}`);
  let imageResponse: Response;
  try {
    imageResponse = await fetch(item.url, { signal: AbortSignal.timeout(options.timeoutMs ?? 90_000) });
  } catch (error) {
    throw new PipelineError("PROVIDER", `Agnes Image download failed: ${errorMessage(error)}`, { cause: error });
  }
  const contentType = (imageResponse.headers.get("content-type") ?? "image/png").split(";")[0];
  if (!imageResponse.ok || !contentType.startsWith("image/")) {
    throw new PipelineError("PROVIDER", `Agnes Image download returned ${imageResponse.status} ${contentType}`);
  }
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  if (bytes.length < 2048) throw new PipelineError("PROVIDER", "Agnes Image returned an unexpectedly small image.");
  return { bytes, contentType, seed: randomSeed(), sourceUrl: item.url };
}

// ─────────────────────────────────────────────────────────────
// Pexels
// ─────────────────────────────────────────────────────────────

export interface PexelsVideoFile {
  id: number;
  quality: string | null;
  file_type: string;
  width: number | null;
  height: number | null;
  link: string;
}

interface PexelsVideo {
  id: number;
  width: number;
  height: number;
  duration: number;
  url: string;
  image: string;
  user?: { name?: string };
  video_files: PexelsVideoFile[];
}

interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer?: string;
  src: { original: string; medium: string };
}

export interface StockVisual {
  kind: "video" | "photo";
  /** Asset to render: an mp4 for videos, a sized JPEG for photos. */
  url: string;
  /** Still frame for the studio (and the Ken Burns fallback for videos). */
  previewUrl: string;
  width: number;
  height: number;
  durationSeconds: number | null;
  pexelsId: number;
  pageUrl: string;
  credit: string | null;
}

export interface StockSearchOptions {
  orientation: Orientation;
  /** Prefer clips at least this long so the scene doesn't need to loop. */
  minDurationSeconds?: number;
  /** Skip these asset URLs (e.g. the scene's current clip) so "regenerate" yields something new. */
  excludeUrls?: string[];
}

async function pexelsGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `https://api.pexels.com${path}?${new URLSearchParams(params)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: requireEnv("PEXELS_API_KEY") },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    if (error instanceof PipelineError) throw error;
    throw new PipelineError("PROVIDER", `Pexels request failed: ${errorMessage(error)}`, { cause: error });
  }
  if (!res.ok) {
    const hint = res.status === 429 ? " (hourly quota reached)" : res.status === 401 ? " (check PEXELS_API_KEY)" : "";
    throw new PipelineError("PROVIDER", `Pexels returned ${res.status}${hint}`);
  }
  return (await res.json()) as T;
}

/**
 * Choose the mp4 rendition closest to 1080p on its short side: sharp enough for a 1080p render
 * without downloading 4K files on the runner.
 */
export function pickVideoFile(files: PexelsVideoFile[], orientation: Orientation): PexelsVideoFile | null {
  const TARGET_SHORT_SIDE = 1080;
  const candidates = files.filter((f) => {
    if (f.file_type !== "video/mp4" || !f.width || !f.height) return false;
    return orientation === "portrait" ? f.height >= f.width : f.width >= f.height;
  });
  const score = (f: PexelsVideoFile) => {
    const shortSide = Math.min(f.width!, f.height!);
    return shortSide >= TARGET_SHORT_SIDE ? shortSide - TARGET_SHORT_SIDE : (TARGET_SHORT_SIDE - shortSide) * 4;
  };
  return candidates.sort((a, b) => score(a) - score(b))[0] ?? null;
}

export async function searchPexelsVideo(query: string, options: StockSearchOptions): Promise<StockVisual | null> {
  const data = await pexelsGet<{ videos?: PexelsVideo[] }>("/videos/search", {
    query,
    orientation: options.orientation,
    size: "medium",
    per_page: "20",
  });
  const exclude = new Set(options.excludeUrls ?? []);
  const minDuration = options.minDurationSeconds ?? 0;

  const eligible = (data.videos ?? [])
    .map((video) => ({ video, file: pickVideoFile(video.video_files, options.orientation) }))
    .filter(({ file }) => file && !exclude.has(file.link));
  // Keep Pexels' relevance order, but prefer clips long enough to cover the narration.
  const choice = eligible.find(({ video }) => video.duration >= minDuration) ?? eligible[0];
  if (!choice?.file) return null;

  return {
    kind: "video",
    url: choice.file.link,
    previewUrl: choice.video.image,
    width: choice.file.width!,
    height: choice.file.height!,
    durationSeconds: choice.video.duration,
    pexelsId: choice.video.id,
    pageUrl: choice.video.url,
    credit: choice.video.user?.name ?? null,
  };
}

export async function searchPexelsPhoto(query: string, options: StockSearchOptions): Promise<StockVisual | null> {
  const data = await pexelsGet<{ photos?: PexelsPhoto[] }>("/v1/search", {
    query,
    orientation: options.orientation,
    per_page: "20",
  });
  const exclude = new Set(options.excludeUrls ?? []);
  const [w, h] = options.orientation === "portrait" ? [1080, 1920] : [1920, 1080];

  for (const photo of data.photos ?? []) {
    // Pexels' image CDN crops and compresses on the fly.
    const url = `${photo.src.original}?auto=compress&cs=tinysrgb&fit=crop&w=${w}&h=${h}`;
    if (exclude.has(url)) continue;
    return {
      kind: "photo",
      url,
      previewUrl: photo.src.medium,
      width: w,
      height: h,
      durationSeconds: null,
      pexelsId: photo.id,
      pageUrl: photo.url,
      credit: photo.photographer ?? null,
    };
  }
  return null;
}

/** B-roll first; fall back to a stock photo when no clip matches. */
export async function findStockVisual(query: string, options: StockSearchOptions): Promise<StockVisual | null> {
  return (await searchPexelsVideo(query, options)) ?? (await searchPexelsPhoto(query, options));
}
