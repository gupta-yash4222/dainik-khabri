import { describe, expect, it } from "vitest";
import { acceptCorrection } from "./proofread";

describe("acceptCorrection", () => {
  const original = "दिल्ली मे आज से मेट्रो की नई लाईन शुरू हुई है।";

  it("keeps a grammar-only correction and drops no-op changes", () => {
    const result = acceptCorrection(original, "दिल्ली में आज से मेट्रो की नई लाइन शुरू हुई है।", [
      { from: "मे", to: "में", why: "" },
      { from: "आज", to: "आज", why: "" },
    ]);
    expect(result.corrected).toBe("दिल्ली में आज से मेट्रो की नई लाइन शुरू हुई है।");
    expect(result.changes).toHaveLength(1);
  });

  it("keeps her text when the AI rewrote or shortened it", () => {
    expect(acceptCorrection(original, "मेट्रो शुरू।", [{ from: "x", to: "y", why: "" }])).toEqual({
      corrected: original,
      changes: [],
    });
  });
});
