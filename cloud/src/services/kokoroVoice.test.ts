import { describe, expect, it } from "vitest";
import { chooseKokoroVoiceProfile } from "./kokoroVoice";

describe("chooseKokoroVoiceProfile", () => {
  it("uses a lively American English profile for gaming and creator trends", () => {
    expect(chooseKokoroVoiceProfile("Gaming creator trend", "The streamer just broke the record!")).toEqual({ style: "energetic", voice: "af_bella", speed: 1.07 });
  });
  it("uses a slower profile for mysteries and dramatic reveals", () => {
    expect(chooseKokoroVoiceProfile("Mystery investigation", "The hidden secret was finally revealed.")).toEqual({ style: "cinematic", voice: "am_fenrir", speed: 0.96 });
  });
  it("defaults to a clear documentary narrator for explainers", () => {
    expect(chooseKokoroVoiceProfile("Technology explainer", "Here is how the new system works.")).toEqual({ style: "documentary", voice: "af_heart", speed: 1 });
  });
});