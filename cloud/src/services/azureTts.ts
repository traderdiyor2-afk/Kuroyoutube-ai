import { PipelineError, errorMessage } from "@/lib/errors";
import type { SpeechResult, WordTiming } from "./ttsGenerator";

/** Azure Speech F0 real-time neural TTS. F0 includes 500k chars/month; no paid tier is selected here. */
export async function synthesizeAzure(text: string, voice: string, timeoutMs = 45_000): Promise<SpeechResult> {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) throw new PipelineError("PROVIDER", "Azure Speech is not configured (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION).");
  const safeVoice = /^[A-Za-z0-9-]+$/.test(voice) ? voice : "en-US-GuyNeural";
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="${safeVoice}">${escaped}</voice></speak>`;
  let response: Response;
  try {
    response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3", "User-Agent": "TrendKuro-Autopilot" },
      body: ssml,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new PipelineError("PROVIDER", "Azure Speech request failed: " + errorMessage(error), { cause: error });
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new PipelineError("PROVIDER", `Azure Speech returned ${response.status}: ${detail.slice(0, 180)}`);
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new PipelineError("PROVIDER", "Azure Speech returned empty audio.");
  const durationSeconds = Math.round((audio.length * 8 / 96_000) * 100) / 100;
  const words = text.trim().split(/\\s+/).filter(Boolean);
  const weight = words.reduce((sum, word) => sum + word.length + 1, 0) || 1;
  let cursor = 0;
  const wordTimings: WordTiming[] = words.map(word => {
    const span = durationSeconds * 1000 * (word.length + 1) / weight;
    const item = { word, startMs: Math.round(cursor), endMs: Math.round(cursor + span) };
    cursor += span;
    return item;
  });
  return { audio, contentType: "audio/mpeg", durationSeconds, wordTimings, voice: "azure:" + safeVoice };
}
