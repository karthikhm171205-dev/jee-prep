import { describe, expect, it } from "vitest";
import {
  buildAnalyticsReport,
  evaluateQuestionResponse,
} from "./scoring";
import type { QuestionDTO } from "@/types/jee";

const mainsMcq: QuestionDTO = {
  _id: "q1",
  examType: "MAINS",
  year: 2024,
  questionType: "SINGLE_CHOICE",
  subject: "PHYSICS",
  chapter: "Rotational Motion",
  microConcept: "Rolling without Slipping",
  questionText: "Test Q1",
  options: [
    { id: "A", text: "1" },
    { id: "B", text: "2" },
  ],
  correctAnswer: "B",
  marksPositive: 4,
  marksNegative: 1,
  partialMarking: false,
  difficulty: "EASY",
};

const mainsNumerical: QuestionDTO = {
  _id: "q2",
  examType: "MAINS",
  year: 2024,
  questionType: "NUMERICAL",
  subject: "PHYSICS",
  chapter: "Current Electricity",
  microConcept: "Wheatstone Bridge",
  questionText: "Test Q2",
  options: [],
  correctAnswer: 10,
  marksPositive: 4,
  marksNegative: 1,
  partialMarking: false,
  difficulty: "EASY",
};

const advMulti: QuestionDTO = {
  _id: "q3",
  examType: "ADVANCED",
  year: 2022,
  questionType: "MULTIPLE_CHOICE",
  subject: "MATHEMATICS",
  chapter: "Differential Equations",
  microConcept: "Integrating Factor",
  questionText: "Test Q3",
  options: [
    { id: "A", text: "1" },
    { id: "B", text: "2" },
    { id: "C", text: "3" },
    { id: "D", text: "4" },
  ],
  correctAnswer: ["A", "B", "C", "D"],
  marksPositive: 4,
  marksNegative: 2,
  partialMarking: true,
  difficulty: "HARD",
};

describe("JEE Scoring Engine", () => {
  it("evaluates JEE Main MCQ (+4 / -1 / 0) and respects Answered & Marked for Review", () => {
    const correctRes = evaluateQuestionResponse(
      {
        question: mainsMcq,
        selectedAnswer: "B",
        ntaStatus: "ANSWERED_AND_MARKED",
        timeSpentSeconds: 40,
      },
      "OFFICIAL_MAINS"
    );
    expect(correctRes.isCorrect).toBe(true);
    expect(correctRes.marksAwarded).toBe(4);
    expect(correctRes.telemetryCategory).toBe("FAST_ACCURATE");

    const wrongRes = evaluateQuestionResponse(
      {
        question: mainsMcq,
        selectedAnswer: "A",
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 30,
      },
      "OFFICIAL_MAINS"
    );
    expect(wrongRes.isCorrect).toBe(false);
    expect(wrongRes.marksAwarded).toBe(-1);
    expect(wrongRes.telemetryCategory).toBe("RUSHED_WRONG");

    // Marked for review without ANSWERED_AND_MARKED is NOT evaluated
    const unattemptedRes = evaluateQuestionResponse(
      {
        question: mainsMcq,
        selectedAnswer: null,
        ntaStatus: "MARKED_FOR_REVIEW",
        timeSpentSeconds: 110,
      },
      "OFFICIAL_MAINS"
    );
    expect(unattemptedRes.isAttempted).toBe(false);
    expect(unattemptedRes.marksAwarded).toBe(0);
    expect(unattemptedRes.telemetryCategory).toBe("OVERTIME_UNATTEMPTED");
  });

  it("evaluates JEE Main Numerical with nearest-integer rounding and -1 negative", () => {
    const roundedHit = evaluateQuestionResponse(
      {
        question: mainsNumerical,
        selectedAnswer: "10.2",
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 120,
      },
      "OFFICIAL_MAINS"
    );
    expect(roundedHit.isCorrect).toBe(true);
    expect(roundedHit.marksAwarded).toBe(4);
    expect(roundedHit.telemetryCategory).toBe("SLOW_ACCURATE");

    const wrongNum = evaluateQuestionResponse(
      {
        question: mainsNumerical,
        selectedAnswer: "12",
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 60,
      },
      "OFFICIAL_MAINS"
    );
    expect(wrongNum.marksAwarded).toBe(-1);
  });

  it("evaluates JEE Advanced Multiple Correct partial marking (+4/+3/+2/+1/-2/0)", () => {
    const all4 = evaluateQuestionResponse(
      {
        question: advMulti,
        selectedAnswer: ["A", "B", "C", "D"],
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 90,
      },
      "CUSTOM_HYBRID"
    );
    expect(all4.marksAwarded).toBe(4);
    expect(all4.isCorrect).toBe(true);

    const threeOfFour = evaluateQuestionResponse(
      {
        question: advMulti,
        selectedAnswer: ["A", "B", "D"],
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 90,
      },
      "CUSTOM_HYBRID"
    );
    expect(threeOfFour.marksAwarded).toBe(3);
    expect(threeOfFour.isPartiallyCorrect).toBe(true);

    const twoOfFour = evaluateQuestionResponse(
      {
        question: advMulti,
        selectedAnswer: ["A", "C"],
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 90,
      },
      "CUSTOM_HYBRID"
    );
    expect(twoOfFour.marksAwarded).toBe(2);

    const oneOfFour = evaluateQuestionResponse(
      {
        question: advMulti,
        selectedAnswer: ["B"],
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 90,
      },
      "CUSTOM_HYBRID"
    );
    expect(oneOfFour.marksAwarded).toBe(1);

    const wrongSubset = evaluateQuestionResponse(
      {
        question: { ...advMulti, correctAnswer: ["A", "B", "C"] },
        selectedAnswer: ["A", "D"],
        ntaStatus: "ANSWERED",
        timeSpentSeconds: 30,
      },
      "CUSTOM_HYBRID"
    );
    expect(wrongSubset.marksAwarded).toBe(-2);
    expect(wrongSubset.telemetryCategory).toBe("RUSHED_WRONG");
  });

  it("ranks weakest concepts by negative marks and accuracy", () => {
    const items = [
      {
        question: mainsMcq,
        selectedAnswer: "A",
        ntaStatus: "ANSWERED" as const,
        timeSpentSeconds: 210,
      },
      {
        question: mainsNumerical,
        selectedAnswer: 10,
        ntaStatus: "ANSWERED" as const,
        timeSpentSeconds: 50,
      },
    ].map((item) => ({
      ...item,
      scored: evaluateQuestionResponse(item, "CUSTOM_HYBRID"),
    }));

    const report = buildAnalyticsReport(items, ["PHYSICS"]);
    expect(report.totalScore).toBe(3);
    expect(report.maxScore).toBe(8);
    expect(report.topWeakestConcepts[0].microConcept).toBe(
      "Rolling without Slipping"
    );
    expect(report.topWeakestConcepts[0].negativeMarksLost).toBe(1);
    expect(report.topWeakestConcepts[0].avgTimeSeconds).toBe(210);
  });
});
