import { describe, expect, it } from "vitest";
import { SEED_QUESTIONS } from "./seedQuestions";
import { validateQuestionPayload } from "@/lib/seed";

describe("Seed PYQ Dataset Integrity", () => {
  it("contains 30 questions (10 Physics, 10 Chemistry, 10 Mathematics)", () => {
    expect(SEED_QUESTIONS.length).toBe(30);
    expect(
      SEED_QUESTIONS.filter((q) => q.subject === "PHYSICS").length
    ).toBe(10);
    expect(
      SEED_QUESTIONS.filter((q) => q.subject === "CHEMISTRY").length
    ).toBe(10);
    expect(
      SEED_QUESTIONS.filter((q) => q.subject === "MATHEMATICS").length
    ).toBe(10);
  });

  it("passes payload validation and covers Mains, Advanced, and all 3 question types", () => {
    for (const q of SEED_QUESTIONS) {
      const res = validateQuestionPayload(q);
      expect(res.valid).toBe(true);
      expect(q.microConcept.length).toBeGreaterThan(2);
    }

    expect(SEED_QUESTIONS.some((q) => q.examType === "MAINS")).toBe(true);
    expect(SEED_QUESTIONS.some((q) => q.examType === "ADVANCED")).toBe(true);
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
