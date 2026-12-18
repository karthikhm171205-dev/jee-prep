import { describe, expect, it } from "vitest";
import { generateBuiltInTutorResponse } from "./tutor";
import type { QuestionDTO } from "@/types/jee";

const sampleQuestion: QuestionDTO = {
  _id: "q1",
  examType: "MAINS",
  year: 2024,
  shift: "27 Jan Shift 1",
  questionType: "SINGLE_CHOICE",
  subject: "PHYSICS",
  chapter: "Rotational Motion",
  microConcept: "Rolling without Slipping",
  questionText: "Solid sphere rolling down 30 degree incline.",
  options: [
    { id: "A", text: "$\\frac{5g}{7}$" },
    { id: "B", text: "$\\frac{5g}{14}$" },
  ],
  correctAnswer: "B",
  marksPositive: 4,
  marksNegative: 1,
  partialMarking: false,
  solution:
    "Use $a = \\frac{g\\sin\\theta}{1 + I/(MR^2)}$.\nFor solid sphere $I = \\frac{2}{5}MR^2$, so $a = \\frac{5g}{14}$.",
  difficulty: "EASY",
};

describe("Built-in AI Doubt Tutor", () => {
  it("provides a hint without spoiling the final answer option", () => {
    const reply = generateBuiltInTutorResponse(
      {
        question: sampleQuestion,
        selectedAnswer: "A",
        isCorrect: false,
        isPartiallyCorrect: false,
        marksAwarded: -1,
        timeSpentSeconds: 25,
        telemetryCategory: "RUSHED_WRONG",
      },
      "Give me a hint"
    );
    expect(reply).toContain("Rolling without Slipping");
    expect(reply).toContain("spoiler-free hint");
    expect(reply).not.toContain("5g}{14}");
  });

  it("renders clean unicode arrows without HTML entity leaks in formula revision", () => {
    const reply = generateBuiltInTutorResponse(
      {
        question: sampleQuestion,
        selectedAnswer: "A",
        isCorrect: false,
        isPartiallyCorrect: false,
        marksAwarded: -1,
        timeSpentSeconds: 25,
        telemetryCategory: "RUSHED_WRONG",
      },
      "Key formula and concept?"
    );
    expect(reply).toContain("→");
    expect(reply).not.toContain("&rarr;");
  });

  it("diagnoses rushed negative-marking mistakes and breaks down steps", () => {
    const reply = generateBuiltInTutorResponse(
      {
        question: sampleQuestion,
        selectedAnswer: "A",
        isCorrect: false,
        isPartiallyCorrect: false,
        marksAwarded: -1,
        timeSpentSeconds: 25,
        telemetryCategory: "RUSHED_WRONG",
      },
      "Why was my answer wrong?"
    );
    expect(reply).toContain("Rushed & Wrong");
    expect(reply).toContain("Step 1:");
    expect(reply).toContain("**B**");
  });
});
