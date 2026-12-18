import { SEED_QUESTIONS, type SeedQuestion } from "@/data/seedQuestions";
import { getEffectiveMarkingRule } from "@/lib/scoring";
import { QuestionModel, TestModel, UserModel, type IQuestion } from "@/models";
import type { QuestionDTO, Subject, TestMode } from "@/types/jee";

const SUBJECT_ORDER: Subject[] = ["PHYSICS", "CHEMISTRY", "MATHEMATICS"];

function questionToDto(q: IQuestion): QuestionDTO {
  return {
    _id: String(q._id),
    examType: q.examType,
    year: q.year,
    shift: q.shift,
    questionType: q.questionType,
    subject: q.subject,
    chapter: q.chapter,
    microConcept: q.microConcept,
    questionText: q.questionText,
    imageUrl: q.imageUrl,
    options: q.options ?? [],
    correctAnswer: q.correctAnswer,
    marksPositive: q.marksPositive,
    marksNegative: q.marksNegative,
    partialMarking: q.partialMarking,
    solution: q.solution,
    difficulty: q.difficulty,
    paperSection: q.paperSection,
  };
}

function orderBySubjectAndType(qs: IQuestion[]): IQuestion[] {
  const typeOrder: Record<string, number> = {
    SINGLE_CHOICE: 0,
    MULTIPLE_CHOICE: 1,
    NUMERICAL: 2,
  };
  return [...qs].sort((a, b) => {
    const sDiff =
      SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject);
    if (sDiff !== 0) return sDiff;
    return (typeOrder[a.questionType] ?? 0) - (typeOrder[b.questionType] ?? 0);
  });
}

function computeTotalMarks(qs: IQuestion[], mode: TestMode): number {
  return qs.reduce((acc, q) => {
    const rule = getEffectiveMarkingRule(questionToDto(q), mode);
    return acc + rule.marksPositive;
  }, 0);
}

export async function ensureBuiltInTests(forceRefresh = false) {
  const existingCount = await TestModel.countDocuments({ isBuiltIn: true });
  if (existingCount >= 4 && !forceRefresh) {
    return;
  }

  const allQuestions = await QuestionModel.find().sort({ _id: 1 }).exec();
  if (allQuestions.length === 0) return;

  const user = await ensureDefaultUser();

  const mainsPool = orderBySubjectAndType(
    allQuestions.filter((q) => q.examType === "MAINS")
  );
  const advPool = orderBySubjectAndType(
    allQuestions.filter((q) => q.examType === "ADVANCED")
  );

  // Built-in 1: Hybrid 70% JEE Main + 30% JEE Advanced (balanced across Phy, Chem, Math)
  const hybridMains: IQuestion[] = [];
  const hybridAdv: IQuestion[] = [];
  for (const subj of SUBJECT_ORDER) {
    hybridMains.push(
      ...mainsPool.filter((q) => q.subject === subj).slice(0, 5)
    );
    hybridAdv.push(...advPool.filter((q) => q.subject === subj).slice(0, 2));
  }
  const hybridQs = orderBySubjectAndType([
    ...hybridMains.slice(0, 14),
    ...hybridAdv.slice(0, 6),
  ]);

  // Built-in 2: Official JEE Main Pattern (20 MCQ + 5 Numerical per subject max)
  const officialMainsQs: IQuestion[] = [];
  for (const subj of SUBJECT_ORDER) {
    const subjQs = mainsPool.filter((q) => q.subject === subj);
    officialMainsQs.push(
      ...subjQs.filter((q) => q.questionType === "SINGLE_CHOICE").slice(0, 20),
      ...subjQs.filter((q) => q.questionType === "NUMERICAL").slice(0, 5)
    );
  }

  // Built-in 3: Official JEE Advanced Paper 1 (Single -> Multiple -> Numerical)
  const advP1Qs: IQuestion[] = [];
  for (const subj of SUBJECT_ORDER) {
    const subjQs = advPool.filter((q) => q.subject === subj);
    advP1Qs.push(
      ...subjQs.filter((q) => q.questionType === "SINGLE_CHOICE").slice(0, 6),
      ...subjQs.filter((q) => q.questionType === "MULTIPLE_CHOICE").slice(0, 6),
      ...subjQs.filter((q) => q.questionType === "NUMERICAL").slice(0, 6)
    );
  }

  // Built-in 4: Official JEE Advanced Paper 2 (Multiple -> Numerical -> Single)
  const advP2Qs: IQuestion[] = [];
  for (const subj of SUBJECT_ORDER) {
    const subjQs = advPool.filter((q) => q.subject === subj);
    advP2Qs.push(
      ...subjQs.filter((q) => q.questionType === "MULTIPLE_CHOICE").slice(0, 6),
      ...subjQs.filter((q) => q.questionType === "NUMERICAL").slice(0, 6),
      ...subjQs.filter((q) => q.questionType === "SINGLE_CHOICE").slice(0, 6)
    );
  }

  const presets: Array<{
    presetKey: string;
    title: string;
    description: string;
    mode: TestMode;
    mainsPercent: number;
    advancedPercent: number;
    questions: IQuestion[];
  }> = [
    {
      presetKey: "BUILTIN_HYBRID_70_30",
      title: "Hybrid PYQ Mock Test #1 (70% Main + 30% Adv)",
      description:
        "Pre-built full-syllabus hybrid mock combining JEE Main and JEE Advanced PYQs across Physics, Chemistry, and Mathematics with dynamic marking.",
      mode: "CUSTOM_HYBRID",
      mainsPercent: 70,
      advancedPercent: 30,
      questions: hybridQs,
    },
    {
      presetKey: "BUILTIN_OFFICIAL_MAINS",
      title: "JEE Main Full-Length Pattern Mock #1",
      description:
        "Official NTA JEE Main pattern: Section A Single-Choice MCQs (+4 / -1) and Section B Numerical Value questions (+4 / -1, nearest integer).",
      mode: "OFFICIAL_MAINS",
      mainsPercent: 100,
      advancedPercent: 0,
      questions: officialMainsQs,
    },
    {
      presetKey: "BUILTIN_OFFICIAL_ADV_P1",
      title: "JEE Advanced — Paper 1 Mock Test",
      description:
        "Official IIT JEE Advanced Paper 1 format featuring Single Correct (+3 / -1), Multiple Correct with partial marking (+4/+3/+2/+1/-2), and Numericals (+4 / 0).",
      mode: "OFFICIAL_ADVANCED_P1",
      mainsPercent: 0,
      advancedPercent: 100,
      questions: advP1Qs,
    },
    {
      presetKey: "BUILTIN_OFFICIAL_ADV_P2",
      title: "JEE Advanced — Paper 2 Mock Test",
      description:
        "Official IIT JEE Advanced Paper 2 format leading with Multiple-Correct partial-marking problems, Non-Negative Integers, and Single Correct MCQs.",
      mode: "OFFICIAL_ADVANCED_P2",
      mainsPercent: 0,
      advancedPercent: 100,
      questions: advP2Qs,
    },
  ];

  for (const preset of presets) {
    if (preset.questions.length === 0) continue;
    await TestModel.findOneAndUpdate(
      { presetKey: preset.presetKey },
      {
        $set: {
          title: preset.title,
          description: preset.description,
          presetKey: preset.presetKey,
          isBuiltIn: true,
          mode: preset.mode,
          durationMinutes: 180,
          subjects: SUBJECT_ORDER,
          difficultyRatio: {
            mainsPercent: preset.mainsPercent,
            advancedPercent: preset.advancedPercent,
          },
          chapters: [],
          questionIds: preset.questions.map((q) => q._id),
          totalMarks: computeTotalMarks(preset.questions, preset.mode),
          createdBy: user._id,
        },
      },
      { upsert: true, new: true }
    );
  }
}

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
    await ensureBuiltInTests();
    return { seeded: false, totalQuestions: count };
  }

  await QuestionModel.insertMany(SEED_QUESTIONS);
  await ensureDefaultUser();
  await ensureBuiltInTests(true);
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
