import { SEED_QUESTIONS, type SeedQuestion } from "@/data/seedQuestions";
import { computeInitials, hashPassword } from "@/lib/auth";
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

function deterministicShuffle<T>(items: T[], seedInput: number): T[] {
  const arr = [...items];
  let seed = seedInput >>> 0;
  const nextRand = () => {
    seed += 0x6d2b79f5;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function computeTotalMarks(qs: IQuestion[], mode: TestMode): number {
  return qs.reduce((acc, q) => {
    const rule = getEffectiveMarkingRule(questionToDto(q), mode);
    return acc + rule.marksPositive;
  }, 0);
}

const FOCUS_THEMES = [
  "Full Syllabus Mock",
  "High-Yield PYQ Set",
  "Speed & Accuracy Drill",
  "Concept Mastery Paper",
  "Rank Booster Series",
];

export interface BuiltInPresetSpec {
  presetKey: string;
  title: string;
  description: string;
  mode: TestMode;
  mainsPercent: number;
  advancedPercent: number;
  questions: IQuestion[];
}

export function generate100BuiltInPresets(
  allQuestions: IQuestion[]
): BuiltInPresetSpec[] {
  const mainsPool = allQuestions.filter((q) => q.examType === "MAINS");
  const advPool = allQuestions.filter((q) => q.examType === "ADVANCED");
  const presets: BuiltInPresetSpec[] = [];

  // 1) 50 JEE Main Only Mock Tests (BUILTIN_MAINS_01 .. BUILTIN_MAINS_50)
  for (let i = 1; i <= 50; i++) {
    const num = String(i).padStart(2, "0");
    const theme = FOCUS_THEMES[(i - 1) % FOCUS_THEMES.length];

    const selected: IQuestion[] = [];
    for (const subj of SUBJECT_ORDER) {
      const subjQs = deterministicShuffle(
        mainsPool.filter((q) => q.subject === subj),
        1000 + i * 31 + subj.length
      );
      const mcqs = subjQs
        .filter((q) => q.questionType === "SINGLE_CHOICE")
        .slice(0, 20);
      const numericals = subjQs
        .filter((q) => q.questionType === "NUMERICAL")
        .slice(0, 5);
      selected.push(...mcqs, ...numericals);
    }

    presets.push({
      presetKey: `BUILTIN_MAINS_${num}`,
      title: `JEE Main Mock Test #${i} — ${theme}`,
      description:
        "Official NTA JEE Main pattern: Section A Single-Choice MCQs (+4 / -1) & Section B Numerical Value questions (+4 / -1, nearest integer).",
      mode: "OFFICIAL_MAINS",
      mainsPercent: 100,
      advancedPercent: 0,
      questions: selected,
    });
  }

  // 2) 25 Hybrid (JEE Main + JEE Advanced Mix) Mock Tests (75 Qs, 300 Marks)
  for (let i = 1; i <= 25; i++) {
    const num = String(i).padStart(2, "0");
    const theme = FOCUS_THEMES[(i - 1) % FOCUS_THEMES.length];

    // 18 Mains (14 Single + 4 Numerical) + 7 Advanced (4 Multi + 3 Numerical) per subject
    // = 25 per subject = 75 Questions, 300 Marks exact (72% Main / 28% Adv)
    const picked: IQuestion[] = [];
    for (const subj of SUBJECT_ORDER) {
      const subjMains = deterministicShuffle(
        mainsPool.filter((q) => q.subject === subj),
        2000 + i * 47 + subj.length
      );
      const subjAdv = deterministicShuffle(
        advPool.filter((q) => q.subject === subj),
        3000 + i * 53 + subj.length
      );

      const mSingles = subjMains
        .filter((q) => q.questionType === "SINGLE_CHOICE")
        .slice(0, 14);
      const mNums = subjMains
        .filter((q) => q.questionType === "NUMERICAL")
        .slice(0, 4);
      const aMultis = subjAdv
        .filter((q) => q.questionType === "MULTIPLE_CHOICE")
        .slice(0, 4);
      const aNums = subjAdv
        .filter((q) => q.questionType === "NUMERICAL")
        .slice(0, 3);

      picked.push(...mSingles, ...mNums, ...aMultis, ...aNums);
    }

    presets.push({
      presetKey: `BUILTIN_HYBRID_${num}`,
      title: `Hybrid PYQ Mock #${i} (72% Main + 28% Adv) — ${theme}`,
      description:
        "75-question / 300-mark hybrid paper mixing 54 JEE Main PYQs (+4/-1) and 21 JEE Advanced Multiple/Numerical PYQs (+4 partial/0).",
      mode: "CUSTOM_HYBRID",
      mainsPercent: 72,
      advancedPercent: 28,
      questions: picked,
    });
  }

  // 3) 25 JEE Advanced Mock Tests (BUILTIN_ADV_01 .. BUILTIN_ADV_25, Paper 1 & Paper 2)
  for (let i = 1; i <= 25; i++) {
    const num = String(i).padStart(2, "0");
    const isPaper1 = i % 2 === 1;
    const paperNum = isPaper1 ? 1 : 2;
    const mode: TestMode = isPaper1
      ? "OFFICIAL_ADVANCED_P1"
      : "OFFICIAL_ADVANCED_P2";
    const theme = FOCUS_THEMES[(i - 1) % FOCUS_THEMES.length];

    const selected: IQuestion[] = [];
    for (const subj of SUBJECT_ORDER) {
      const subjQs = deterministicShuffle(
        advPool.filter((q) => q.subject === subj),
        4000 + i * 59 + subj.length
      );
      const singles = subjQs
        .filter((q) => q.questionType === "SINGLE_CHOICE")
        .slice(0, 6);
      const multis = subjQs
        .filter((q) => q.questionType === "MULTIPLE_CHOICE")
        .slice(0, 6);
      const nums = subjQs
        .filter((q) => q.questionType === "NUMERICAL")
        .slice(0, 6);

      if (isPaper1) {
        selected.push(...singles, ...multis, ...nums);
      } else {
        selected.push(...multis, ...nums, ...singles);
      }
    }

    presets.push({
      presetKey: `BUILTIN_ADV_${num}`,
      title: `JEE Advanced Mock #${i} (Paper ${paperNum}) — ${theme}`,
      description: `Official IIT JEE Advanced Paper ${paperNum} pattern: Single Correct (+3 / -1), Multiple Correct partial (+4/+3/+2/+1/-2), and Numericals (+4 / 0).`,
      mode,
      mainsPercent: 0,
      advancedPercent: 100,
      questions: selected,
    });
  }

  return presets;
}

declare global {
  var seedQuestionsPromise:
    | Promise<{ seeded: boolean; totalQuestions: number }>
    | undefined;
  var builtInTestsPromise: Promise<void> | undefined;
  var seedVerifiedCount: number | undefined;
  var builtInVerified: boolean | undefined;
}

export async function ensureBuiltInTests(forceRefresh = false) {
  if (!forceRefresh && global.builtInVerified) {
    return;
  }
  if (!forceRefresh && global.builtInTestsPromise) {
    return global.builtInTestsPromise;
  }

  const run = async () => {
    const existingCount = await TestModel.countDocuments({ isBuiltIn: true });
    const hasStaleMains =
      existingCount > 0 &&
      (await TestModel.exists({
        isBuiltIn: true,
        mode: "OFFICIAL_MAINS",
        $expr: { $lt: [{ $size: "$questionIds" }, 75] },
      }));

    if (existingCount >= 100 && !hasStaleMains && !forceRefresh) {
      global.builtInVerified = true;
      return;
    }

    const allQuestions = await QuestionModel.find().sort({ _id: 1 }).exec();
    if (allQuestions.length === 0) return;

    const user = await ensureDefaultUser();

    // Remove old legacy 4-preset keys if upgrading to the 100-test bank
    await TestModel.deleteMany({
      isBuiltIn: true,
      presetKey: {
        $in: [
          "BUILTIN_HYBRID_70_30",
          "BUILTIN_OFFICIAL_MAINS",
          "BUILTIN_OFFICIAL_ADV_P1",
          "BUILTIN_OFFICIAL_ADV_P2",
        ],
      },
    });

    const presets = generate100BuiltInPresets(allQuestions);
    const ops = presets
      .filter((p) => p.questions.length > 0)
      .map((preset) => ({
        updateOne: {
          filter: { presetKey: preset.presetKey },
          update: {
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
          upsert: true,
        },
      }));

    if (ops.length > 0) {
      await TestModel.bulkWrite(ops, { ordered: false });
    }
    global.builtInVerified = true;
  };

  global.builtInTestsPromise = run().finally(() => {
    global.builtInTestsPromise = undefined;
  });

  return global.builtInTestsPromise;
}

export async function ensureAdminUser() {
  const existingAdmin = await UserModel.findOne({ role: "ADMIN" }).lean();
  if (existingAdmin) return existingAdmin;

  const adminEmail = (
    process.env.ADMIN_EMAIL?.trim() || "admin@jeeprep.local"
  ).toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || "Admin@12345";
  const adminName = "System Administrator";

  const existingByEmail = await UserModel.findOne({ email: adminEmail });
  if (existingByEmail) {
    existingByEmail.role = "ADMIN";
    existingByEmail.isActive = true;
    if (!existingByEmail.passwordHash) {
      existingByEmail.passwordHash = hashPassword(adminPassword);
    }
    await existingByEmail.save();
    return existingByEmail;
  }

  return await UserModel.create({
    name: adminName,
    email: adminEmail,
    passwordHash: hashPassword(adminPassword),
    avatarInitials: computeInitials(adminName),
    targetExam: "BOTH",
    role: "ADMIN",
    isActive: true,
    notes: "Primary platform administrator",
  });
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
  if (
    typeof global.seedVerifiedCount === "number" &&
    global.seedVerifiedCount >= SEED_QUESTIONS.length &&
    global.builtInVerified
  ) {
    return { seeded: false, totalQuestions: global.seedVerifiedCount };
  }

  if (global.seedQuestionsPromise) {
    return global.seedQuestionsPromise;
  }

  const run = async () => {
    const count = await QuestionModel.countDocuments();
    if (count >= SEED_QUESTIONS.length) {
      await ensureBuiltInTests();
      global.seedVerifiedCount = count;
      return { seeded: false, totalQuestions: count };
    }

    const existing = await QuestionModel.find({}, { questionText: 1 }).lean();
    const existingSet = new Set(existing.map((q) => q.questionText));
    const missing = SEED_QUESTIONS.filter(
      (q) => !existingSet.has(q.questionText)
    );

    if (missing.length > 0) {
      await QuestionModel.insertMany(missing);
    }
    await ensureDefaultUser();
    await ensureBuiltInTests(true);

    const updatedCount = await QuestionModel.countDocuments();
    global.seedVerifiedCount = updatedCount;
    return { seeded: missing.length > 0, totalQuestions: updatedCount };
  };

  global.seedQuestionsPromise = run().finally(() => {
    global.seedQuestionsPromise = undefined;
  });

  return global.seedQuestionsPromise;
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
