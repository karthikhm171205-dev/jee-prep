import { describe, expect, it } from "vitest";
import { SEED_QUESTIONS } from "@/data/seedQuestions";
import { generate100BuiltInPresets } from "./seed";
import type { IQuestion } from "@/models";

describe("Built-In 100 Mock Test Generator", () => {
  it("generates exactly 100 tests: 50 Mains-only and 50 Hybrid/Advanced", () => {
    const fakeDocs = SEED_QUESTIONS.map((q, idx) => ({
      ...q,
      _id: `q-${idx}`,
    })) as unknown as IQuestion[];

    const presets = generate100BuiltInPresets(fakeDocs);
    expect(presets.length).toBe(100);

    const mainsOnly = presets.filter((p) => p.mode === "OFFICIAL_MAINS");
    const hybridOrAdv = presets.filter(
      (p) =>
        p.mode === "CUSTOM_HYBRID" ||
        p.mode === "OFFICIAL_ADVANCED_P1" ||
        p.mode === "OFFICIAL_ADVANCED_P2"
    );

    expect(mainsOnly.length).toBe(50);
    expect(hybridOrAdv.length).toBe(50);
    for (const p of presets) {
      expect(p.questions.length).toBeGreaterThan(0);
    }
  });
});
