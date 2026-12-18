import { SEED_QUESTIONS, type SeedQuestion } from "@/data/seedQuestions";
import { QuestionModel, UserModel } from "@/models";

export async function ensureDefaultUser() {
  const defaultEmail = "aspirant@jeeprep.local";
  let user = await UserModel.findOne({ email: defaultEmail });
  if (!user) {
    user = await UserModel.create({
      name: "JEE Aspirant",
      email: defaultEmail,
      avatarInitials: "JA",
      targetExam: "BOTH",
    });
  }
  return user;
}

export async function ensureSeedQuestions(): Promise<{
  seeded: boolean;
  totalQuestions: number;
}> {
  const count = await QuestionModel.countDocuments();
  if (count > 0) {
    return { seeded: false, totalQuestions: count };
  }

  await QuestionModel.insertMany(SEED_QUESTIONS);
  await ensureDefaultUser();
  return { seeded: true, totalQuestions: SEED_QUESTIONS.length };
}

export function validateQuestionPayload(
  raw: unknown
): { valid: true; data: SeedQuestion } | { valid: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { valid: false, error: "Question must be an object." };
  }
  const q = raw as Record<string, unknown>;

  if (q.examType !== "MAINS" && q.examType !== "ADVANCED") {
    return { valid: false, error: "examType must be MAINS or ADVANCED." };
  }
  if (
    q.questionType !== "SINGLE_CHOICE" &&
    q.questionType !== "MULTIPLE_CHOICE" &&
    q.questionType !== "NUMERICAL"
  ) {
    return {
      valid: false,
      error: "questionType must be SINGLE_CHOICE, MULTIPLE_CHOICE, or NUMERICAL.",
    };
  }
  if (
    q.subject !== "PHYSICS" &&
    q.subject !== "CHEMISTRY" &&
    q.subject !== "MATHEMATICS"
  ) {
    return {
      valid: false,
      error: "subject must be PHYSICS, CHEMISTRY, or MATHEMATICS.",
    };
  }
  if (typeof q.year !== "number" || q.year < 1990 || q.year > 2035) {
    return { valid: false, error: "year must be a valid integer year." };
  }
  if (typeof q.chapter !== "string" || !q.chapter.trim()) {
    return { valid: false, error: "chapter is required." };
  }
  if (typeof q.microConcept !== "string" || !q.microConcept.trim()) {
    return { valid: false, error: "microConcept is required." };
  }
  if (typeof q.questionText !== "string" || !q.questionText.trim()) {
    return { valid: false, error: "questionText is required." };
  }
  if (typeof q.solution !== "string" || !q.solution.trim()) {
    return { valid: false, error: "solution is required." };
  }
  if (q.correctAnswer === undefined || q.correctAnswer === null) {
    return { valid: false, error: "correctAnswer is required." };
  }

  const options = Array.isArray(q.options) ? q.options : [];
  if (q.questionType !== "NUMERICAL" && options.length < 2) {
    return {
      valid: false,
      error: "MCQ questions must include at least 2 options.",
    };
  }

  const marksPositive =
    typeof q.marksPositive === "number"
      ? q.marksPositive
      : q.examType === "ADVANCED" && q.questionType === "SINGLE_CHOICE"
        ? 3
        : 4;

  const marksNegative =
    typeof q.marksNegative === "number"
      ? q.marksNegative
      : q.questionType === "MULTIPLE_CHOICE"
        ? 2
        : q.examType === "ADVANCED" && q.questionType === "NUMERICAL"
          ? 0
          : 1;

  const partialMarking =
    typeof q.partialMarking === "boolean"
      ? q.partialMarking
      : q.examType === "ADVANCED" && q.questionType === "MULTIPLE_CHOICE";

  const difficulty =
    q.difficulty === "EASY" ||
    q.difficulty === "MEDIUM" ||
    q.difficulty === "HARD"
      ? q.difficulty
      : "MEDIUM";

  return {
    valid: true,
    data: {
      examType: q.examType,
      year: q.year,
      shift: typeof q.shift === "string" ? q.shift : undefined,
      questionType: q.questionType,
      subject: q.subject,
      chapter: q.chapter.trim(),
      microConcept: q.microConcept.trim(),
      questionText: q.questionText,
      imageUrl: typeof q.imageUrl === "string" ? q.imageUrl : undefined,
      options: options.map((opt: Record<string, unknown>) => ({
        id: String(opt.id),
        text: String(opt.text),
        imageUrl: typeof opt.imageUrl === "string" ? opt.imageUrl : undefined,
      })),
      correctAnswer: q.correctAnswer as string | string[] | number,
      marksPositive,
      marksNegative,
      partialMarking,
      solution: q.solution,
      difficulty,
      paperSection:
        typeof q.paperSection === "string" ? q.paperSection : undefined,
    },
  };
}
