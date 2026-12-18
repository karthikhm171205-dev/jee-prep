import { describe, expect, it } from "vitest";
import { SEED_QUESTIONS } from "@/data/seedQuestions";
import { generate100BuiltInPresets } from "./seed";
import type { IQuestion } from "@/models";

describe("Built-In 100 Mock Test Generator", () => {
  it("generates 50 Mains papers (75 Qs, 300 marks), 25 Hybrid papers (75 Qs, 300 marks), and 25 Advanced papers (54 Qs, 198 marks)", () => {
    const fakeDocs = SEED_QUESTIONS.map((q, idx) => ({
      ...q,
      _id: `q-${idx}`,
    })) as unknown as IQuestion[];

    const presets = generate100BuiltInPresets(fakeDocs);
    expect(presets.length).toBe(100);

    const mainsOnly = presets.filter((p) => p.mode === "OFFICIAL_MAINS");
    const hybrid = presets.filter((p) => p.mode === "CUSTOM_HYBRID");
    const adv = presets.filter(
      (p) =>
        p.mode === "OFFICIAL_ADVANCED_P1" || p.mode === "OFFICIAL_ADVANCED_P2"
    );

    expect(mainsOnly.length).toBe(50);
    expect(hybrid.length).toBe(25);
    expect(adv.length).toBe(25);

    for (const p of mainsOnly) {
      expect(p.questions.length).toBe(75);
      const totalMarks = p.questions.reduce((acc, q) => acc + q.marksPositive, 0);
      expect(totalMarks).toBe(300);
    }

    for (const p of hybrid) {
      expect(p.questions.length).toBe(75);
      const totalMarks = p.questions.reduce((acc, q) => acc + q.marksPositive, 0);
      expect(totalMarks).toBe(300);
    }

    for (const p of adv) {
      expect(p.questions.length).toBe(54);
      const totalMarks = p.questions.reduce((acc, q) => acc + q.marksPositive, 0);
      expect(totalMarks).toBe(198);
    }
  });
});
