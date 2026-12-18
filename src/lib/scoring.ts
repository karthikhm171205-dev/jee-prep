import type {
  AnalyticsReportDTO,
  AnswerValue,
  ExamComparisonBreakdown,
  ExamType,
  NTAStatus,
  QuestionDTO,
  Subject,
  SubjectBreakdown,
  TelemetryCategory,
  TelemetrySummary,
  TestMode,
  WeakConceptItem,
} from "@/types/jee";

export interface ResponseForScoring {
  question: QuestionDTO;
  selectedAnswer: AnswerValue;
  ntaStatus: NTAStatus;
  timeSpentSeconds: number;
}

export interface ScoredQuestionResult {
  isAttempted: boolean;
  isCorrect: boolean;
  isPartiallyCorrect: boolean;
  marksAwarded: number;
  maxMarks: number;
  telemetryCategory: TelemetryCategory;
}

export function isResponseAttempted(
  selectedAnswer: AnswerValue,
  ntaStatus: NTAStatus
): boolean {
  if (
    ntaStatus !== "ANSWERED" &&
    ntaStatus !== "ANSWERED_AND_MARKED"
  ) {
    return false;
  }
  if (selectedAnswer === null || selectedAnswer === undefined) return false;
  if (Array.isArray(selectedAnswer)) return selectedAnswer.length > 0;
  if (typeof selectedAnswer === "string") return selectedAnswer.trim().length > 0;
  if (typeof selectedAnswer === "number") return !Number.isNaN(selectedAnswer);
  return false;
}

export function getEffectiveMarkingRule(
  question: QuestionDTO,
  testMode: TestMode
): {
  marksPositive: number;
  marksNegative: number;
  partialMarking: boolean;
  roundNumericalToInteger: boolean;
} {
  if (testMode === "OFFICIAL_MAINS") {
    return {
      marksPositive: 4,
      marksNegative: 1,
      partialMarking: false,
      roundNumericalToInteger: true,
    };
  }

  return {
    marksPositive: question.marksPositive,
    marksNegative: question.marksNegative,
    partialMarking:
      question.questionType === "MULTIPLE_CHOICE"
        ? question.partialMarking
        : false,
    roundNumericalToInteger: question.examType === "MAINS",
  };
}

export function classifyTelemetry(params: {
  isAttempted: boolean;
  isCorrect: boolean;
  isPartiallyCorrect: boolean;
  timeSpentSeconds: number;
  examType: ExamType;
}): TelemetryCategory {
  const {
    isAttempted,
    isCorrect,
    isPartiallyCorrect,
    timeSpentSeconds,
    examType,
  } = params;

  const fastThreshold = examType === "ADVANCED" ? 120 : 90;
  const rushedThreshold = 45;
  const overtimeThreshold = 90;

  if (!isAttempted) {
    return timeSpentSeconds >= overtimeThreshold
      ? "OVERTIME_UNATTEMPTED"
      : "NORMAL_UNATTEMPTED";
  }

  if (isCorrect || isPartiallyCorrect) {
    return timeSpentSeconds <= fastThreshold
      ? "FAST_ACCURATE"
      : "SLOW_ACCURATE";
  }

  return timeSpentSeconds <= rushedThreshold ? "RUSHED_WRONG" : "NORMAL_WRONG";
}

export function evaluateQuestionResponse(
  input: ResponseForScoring,
  testMode: TestMode
): ScoredQuestionResult {
  const { question, selectedAnswer, ntaStatus, timeSpentSeconds } = input;
  const rule = getEffectiveMarkingRule(question, testMode);
  const maxMarks = rule.marksPositive;

  const isAttempted = isResponseAttempted(selectedAnswer, ntaStatus);
  if (!isAttempted) {
    return {
      isAttempted: false,
      isCorrect: false,
      isPartiallyCorrect: false,
      marksAwarded: 0,
      maxMarks,
      telemetryCategory: classifyTelemetry({
        isAttempted: false,
        isCorrect: false,
        isPartiallyCorrect: false,
        timeSpentSeconds,
        examType: question.examType,
      }),
    };
  }

  let isCorrect = false;
  let isPartiallyCorrect = false;
  let marksAwarded = 0;

  if (question.questionType === "SINGLE_CHOICE") {
    const selected = String(selectedAnswer).trim().toUpperCase();
    const expected = String(question.correctAnswer ?? "").trim().toUpperCase();
    if (selected === expected) {
      isCorrect = true;
      marksAwarded = rule.marksPositive;
    } else {
      marksAwarded = -Math.abs(rule.marksNegative);
    }
  } else if (question.questionType === "MULTIPLE_CHOICE") {
    const selectedSet = new Set(
      (Array.isArray(selectedAnswer) ? selectedAnswer : [String(selectedAnswer)])
        .map((s) => String(s).trim().toUpperCase())
        .filter(Boolean)
    );
    const correctArr = Array.isArray(question.correctAnswer)
      ? question.correctAnswer.map((s) => String(s).trim().toUpperCase())
      : [String(question.correctAnswer ?? "").trim().toUpperCase()];
    const correctSet = new Set(correctArr);

    let hasWrongOption = false;
    for (const opt of selectedSet) {
      if (!correctSet.has(opt)) {
        hasWrongOption = true;
        break;
      }
    }

    if (hasWrongOption) {
      marksAwarded = -Math.abs(rule.marksNegative);
    } else if (selectedSet.size === correctSet.size) {
      isCorrect = true;
      marksAwarded = rule.marksPositive;
    } else if (rule.partialMarking) {
      isPartiallyCorrect = true;
      if (correctSet.size === 4 && selectedSet.size === 3) {
        marksAwarded = 3;
      } else if (correctSet.size >= 3 && selectedSet.size === 2) {
        marksAwarded = 2;
      } else if (correctSet.size >= 2 && selectedSet.size === 1) {
        marksAwarded = 1;
      } else {
        marksAwarded = Math.min(selectedSet.size, rule.marksPositive);
      }
    } else {
      marksAwarded = -Math.abs(rule.marksNegative);
    }
  } else if (question.questionType === "NUMERICAL") {
    const parsedUser =
      typeof selectedAnswer === "number"
        ? selectedAnswer
        : Number(String(selectedAnswer).trim());
    const parsedExpected = Number(question.correctAnswer);

    if (Number.isNaN(parsedUser) || Number.isNaN(parsedExpected)) {
      marksAwarded = -Math.abs(rule.marksNegative);
    } else if (rule.roundNumericalToInteger) {
      if (Math.round(parsedUser) === Math.round(parsedExpected)) {
        isCorrect = true;
        marksAwarded = rule.marksPositive;
      } else {
        marksAwarded = -Math.abs(rule.marksNegative);
      }
    } else {
      if (Math.abs(parsedUser - parsedExpected) <= 0.01) {
        isCorrect = true;
        marksAwarded = rule.marksPositive;
      } else {
        marksAwarded = -Math.abs(rule.marksNegative);
      }
    }
  }

  return {
    isAttempted: true,
    isCorrect,
    isPartiallyCorrect,
    marksAwarded,
    maxMarks,
    telemetryCategory: classifyTelemetry({
      isAttempted: true,
      isCorrect,
      isPartiallyCorrect,
      timeSpentSeconds,
      examType: question.examType,
    }),
  };
}

export function buildAnalyticsReport(
  items: Array<ResponseForScoring & { scored: ScoredQuestionResult }>,
  subjects: Subject[]
): AnalyticsReportDTO {
  let totalScore = 0;
  let maxScore = 0;
  let totalTimeSpentSeconds = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let partialCount = 0;
  let unattemptedCount = 0;

  const telemetrySummary: TelemetrySummary = {
    FAST_ACCURATE: 0,
    SLOW_ACCURATE: 0,
    RUSHED_WRONG: 0,
    OVERTIME_UNATTEMPTED: 0,
    NORMAL_WRONG: 0,
    NORMAL_UNATTEMPTED: 0,
  };

  const subjectMap = new Map<
    Subject,
    {
      score: number;
      maxScore: number;
      correct: number;
      incorrect: number;
      partial: number;
      unattempted: number;
      totalQuestions: number;
      timeSpent: number;
      mainsScore: number;
      mainsMaxScore: number;
      mainsCorrect: number;
      mainsAttempted: number;
      mainsTotal: number;
      advancedScore: number;
      advancedMaxScore: number;
      advancedCorrect: number;
      advancedAttempted: number;
      advancedTotal: number;
    }
  >();

  for (const subj of subjects) {
    subjectMap.set(subj, {
      score: 0,
      maxScore: 0,
      correct: 0,
      incorrect: 0,
      partial: 0,
      unattempted: 0,
      totalQuestions: 0,
      timeSpent: 0,
      mainsScore: 0,
      mainsMaxScore: 0,
      mainsCorrect: 0,
      mainsAttempted: 0,
      mainsTotal: 0,
      advancedScore: 0,
      advancedMaxScore: 0,
      advancedCorrect: 0,
      advancedAttempted: 0,
      advancedTotal: 0,
    });
  }

  const examMap = new Map<
    ExamType,
    {
      score: number;
      maxScore: number;
      correct: number;
      incorrect: number;
      partial: number;
      unattempted: number;
      totalQuestions: number;
    }
  >([
    [
      "MAINS",
      {
        score: 0,
        maxScore: 0,
        correct: 0,
        incorrect: 0,
        partial: 0,
        unattempted: 0,
        totalQuestions: 0,
      },
    ],
    [
      "ADVANCED",
      {
        score: 0,
        maxScore: 0,
        correct: 0,
        incorrect: 0,
        partial: 0,
        unattempted: 0,
        totalQuestions: 0,
      },
    ],
  ]);

  const conceptMap = new Map<
    string,
    {
      subject: Subject;
      chapter: string;
      microConcept: string;
      totalQuestions: number;
      correctCount: number;
      incorrectCount: number;
      unattemptedCount: number;
      negativeMarksLost: number;
      marksObtained: number;
      maxMarks: number;
      totalTime: number;
      overtimeUnattempted: number;
    }
  >();

  for (const item of items) {
    const { question, scored, timeSpentSeconds } = item;
    totalScore += scored.marksAwarded;
    maxScore += scored.maxMarks;
    totalTimeSpentSeconds += timeSpentSeconds;

    telemetrySummary[scored.telemetryCategory] += 1;

    if (!scored.isAttempted) {
      unattemptedCount += 1;
    } else if (scored.isCorrect) {
      correctCount += 1;
    } else if (scored.isPartiallyCorrect) {
      partialCount += 1;
    } else {
      incorrectCount += 1;
    }

    // Subject aggregation
    if (!subjectMap.has(question.subject)) {
      subjectMap.set(question.subject, {
        score: 0,
        maxScore: 0,
        correct: 0,
        incorrect: 0,
        partial: 0,
        unattempted: 0,
        totalQuestions: 0,
        timeSpent: 0,
        mainsScore: 0,
        mainsMaxScore: 0,
        mainsCorrect: 0,
        mainsAttempted: 0,
        mainsTotal: 0,
        advancedScore: 0,
        advancedMaxScore: 0,
        advancedCorrect: 0,
        advancedAttempted: 0,
        advancedTotal: 0,
      });
    }
    const sEntry = subjectMap.get(question.subject)!;
    sEntry.score += scored.marksAwarded;
    sEntry.maxScore += scored.maxMarks;
    sEntry.totalQuestions += 1;
    sEntry.timeSpent += timeSpentSeconds;

    if (!scored.isAttempted) sEntry.unattempted += 1;
    else if (scored.isCorrect) sEntry.correct += 1;
    else if (scored.isPartiallyCorrect) sEntry.partial += 1;
    else sEntry.incorrect += 1;

    if (question.examType === "MAINS") {
      sEntry.mainsTotal += 1;
      sEntry.mainsMaxScore += scored.maxMarks;
      sEntry.mainsScore += scored.marksAwarded;
      if (scored.isAttempted) sEntry.mainsAttempted += 1;
      if (scored.isCorrect) sEntry.mainsCorrect += 1;
    } else {
      sEntry.advancedTotal += 1;
      sEntry.advancedMaxScore += scored.maxMarks;
      sEntry.advancedScore += scored.marksAwarded;
      if (scored.isAttempted) sEntry.advancedAttempted += 1;
      if (scored.isCorrect) sEntry.advancedCorrect += 1;
    }

    // Exam Type aggregation
    const eEntry = examMap.get(question.examType)!;
    eEntry.score += scored.marksAwarded;
    eEntry.maxScore += scored.maxMarks;
    eEntry.totalQuestions += 1;
    if (!scored.isAttempted) eEntry.unattempted += 1;
    else if (scored.isCorrect) eEntry.correct += 1;
    else if (scored.isPartiallyCorrect) eEntry.partial += 1;
    else eEntry.incorrect += 1;

    // Micro-Concept aggregation
    const conceptKey = `${question.subject}::${question.chapter}::${question.microConcept}`;
    if (!conceptMap.has(conceptKey)) {
      conceptMap.set(conceptKey, {
        subject: question.subject,
        chapter: question.chapter,
        microConcept: question.microConcept,
        totalQuestions: 0,
        correctCount: 0,
        incorrectCount: 0,
        unattemptedCount: 0,
        negativeMarksLost: 0,
        marksObtained: 0,
        maxMarks: 0,
        totalTime: 0,
        overtimeUnattempted: 0,
      });
    }
    const cEntry = conceptMap.get(conceptKey)!;
    cEntry.totalQuestions += 1;
    cEntry.marksObtained += scored.marksAwarded;
    cEntry.maxMarks += scored.maxMarks;
    cEntry.totalTime += timeSpentSeconds;

    if (!scored.isAttempted) {
      cEntry.unattemptedCount += 1;
      if (scored.telemetryCategory === "OVERTIME_UNATTEMPTED") {
        cEntry.overtimeUnattempted += 1;
      }
    } else if (scored.isCorrect) {
      cEntry.correctCount += 1;
    } else if (!scored.isPartiallyCorrect) {
      cEntry.incorrectCount += 1;
      if (scored.marksAwarded < 0) {
        cEntry.negativeMarksLost += Math.abs(scored.marksAwarded);
      }
    }
  }

  const totalQuestions = items.length;
  const totalAttempted = totalQuestions - unattemptedCount;
  const accuracy =
    totalAttempted > 0
      ? Math.round(((correctCount + partialCount * 0.5) / totalAttempted) * 1000) /
        10
      : 0;
  const attemptRate =
    totalQuestions > 0
      ? Math.round((totalAttempted / totalQuestions) * 1000) / 10
      : 0;
  const percentage =
    maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0;

  const subjectBreakdown: SubjectBreakdown[] = Array.from(subjectMap.entries())
    .filter(([, v]) => v.totalQuestions > 0)
    .map(([subject, v]) => {
      const attempted = v.totalQuestions - v.unattempted;
      return {
        subject,
        score: v.score,
        maxScore: v.maxScore,
        correct: v.correct,
        incorrect: v.incorrect,
        partial: v.partial,
        unattempted: v.unattempted,
        totalQuestions: v.totalQuestions,
        accuracy:
          attempted > 0
            ? Math.round(((v.correct + v.partial * 0.5) / attempted) * 1000) / 10
            : 0,
        attemptRate:
          v.totalQuestions > 0
            ? Math.round((attempted / v.totalQuestions) * 1000) / 10
            : 0,
        avgTimeSeconds:
          v.totalQuestions > 0 ? Math.round(v.timeSpent / v.totalQuestions) : 0,
        mainsScore: v.mainsScore,
        mainsMaxScore: v.mainsMaxScore,
        mainsCorrect: v.mainsCorrect,
        mainsAttempted: v.mainsAttempted,
        mainsTotal: v.mainsTotal,
        advancedScore: v.advancedScore,
        advancedMaxScore: v.advancedMaxScore,
        advancedCorrect: v.advancedCorrect,
        advancedAttempted: v.advancedAttempted,
        advancedTotal: v.advancedTotal,
      };
    });

  const examComparison: ExamComparisonBreakdown[] = Array.from(examMap.entries())
    .filter(([, v]) => v.totalQuestions > 0)
    .map(([examType, v]) => {
      const attempted = v.totalQuestions - v.unattempted;
      return {
        examType,
        score: v.score,
        maxScore: v.maxScore,
        correct: v.correct,
        incorrect: v.incorrect,
        partial: v.partial,
        unattempted: v.unattempted,
        totalQuestions: v.totalQuestions,
        accuracy:
          attempted > 0
            ? Math.round(((v.correct + v.partial * 0.5) / attempted) * 1000) / 10
            : 0,
        attemptRate:
          v.totalQuestions > 0
            ? Math.round((attempted / v.totalQuestions) * 1000) / 10
            : 0,
      };
    });

  const weakConcepts: WeakConceptItem[] = Array.from(conceptMap.values())
    .map((c) => {
      const accuracyPct =
        c.totalQuestions > 0
          ? Math.round((c.correctCount / c.totalQuestions) * 1000) / 10
          : 0;
      const avgTimeSeconds =
        c.totalQuestions > 0 ? Math.round(c.totalTime / c.totalQuestions) : 0;
      const timePenalty = avgTimeSeconds > 150 ? (avgTimeSeconds - 150) / 60 : 0;

      const priorityScore =
        Math.round(
          (c.negativeMarksLost * 2.5 +
            c.incorrectCount * 2 +
            c.overtimeUnattempted * 1.2 +
            c.unattemptedCount * 0.5 +
            (1 - accuracyPct / 100) * 3 +
            timePenalty) *
            100
        ) / 100;

      let priorityLabel: WeakConceptItem["priorityLabel"] = "Moderate";
      if (
        c.negativeMarksLost >= 2 ||
        (accuracyPct < 50 && (c.incorrectCount > 0 || c.unattemptedCount > 0))
      ) {
        priorityLabel = "High Priority Focus";
      } else if (accuracyPct < 80 || c.negativeMarksLost > 0) {
        priorityLabel = "Needs Revision";
      }

      return {
        subject: c.subject,
        chapter: c.chapter,
        microConcept: c.microConcept,
        totalQuestions: c.totalQuestions,
        correctCount: c.correctCount,
        incorrectCount: c.incorrectCount,
        unattemptedCount: c.unattemptedCount,
        accuracy: accuracyPct,
        negativeMarksLost: c.negativeMarksLost,
        marksObtained: c.marksObtained,
        maxMarks: c.maxMarks,
        avgTimeSeconds,
        priorityScore,
        priorityLabel,
      };
    })
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) {
        return b.priorityScore - a.priorityScore;
      }
      return b.negativeMarksLost - a.negativeMarksLost;
    });

  // Top 5 weakest concepts (preferring concepts with errors/unattempted, falling back to lowest accuracy/highest time)
  const imperfectConcepts = weakConcepts.filter(
    (c) => c.correctCount < c.totalQuestions || c.negativeMarksLost > 0
  );
  const topWeakestConcepts = (
    imperfectConcepts.length > 0 ? imperfectConcepts : weakConcepts
  ).slice(0, 5);

  return {
    totalScore,
    maxScore,
    percentage,
    accuracy,
    attemptRate,
    totalTimeSpentSeconds,
    correctCount,
    incorrectCount,
    partialCount,
    unattemptedCount,
    subjectBreakdown,
    examComparison,
    telemetrySummary,
    weakConcepts,
    topWeakestConcepts,
  };
}
