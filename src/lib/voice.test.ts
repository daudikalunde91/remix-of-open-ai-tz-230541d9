import { describe, expect, it } from "vitest";
import { AI_VOICES, resolveVoice, speechText } from "./voice";
describe("AI voices", () => {
  it("offers the four requested distinct voices for narration and Live", () => {
    expect(AI_VOICES.map((voice) => voice.name)).toEqual(["Neema", "Amani", "Baraka", "Juma"]);
    expect(new Set(AI_VOICES.map((voice) => voice.narration)).size).toBe(4);
    expect(new Set(AI_VOICES.map((voice) => voice.live)).size).toBe(4);
  });
  it("resolves a selected voice and safely defaults unknown input", () => {
    expect(resolveVoice("juma").live).toBe("ash");
    expect(resolveVoice({ live: "untrusted" }).id).toBe("neema");
  });
  it("removes code and markdown without dropping spoken content", () => {
    expect(speechText("### Hello **Asha** [Google](https://google.com)\n```quiz\n{\"answer\":0}\n```" )).toBe("Hello Asha Google");
  });
});
