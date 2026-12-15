import { describe, expect, it } from "vitest";
import { chooseKokoroVoiceProfile } from "./kokoroVoice";

describe("chooseKokoroVoiceProfile", () => {
  it("uses a lively American English profile for gaming and creator trends", () => {
    expect(chooseKokoroVoiceProfile("Gaming creator trend", "The streamer just broke the record!")).toEqual({ style: "energetic", voice: "am_adam", speed: 1.02 });
  });
  it("uses a slower profile for mysteries and dramatic reveals", () => {
    expect(chooseKokoroVoiceProfile("Mystery investigation", "The hidden secret was finally revealed.")).toEqual({ style: "cinematic", voice: "am_fenrir", speed: 0.94 });
  });
  it("defaults to a clear documentary narrator for explainers", () => {
    expect(chooseKokoroVoiceProfile("Technology explainer", "Here is how the new system works.")).toEqual({ style: "documentary", voice: "am_michael", speed: 0.94 });
  });
});