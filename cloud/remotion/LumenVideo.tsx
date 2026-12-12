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
  INTRO_FRAMES,
  OUTRO_FRAMES,
  paginateCaptions,
  sceneSlots,
  type LumenVideoProps,
  type VideoBrand,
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
function PromptVisual({ narration, index, format }: { narration: string; index: number; format: VideoFormat }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { extrapolateRight: "clamp" });
  const clean = narration.replace(/\s+/g, " ").trim();
  const headline = (clean || "The story continues").split(/(?<=[.!?])\s+/)[0].slice(0, format === "SHORT" ? 92 : 150);
  const words = headline.split(" ").filter(Boolean);
  const emphasisIndex = Math.max(0, words.length - Math.min(3, words.length));
  const size = format === "SHORT" ? 82 : 68;
  const drift = (index % 2 === 0 ? 1 : -1) * (1 - progress) * 5;
  const glow = 0.18 + Math.sin(frame / 22 + index) * 0.05;

  return (
    <AbsoluteFill style={{ overflow: "hidden", justifyContent: "center", padding: format === "SHORT" ? 88 : 150, background: "radial-gradient(ellipse at 70% 22%, #173c66 0%, #0a1729 44%, #050b14 100%)" }}>
      <AbsoluteFill style={{ opacity: 0.22, backgroundImage: "linear-gradient(rgba(120,180,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(120,180,255,.16) 1px, transparent 1px)", backgroundSize: "72px 72px", transform: `translateY(${drift}%)` }} />
      <div style={{ position: "absolute", width: "74%", aspectRatio: "1", right: "-18%", top: "-20%", border: "2px solid rgba(93,169,255,.35)", borderRadius: "50%", boxShadow: `0 0 110px rgba(43,135,255,${glow})`, transform: `rotate(${frame * 0.16}deg) scale(${0.94 + progress * 0.08})` }} />
      <div style={{ position: "absolute", width: "48%", aspectRatio: "1", right: "-5%", top: "-3%", border: "1px solid rgba(240,180,77,.36)", borderRadius: "50%", transform: `rotate(${-frame * 0.24}deg)` }} />
      <div style={{ position: "absolute", left: format === "SHORT" ? 88 : 150, top: format === "SHORT" ? 250 : 170, color: "#9fc9f7", fontFamily: "Arial, sans-serif", fontSize: format === "SHORT" ? 22 : 20, fontWeight: 700, letterSpacing: "0.22em", textTransform: "uppercase" }}>
        TRENDKURO · STORY VISUAL
      </div>
      <div style={{ position: "absolute", right: format === "SHORT" ? 88 : 150, top: format === "SHORT" ? 250 : 164, color: "rgba(255,255,255,.52)", fontFamily: "Arial, sans-serif", fontSize: 20, letterSpacing: "0.16em" }}>
        {String(index + 1).padStart(2, "0")} / MOTION
      </div>
      <div style={{ position: "relative", maxWidth: "100%", transform: `translateY(${(1 - progress) * 28}px)`, opacity: Math.min(1, frame / 10 + 0.15) }}>
        <div style={{ width: 92, height: 6, background: "#f0b44d", marginBottom: 34, boxShadow: "0 0 24px rgba(240,180,77,.35)" }} />
        <div style={{ fontFamily: "Arial, sans-serif", fontSize: size, lineHeight: 1.12, fontWeight: 900, letterSpacing: "-0.045em", color: "white", textTransform: "uppercase", textShadow: "0 8px 34px rgba(0,0,0,.4)", overflowWrap: "anywhere" }}>
          {words.map((word, i) => <span key={i} style={{ color: i >= emphasisIndex ? "#f0b44d" : "white", display: "inline-block", marginRight: "0.22em" }}>{word}</span>)}
        </div>
      </div>
      <div style={{ position: "absolute", left: format === "SHORT" ? 88 : 150, right: format === "SHORT" ? 88 : 150, bottom: format === "SHORT" ? 150 : 100 }}>
        <div style={{ height: 2, background: "rgba(255,255,255,.18)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${Math.max(3, progress * 100)}%`, background: "#f0b44d" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18, color: "rgba(220,235,255,.62)", fontFamily: "Arial, sans-serif", fontSize: 17, letterSpacing: "0.12em" }}>
          <span>ILLUSTRATIVE MOTION GRAPHIC</span><span>KURO / FREE ENGINE</span>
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
        <PromptVisual narration={scene.narrationText ?? scene.visualPrompt ?? ""} index={index} format={format} />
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
      {captions && scene.words.length > 0 && (scene.videoSrc || scene.imageSrc || scene.visualEngine === "threejs") ? (
        <Captions scene={scene} format={format} offsetFrames={transitionInFrames} />
      ) : null}
    </AbsoluteFill>
  );
}

const brandFont = `${CAPTION_FONT_FAMILY}, "Noto Sans Tamil", "Noto Sans Devanagari", sans-serif`;

function Avatar({ brand, size }: { brand: VideoBrand; size: number }) {
  return brand.avatarSrc ? (
    <Img src={resolveSrc(brand.avatarSrc)} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", border: `${Math.round(size / 18)}px solid white` }} />
  ) : (
    <div style={{ width: size, height: size, borderRadius: "50%", background: brand.color, border: `${Math.round(size / 18)}px solid white`, display: "grid", placeItems: "center", fontFamily: brandFont, fontWeight: 800, fontSize: size * 0.42, color: "white" }}>
      {brand.name.slice(0, 1).toUpperCase()}
    </div>
  );
}

function BrandIntro({ brand, format }: { brand: VideoBrand; format: VideoFormat }) {
  const frame = useCurrentFrame();
  const pop = interpolate(frame, [0, 10, 16], [0.4, 1.12, 1], { extrapolateRight: "clamp" });
  const fade = interpolate(frame, [INTRO_FRAMES - 8, INTRO_FRAMES], [1, 0], { extrapolateLeft: "clamp" });
  const big = format === "SHORT" ? 1 : 0.8;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, white 0%, ${brand.color} 55%, #07111f 100%)`, opacity: fade, justifyContent: "center", alignItems: "center", gap: 40 * big }}>
      <Audio src={RISE_SFX} volume={0.28} />
      <div style={{ transform: `scale(${pop})` }}><Avatar brand={brand} size={320 * big} /></div>
      <div style={{ transform: `scale(${pop})`, fontFamily: brandFont, fontWeight: 800, fontSize: 120 * big, color: "white", WebkitTextStroke: "10px #101827", paintOrder: "stroke fill", textAlign: "center" }}>
        {brand.name}
      </div>
    </AbsoluteFill>
  );
}

function BrandFrame({ brand, format }: { brand: VideoBrand; format: VideoFormat }) {
  const edge = format === "SHORT" ? 18 : 14;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ border: `${edge}px solid ${brand.color}`, borderRadius: edge * 3, boxShadow: "inset 0 0 40px rgba(0,0,0,0.35)" }} />
      <div style={{ position: "absolute", top: edge * 3, left: edge * 3, display: "flex", alignItems: "center", gap: 18, padding: "10px 28px 10px 10px", borderRadius: 999, background: "rgba(0,0,0,0.45)" }}>
        <Avatar brand={brand} size={format === "SHORT" ? 96 : 72} />
        <span style={{ fontFamily: brandFont, fontWeight: 800, fontSize: format === "SHORT" ? 46 : 36, color: "white" }}>{brand.name}</span>
      </div>
    </AbsoluteFill>
  );
}

function BrandOutro({ brand, format }: { brand: VideoBrand; format: VideoFormat }) {
  const frame = useCurrentFrame();
  const rise = interpolate(frame, [0, 14], [56, 0], { extrapolateRight: "clamp" });
  const pulse = 1 + 0.025 * Math.sin((frame / FPS) * Math.PI * 2);
  const big = format === "SHORT" ? 1 : 0.75;
  const initials = brand.name.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "TK";
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 28%, #17395b 0%, #091321 48%, #030712 100%)", justifyContent: "center", alignItems: "center", gap: 34 * big, transform: `translateY(${rise}px)`, paddingInline: 72 }}>
      <Audio src={IMPACT_SFX} volume={0.24} />
      <div style={{ width: 220 * big, height: 220 * big, borderRadius: 56 * big, display: "grid", placeItems: "center", background: `linear-gradient(145deg, ${brand.color}, #10233c)`, border: "2px solid rgba(255,255,255,0.65)", boxShadow: "0 24px 80px rgba(0,0,0,0.42), 0 0 64px rgba(37,99,235,0.22)", transform: `scale(${pulse})` }}>
        <span style={{ fontFamily: brandFont, fontWeight: 900, fontSize: 104 * big, letterSpacing: "-0.08em", color: "white" }}>{initials}</span>
      </div>
      <div style={{ fontFamily: brandFont, fontWeight: 900, fontSize: 104 * big, color: "white", letterSpacing: "-0.045em", textAlign: "center" }}>{brand.name}</div>
      <div style={{ width: 150 * big, height: 7 * big, borderRadius: 99, background: "linear-gradient(90deg, #38bdf8, #60a5fa, #fbbf24)" }} />
      <div style={{ fontFamily: brandFont, fontWeight: 900, fontSize: 44 * big, color: "#bfdbfe", textAlign: "center", letterSpacing: "0.12em" }}>THE STORY BEHIND THE TREND</div>
      <div style={{ fontFamily: brandFont, fontWeight: 650, fontSize: 42 * big, color: "white", textAlign: "center", lineHeight: 1.25, paddingInline: 24 }}>{brand.cta}</div>
      <div style={{ fontFamily: brandFont, fontWeight: 800, fontSize: 34 * big, color: "#93c5fd", letterSpacing: "0.16em" }}>FOLLOW {brand.name.toUpperCase()}</div>
    </AbsoluteFill>
  );
}

export function LumenVideo({ format, scenes, captions, brand }: LumenVideoProps) {
  const slots = sceneSlots(scenes);
  const offset = brand ? INTRO_FRAMES : 0;
  const bodyEnd = offset + (slots.at(-1) ? slots.at(-1)!.from + slots.at(-1)!.durationInFrames : 0);
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {brand ? (
        <Sequence from={0} durationInFrames={INTRO_FRAMES}><BrandIntro brand={brand} format={format} /></Sequence>
      ) : null}
      {scenes.map((scene, index) => (
        <Sequence key={index} from={offset + slots[index].from} durationInFrames={slots[index].durationInFrames} premountFor={FPS}>
          <SceneView
            scene={scene}
            index={index}
            format={format}
            captions={captions}
            transitionInFrames={slots[index].transitionInFrames}
          />
          {brand ? <BrandFrame brand={brand} format={format} /> : null}
        </Sequence>
      ))}
      {brand ? (
        <Sequence from={bodyEnd} durationInFrames={OUTRO_FRAMES}><BrandOutro brand={brand} format={format} /></Sequence>
      ) : null}
    </AbsoluteFill>
  );
}
