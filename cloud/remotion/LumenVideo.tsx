import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Loop,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ThreeScene } from "./ThreeScene";
import {
  FPS,
  paginateCaptions,
  sceneSlots,
  type LumenVideoProps,
  type VideoFormat,
  type VideoScene,
} from "./timeline";

export const CAPTION_FONT_FAMILY = "LumenCaption";
const resolveSrc = (src: string) => (/^(https?:|data:|blob:)/.test(src) ? src : staticFile(src));
const fill: CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

/** Original, lightweight UI-style sound design generated locally (no third-party samples). */
function makeSfx(kind: "whoosh" | "impact" | "rise"): string {
  const sampleRate = 11025;
  const seconds = kind === "rise" ? 0.48 : kind === "impact" ? 0.30 : 0.34;
  const count = Math.floor(sampleRate * seconds);
  const bytes = new Uint8Array(44 + count);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  ascii(0, "RIFF"); view.setUint32(4, 36 + count, true); ascii(8, "WAVE");
  ascii(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); ascii(36, "data"); view.setUint32(40, count, true);
  for (let i = 0; i < count; i++) {
    const t = i / sampleRate;
    const p = t / seconds;
    const noise = Math.sin(i * 12.9898) * 0.55 + Math.sin(i * 78.233) * 0.25;
    let sample = 0;
    if (kind === "whoosh") sample = noise * Math.sin(Math.PI * p) * 0.55;
    if (kind === "impact") sample = (Math.sin(2 * Math.PI * (105 - 30 * p) * t) * 0.72 + noise * 0.12) * Math.exp(-t * 13);
    if (kind === "rise") sample = (Math.sin(2 * Math.PI * (170 + 1050 * p * p) * t) * 0.7 + noise * 0.12) * Math.sin(Math.PI * p);
    bytes[44 + i] = Math.max(0, Math.min(255, Math.round(128 + sample * 112)));
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(binary)}`;
}
const WHOOSH_SFX = makeSfx("whoosh");
const IMPACT_SFX = makeSfx("impact");
const RISE_SFX = makeSfx("rise");


/** A stronger, eased camera move gives still artwork a deliberate editorial feel. */
function KenBurns({ src, index }: { src: string; index: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: "clamp" });
  const direction = index % 2 === 0 ? 1 : -1;
  const scale = 1.075 + progress * 0.145;
  const driftX = direction * progress * 4.2;
  const driftY = (index % 3 - 1) * progress * 2.2;
  const rotate = direction * progress * 0.35;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img
        src={resolveSrc(src)}
        style={{ ...fill, transform: `scale(${scale}) translate(${driftX}%, ${driftY}%) rotate(${rotate}deg)` }}
      />
    </AbsoluteFill>
  );
}

function BRoll({ scene, index }: { scene: VideoScene & { videoSrc: string }; index: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: "clamp" });
  const direction = index % 2 === 0 ? 1 : -1;
  const clip = (
    <OffthreadVideo
      src={resolveSrc(scene.videoSrc)}
      muted
      style={{ ...fill, transform: `scale(${1.035 + progress * 0.065}) translateX(${direction * progress * 1.8}%)` }}
    />
  );
  const clipFrames = scene.videoDurationSeconds ? Math.floor(scene.videoDurationSeconds * FPS) : null;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {clipFrames && clipFrames < durationInFrames ? <Loop durationInFrames={clipFrames}>{clip}</Loop> : clip}
    </AbsoluteFill>
  );
}

const CAPTION_STYLE: Record<VideoFormat, { maxWords: number; box: CSSProperties; text: CSSProperties }> = {
  SHORT: {
    maxWords: 3,
    box: { justifyContent: "flex-end", alignItems: "center", paddingBottom: "30%", paddingInline: 54 },
    text: {
      fontSize: 92,
      lineHeight: 1.08,
      textTransform: "uppercase",
      textAlign: "center",
      WebkitTextStroke: "12px rgba(0,0,0,0.96)",
      paintOrder: "stroke fill",
      letterSpacing: "-0.035em",
    },
  },
  LONG_FORM: {
    maxWords: 7,
    box: { justifyContent: "flex-end", alignItems: "center", paddingBottom: 76, paddingInline: 150 },
    text: {
      fontSize: 54,
      lineHeight: 1.2,
      textAlign: "center",
      background: "rgba(5,9,18,0.78)",
      border: "1px solid rgba(255,255,255,0.16)",
      borderRadius: 16,
      padding: "12px 26px",
    },
  },
};

function Captions({ scene, format, offsetFrames }: { scene: VideoScene; format: VideoFormat; offsetFrames: number }) {
  const frame = useCurrentFrame();
  const style = CAPTION_STYLE[format];
  const nowMs = ((frame - offsetFrames) / FPS) * 1000;
  const page = paginateCaptions(scene.words, style.maxWords).find((p) => nowMs >= p.startMs && nowMs < p.endMs);
  if (!page) return null;

  return (
    <AbsoluteFill style={{ ...style.box, pointerEvents: "none" }}>
      <div
        style={{
          ...style.text,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: "0.2em",
          fontFamily: `${CAPTION_FONT_FAMILY}, "Noto Sans Tamil", "Noto Sans Devanagari", sans-serif`,
          fontWeight: 900,
          color: "white",
          textShadow: "0 5px 24px rgba(0,0,0,0.55)",
        }}
      >
        {page.words.map((word, i) => {
          const active = nowMs >= word.startMs && nowMs < word.endMs;
          const entrance = interpolate(nowMs, [word.startMs - 90, word.startMs + 110], [0.72, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const lift = interpolate(nowMs, [word.startMs - 90, word.startMs + 110], [22, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <span
              key={`${word.startMs}-${i}`}
              style={{
                display: "inline-block",
                color: active ? "#FFD84D" : "white",
                transform: `translateY(${lift}px) scale(${entrance * (active ? 1.035 : 1)})`,
                transformOrigin: "50% 80%",
                opacity: entrance,
              }}
            >
              {word.word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

/** Deterministic, topic-locked motion graphic used when every free image/stock provider is unavailable. */
function KuroSilhouette({ frame, speaking, word }: { frame: number; speaking: boolean; word: string }) {
  const bob = Math.sin(frame / 13) * 5;
  const sway = Math.sin(frame / 27) * 2.5;
  const vowel = /[ou]/i.test(word) ? "round" : /[iey]/i.test(word) ? "wide" : "open";
  const mouthHeight = speaking ? (vowel === "round" ? 9 : vowel === "wide" ? 4 : 7 + Math.abs(Math.sin(frame / 2.8)) * 5) : 2;
  return (
    <svg viewBox="0 0 420 720" width="100%" height="100%" role="img" aria-label="KURO minimalist human silhouette">
      <g transform={`translate(0 ${bob}) rotate(${sway} 210 360)`}>
        <ellipse cx="212" cy="690" rx="150" ry="18" fill="rgba(20,19,17,.13)" />
        <path d="M170 230 C135 250 112 300 106 380 L86 570 C84 602 112 618 132 590 L178 420 L188 340 L196 500 L176 670 L238 670 L235 475 L252 340 L280 565 C286 598 318 600 322 568 L300 365 C292 295 270 250 238 230Z" fill="#171614"/>
        <path d="M168 246 C122 270 95 315 76 405 L45 520 C38 548 66 560 82 534 L144 425 L180 325" fill="none" stroke="#171614" strokeWidth="38" strokeLinecap="round"/>
        <path d="M245 246 C290 270 320 315 340 405 L365 520 C372 548 344 560 328 534 L270 425 L238 325" fill="none" stroke="#171614" strokeWidth="38" strokeLinecap="round"/>
        <path d="M160 112 C156 47 258 32 278 108 C292 162 267 221 221 230 C174 224 145 171 160 112Z" fill="#171614"/>
        <path d="M158 112 C146 64 176 27 224 26 C270 27 292 65 278 120 C258 92 233 76 204 76 C190 94 176 105 158 112Z" fill="#171614"/>
        {speaking ? <ellipse cx="220" cy="178" rx="13" ry={mouthHeight} fill="#e9dfca" /> : <path d="M207 178 Q220 181 233 178" stroke="#e9dfca" strokeWidth="3" fill="none" strokeLinecap="round"/>}
        <path d="M178 670 L176 702 L250 702 L238 670Z" fill="#171614"/>
      </g>
    </svg>
  );
}

/** KURO's original editorial 2D fallback: warm paper, charcoal silhouette, symbolic moon and restrained motion. */
function PromptVisual({ narration, index, format, scene }: { narration: string; index: number; format: VideoFormat; scene: VideoScene }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { extrapolateRight: "clamp" });
  const clean = narration.replace(/\\s+/g, " ").trim();
  const headline = (clean || "The story continues").split(/(?<=[.!?])\\s+/)[0].slice(0, format === "SHORT" ? 88 : 130);
  const words = headline.split(" ").filter(Boolean);
  const speaking = /\\b(speaking|talking|says|dialogue|addresses)\\b/i.test(scene.visualPrompt ?? "");
  const currentMs = (frame / FPS) * 1000;
  const activeWord = scene.words.find((w) => currentMs >= w.startMs && currentMs < w.endMs)?.word ?? "";
  const size = format === "SHORT" ? 70 : 62;
  const drift = (index % 2 === 0 ? 1 : -1) * progress * 2.8;
  const titleColor = index % 3 === 0 ? "#a87935" : "#6e5031";
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#e9dfca", color: "#171614" }}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 72% 30%, rgba(255,255,255,.82), transparent 34%)" }} />
      <div style={{ position: "absolute", width: "62%", aspectRatio: "1", right: "-18%", top: "-15%", borderRadius: "50%", background: "#c5a36d", opacity: 0.62, transform: `translateY(${drift * 10}px) scale(${0.94 + progress * 0.08})` }} />
      <div style={{ position: "absolute", inset: "8% 7%", border: "1px solid rgba(23,22,20,.18)", pointerEvents: "none" }} />
      <div style={{ position: "absolute", left: format === "SHORT" ? 88 : 150, top: format === "SHORT" ? 245 : 170, right: "34%", color: titleColor, fontFamily: "Arial, sans-serif", fontSize: format === "SHORT" ? 20 : 18, fontWeight: 700, letterSpacing: ".22em", textTransform: "uppercase" }}>
        {index % 2 === 0 ? "STOICISM · KURO" : "IDEAS THAT REMAIN"}
      </div>
      <div style={{ position: "absolute", left: format === "SHORT" ? 88 : 150, right: "36%", top: "34%", transform: `translateY(${(1 - progress) * 22}px)`, opacity: Math.min(1, frame / 10 + .15), fontFamily: "Georgia, serif", fontSize: size, lineHeight: 1.08, fontWeight: 700, letterSpacing: "-.035em", overflowWrap: "anywhere" }}>
        {words.slice(0, format === "SHORT" ? 12 : 18).map((word, i) => <span key={i} style={{ display: "inline-block", marginRight: ".18em", color: i >= Math.max(0, words.length - 3) ? titleColor : "#171614" }}>{word}</span>)}
      </div>
      <div style={{ position: "absolute", right: format === "SHORT" ? "4%" : "7%", bottom: "4%", width: format === "SHORT" ? "48%" : "40%", height: "78%", transform: `translateX(${drift * 8}px)` }}>
        <KuroSilhouette frame={frame} speaking={speaking && Boolean(activeWord)} word={activeWord} />
      </div>
      <div style={{ position: "absolute", left: format === "SHORT" ? 88 : 150, right: format === "SHORT" ? 88 : 150, bottom: format === "SHORT" ? 150 : 100 }}>
        <div style={{ height: 2, background: "rgba(23,22,20,.2)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${Math.max(3, progress * 100)}%`, background: "#a87935" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16, color: "rgba(23,22,20,.58)", fontFamily: "Arial, sans-serif", fontSize: 16, letterSpacing: ".12em" }}>
          <span>VISUAL STORYTELLING</span><span>KURO</span>
        </div>
      </div>
    </AbsoluteFill>
  );
}

function SceneView({
  scene,
  index,
  format,
  captions,
  transitionInFrames,
}: {
  scene: VideoScene;
  index: number;
  format: VideoFormat;
  captions: boolean;
  transitionInFrames: number;
}) {
  const frame = useCurrentFrame();
  const progress = transitionInFrames > 0
    ? interpolate(frame, [0, transitionInFrames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 1;
  const direction = index % 2 === 0 ? 1 : -1;
  const opacity = transitionInFrames > 0 ? progress : 1;
  const x = transitionInFrames > 0 ? direction * (1 - progress) * 5.5 : 0;
  const scale = transitionInFrames > 0 ? 1.075 - progress * 0.075 : 1;

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `translateX(${x}%) scale(${scale})`,
        filter: transitionInFrames > 0 ? `blur(${(1 - progress) * 10}px)` : "none",
        transformOrigin: "50% 50%",
      }}
    >
      {scene.videoSrc ? (
        <BRoll scene={{ ...scene, videoSrc: scene.videoSrc }} index={index} />
      ) : scene.visualEngine === "threejs" ? (
        <ThreeScene prompt={scene.visualPrompt ?? ""} intent="spatial-3d" requireWebGL={scene.requireWebGL === true} />
      ) : scene.imageSrc ? (
        <KenBurns src={scene.imageSrc} index={index} />
      ) : (
        <PromptVisual narration={scene.narrationText ?? scene.visualPrompt ?? ""} index={index} format={format} scene={scene} />
      )}
      <AbsoluteFill
        style={{
          background: "linear-gradient(180deg, rgba(0,0,0,0.10) 0%, transparent 28%, transparent 62%, rgba(0,0,0,0.20) 100%)",
          pointerEvents: "none",
        }}
      />
      {transitionInFrames > 0 ? <Audio src={WHOOSH_SFX} volume={0.18} /> : <Audio src={IMPACT_SFX} volume={0.22} />}
      {scene.audioSrc ? (
        <Sequence from={transitionInFrames}>
          <Audio src={resolveSrc(scene.audioSrc)} />
        </Sequence>
      ) : null}
      {captions && scene.words.length > 0 ? (
        <Captions scene={scene} format={format} offsetFrames={transitionInFrames} />
      ) : null}
    </AbsoluteFill>
  );
}

export function LumenVideo({ format, scenes, captions }: LumenVideoProps) {
  const slots = sceneSlots(scenes);
  return (
    <AbsoluteFill style={{ backgroundColor: "#11100e" }}>
      {scenes.map((scene, index) => (
        <Sequence key={index} from={slots[index].from} durationInFrames={slots[index].durationInFrames} premountFor={FPS}>
          <SceneView
            scene={scene}
            index={index}
            format={format}
            captions={captions}
            transitionInFrames={slots[index].transitionInFrames}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
