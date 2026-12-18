import { describe, expect, it } from "vitest";
import { SEED_QUESTIONS } from "./seedQuestions";
import { validateQuestionPayload } from "@/lib/seed";

describe("Seed PYQ Dataset Integrity", () => {
  it("contains 150 questions (50 Physics, 50 Chemistry, 50 Mathematics; 90 Mains, 60 Advanced)", () => {
    expect(SEED_QUESTIONS.length).toBe(150);
    expect(
      SEED_QUESTIONS.filter((q) => q.subject === "PHYSICS").length
    ).toBe(50);
    expect(
      SEED_QUESTIONS.filter((q) => q.subject === "CHEMISTRY").length
    ).toBe(50);
    expect(
      SEED_QUESTIONS.filter((q) => q.subject === "MATHEMATICS").length
    ).toBe(50);
    expect(
      SEED_QUESTIONS.filter((q) => q.examType === "MAINS").length
    ).toBe(90);
    expect(
      SEED_QUESTIONS.filter((q) => q.examType === "ADVANCED").length
    ).toBe(60);
  });

  it("passes payload validation and covers Mains, Advanced, and all 3 question types", () => {
    for (const q of SEED_QUESTIONS) {
      const res = validateQuestionPayload(q);
      expect(res.valid).toBe(true);
      expect(q.microConcept.length).toBeGreaterThan(2);
    }

    expect(
      SEED_QUESTIONS.some((q) => q.questionType === "SINGLE_CHOICE")
    ).toBe(true);
    expect(
      SEED_QUESTIONS.some((q) => q.questionType === "MULTIPLE_CHOICE")
    ).toBe(true);
    expect(SEED_QUESTIONS.some((q) => q.questionType === "NUMERICAL")).toBe(
      true
    );
  });
});
