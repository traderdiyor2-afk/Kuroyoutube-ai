import { useCurrentFrame } from "remotion";

export type KuroSilhouetteVariant = "wanderer" | "sage" | "thinker";

const SHAPES: Record<KuroSilhouetteVariant, { head: string; body: string; accent?: string }> = {
  wanderer: {
    head: "M158 112 C146 64 176 27 224 26 C270 27 292 65 278 120 C258 92 233 76 204 76 C190 94 176 105 158 112Z",
    body: "M170 230 C135 250 112 300 106 380 L86 570 C84 602 112 618 132 590 L178 420 L188 340 L196 500 L176 670 L238 670 L235 475 L252 340 L280 565 C286 598 318 600 322 568 L300 365 C292 295 270 250 238 230Z",
  },
  sage: {
    head: "M151 115 C146 59 179 25 220 25 C270 25 294 66 282 126 C259 93 237 83 207 83 C187 100 169 111 151 115Z",
    body: "M145 230 Q210 205 275 230 L305 410 L278 680 L235 680 L210 480 L185 680 L142 680 L115 410Z",
    accent: "M145 260 Q210 300 275 260",
  },
  thinker: {
    head: "M160 112 C150 65 178 31 220 29 C262 31 286 66 278 115 C254 93 235 82 204 82 C187 99 174 108 160 112Z",
    body: "M160 235 Q210 210 260 235 L285 420 L260 680 L222 680 L210 495 L198 680 L160 680 L135 420Z",
    accent: "M160 260 L110 390 M260 260 L310 390",
  },
};

function viseme(word: string): "round" | "wide" | "open" {
  if (/[ou]/i.test(word)) return "round";
  if (/[iey]/i.test(word)) return "wide";
  return "open";
}

/** Reusable KURO editorial silhouette with restrained idle motion and word-timed mouth cues. */
export function KuroSilhouette({
  frame,
  speaking = false,
  word = "",
  variant = "wanderer",
}: {
  frame?: number;
  speaking?: boolean;
  word?: string;
  variant?: KuroSilhouetteVariant;
}) {
  const localFrame = useCurrentFrame();
  const f = frame ?? localFrame;
  const bob = Math.sin(f / 13) * 5;
  const sway = Math.sin(f / 27) * 2.5;
  const shape = SHAPES[variant];
  const mouthHeight = speaking
    ? viseme(word) === "round"
      ? 9
      : viseme(word) === "wide"
        ? 4
        : 7 + Math.abs(Math.sin(f / 2.8)) * 5
    : 2;

  return (
    <svg viewBox="0 0 420 720" width="100%" height="100%" role="img" aria-label={`KURO ${variant} silhouette`}>
      <g transform={`translate(0 ${bob}) rotate(${sway} 210 360)`}>
        <ellipse cx="212" cy="690" rx="150" ry="18" fill="rgba(20,19,17,.13)" />
        <path d={shape.body} fill="#171614" />
        {shape.accent ? <path d={shape.accent} fill="none" stroke="#171614" strokeWidth="24" strokeLinecap="round" /> : null}
        <path d="M158 112 C156 47 258 32 278 108 C292 162 267 221 221 230 C174 224 145 171 158 112Z" fill="#171614" />
        <path d={shape.head} fill="#171614" />
        {speaking ? (
          <ellipse cx="220" cy="178" rx="13" ry={mouthHeight} fill="#e9dfca" />
        ) : (
          <path d="M207 178 Q220 181 233 178" stroke="#e9dfca" strokeWidth="3" fill="none" strokeLinecap="round" />
        )}
        <path d="M178 670 L176 702 L250 702 L238 670Z" fill="#171614" />
      </g>
    </svg>
  );
}
