import { PipelineError, errorMessage } from "@/lib/errors";
import type { SpeechResult, WordTiming } from "./ttsGenerator";

const MODEL = "canopylabs/orpheus-v1-english";
const VOICE = "troy";
const MAX_INPUT = 200;

function splitText(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const words = sentence.trim().split(/\s+/).filter(Boolean);
    for (const word of words) {
      if (word.length > MAX_INPUT) throw new PipelineError("CONFLICT", "A single narration word exceeds Groq TTS's 200-character limit.");
      const next = current ? `${current} ${word}` : word;
      if (next.length > MAX_INPUT) {
        if (current) chunks.push(current);
        current = word;
      } else current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function readWav(bytes: Buffer): { pcm: Buffer; sampleRate: number; channels: number; bits: number } {
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") {
    throw new PipelineError("PROVIDER", "Groq TTS returned an invalid WAV file.");
  }
  let offset = 12;
  let sampleRate = 0, channels = 0, bits = 0;
  let pcm: Buffer | undefined;
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) break;
    if (id === "fmt " && size >= 16) {
      channels = bytes.readUInt16LE(start + 2);
      sampleRate = bytes.readUInt32LE(start + 4);
      bits = bytes.readUInt16LE(start + 14);
    } else if (id === "data") pcm = bytes.subarray(start, start + size);
    offset = start + size + (size % 2);
  }
  if (!pcm || !sampleRate || !channels || !bits) throw new PipelineError("PROVIDER", "Groq TTS WAV is missing audio format data.");
  return { pcm, sampleRate, channels, bits };
}

function makeWav(pcm: Buffer, sampleRate: number, channels: number, bits: number): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * bits / 8, 28);
  header.writeUInt16LE(channels * bits / 8, 32); header.writeUInt16LE(bits, 34);
  header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export async function synthesizeGroq(text: string, voice = "groq:troy", timeoutMs = 90_000): Promise<SpeechResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new PipelineError("PROVIDER", "GROQ_API_KEY is not configured for Groq TTS.");
  const parts: Buffer[] = [];
  let format: ReturnType<typeof readWav> | undefined;
  for (const input of splitText(text)) {
    let response: Response;
    try {
      response = await fetch("https://api.groq.com/openai/v1/audio/speech", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model: MODEL, voice: VOICE, input, response_format: "wav" }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new PipelineError("PROVIDER", `Groq TTS request failed: ${errorMessage(error)}`, { cause: error });
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new PipelineError("PROVIDER", `Groq TTS returned ${response.status}: ${detail.slice(0, 180)}`);
    }
    const wav = readWav(Buffer.from(await response.arrayBuffer()));
    if (format && (format.sampleRate !== wav.sampleRate || format.channels !== wav.channels || format.bits !== wav.bits)) {
      throw new PipelineError("PROVIDER", "Groq TTS returned inconsistent WAV formats between narration chunks.");
    }
    format = wav;
    parts.push(wav.pcm);
  }
  if (!format || !parts.length) throw new PipelineError("PROVIDER", "Groq TTS returned no audio.");
  const pcm = Buffer.concat(parts);
  const bytesPerSecond = format.sampleRate * format.channels * format.bits / 8;
  const durationSeconds = Math.round((pcm.length / bytesPerSecond) * 100) / 100;
  const words = text.split(/\s+/).filter(Boolean);
  const totalWeight = words.reduce((sum, word) => sum + word.length + 1, 0);
  let cursor = 0;
  const wordTimings: WordTiming[] = words.map(word => {
    const span = durationSeconds * 1000 * (word.length + 1) / totalWeight;
    const timing = { word, startMs: Math.round(cursor), endMs: Math.round(cursor + span) };
    cursor += span;
    return timing;
  });
  return { audio: makeWav(pcm, format.sampleRate, format.channels, format.bits), contentType: "audio/wav", durationSeconds, wordTimings, voice };
}
