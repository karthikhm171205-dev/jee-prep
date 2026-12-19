import { QuestionModel, TestModel } from "@/models";
import type { IQuestion } from "@/models/Question";
import type { Subject, TestMode } from "@/types/jee";

export interface CachedBuiltInTest {
  _id: string;
  title: string;
  description: string;
  presetKey?: string;
  mode: TestMode;
  durationMinutes: number;
  subjects: Subject[];
  difficultyRatio: {
    mainsPercent: number;
    advancedPercent: number;
  };
  questionIds: string[];
  questionCount: number;
  totalMarks: number;
}

export interface CachedHealthSummary {
  totalQuestions: number;
  subjectCounts: Record<string, number>;
  examCounts: Record<string, number>;
  chapters: Array<{
    subject: string;
    chapter: string;
    count: number;
    mainsCount: number;
    advancedCount: number;
  }>;
}

export type CachedQuestionLean = Omit<IQuestion, keyof Document> & {
  _id: unknown;
};

interface AppMemoryCache {
  builtInTests: CachedBuiltInTest[] | null;
  questionsById: Map<string, Record<string, unknown>> | null;
  healthSummary: CachedHealthSummary | null;
}

declare global {
  var appMemoryCache: AppMemoryCache | undefined;
}

const memCache: AppMemoryCache = global.appMemoryCache ?? {
  builtInTests: null,
  questionsById: null,
  healthSummary: null,
};

if (!global.appMemoryCache) {
  global.appMemoryCache = memCache;
}

function presetSortRank(presetKey?: string): [number, number] {
  if (!presetKey) return [99, 0];
  if (presetKey.startsWith("BUILTIN_MAINS_")) {
    return [0, Number(presetKey.replace("BUILTIN_MAINS_", "")) || 0];
  }
  if (presetKey.startsWith("BUILTIN_HYBRID_")) {
    return [1, Number(presetKey.replace("BUILTIN_HYBRID_", "")) || 0];
  }
  if (presetKey.startsWith("BUILTIN_ADV_")) {
    return [2, Number(presetKey.replace("BUILTIN_ADV_", "")) || 0];
  }
  return [99, 0];
}

export function invalidateCatalogCache() {
  memCache.builtInTests = null;
  memCache.questionsById = null;
  memCache.healthSummary = null;
}

export async function getCachedBuiltInTests(): Promise<CachedBuiltInTest[]> {
  if (memCache.builtInTests) {
    return memCache.builtInTests;
  }

  const builtInDocs = await TestModel.find({ isBuiltIn: true }).lean();
  const sorted = builtInDocs.sort((a, b) => {
    const [ga, na] = presetSortRank(a.presetKey);
    const [gb, nb] = presetSortRank(b.presetKey);
    if (ga !== gb) return ga - gb;
    return na - nb;
  });

  const mapped: CachedBuiltInTest[] = sorted.map((t) => ({
    _id: String(t._id),
    title: t.title,
    description: t.description ?? "",
    presetKey: t.presetKey,
    mode: t.mode,
    durationMinutes: t.durationMinutes,
    subjects: t.subjects,
    difficultyRatio: t.difficultyRatio,
    questionIds: t.questionIds.map((id) => String(id)),
    questionCount: t.questionIds.length,
    totalMarks: t.totalMarks,
  }));

  memCache.builtInTests = mapped;
  return mapped;
}

export async function getCachedQuestionsMap(): Promise<
  Map<string, Record<string, unknown>>
> {
  if (memCache.questionsById) {
    return memCache.questionsById;
  }

  const docs = await QuestionModel.find().lean();
  const map = new Map<string, Record<string, unknown>>();
  for (const doc of docs) {
    map.set(String(doc._id), doc as unknown as Record<string, unknown>);
  }
  memCache.questionsById = map;
  return map;
}

export async function getCachedHealthSummary(
  totalQuestions: number
): Promise<CachedHealthSummary> {
  if (
    memCache.healthSummary &&
    memCache.healthSummary.totalQuestions === totalQuestions
  ) {
    return memCache.healthSummary;
  }

  const [bySubject, byExamType, chaptersRaw] = await Promise.all([
    QuestionModel.aggregate([
      { $group: { _id: "$subject", count: { $sum: 1 } } },
    ]),
    QuestionModel.aggregate([
      { $group: { _id: "$examType", count: { $sum: 1 } } },
    ]),
    QuestionModel.aggregate([
      {
        $group: {
          _id: { subject: "$subject", chapter: "$chapter" },
          count: { $sum: 1 },
          mainsCount: {
            $sum: { $cond: [{ $eq: ["$examType", "MAINS"] }, 1, 0] },
          },
          advancedCount: {
            $sum: { $cond: [{ $eq: ["$examType", "ADVANCED"] }, 1, 0] },
          },
        },
      },
      { $sort: { "_id.subject": 1, "_id.chapter": 1 } },
    ]),
  ]);

  const subjectCounts: Record<string, number> = {
    PHYSICS: 0,
    CHEMISTRY: 0,
    MATHEMATICS: 0,
  };
  for (const row of bySubject) {
    subjectCounts[row._id] = row.count;
  }

  const examCounts: Record<string, number> = {
    MAINS: 0,
    ADVANCED: 0,
  };
  for (const row of byExamType) {
    examCounts[row._id] = row.count;
  }

  const chapters = chaptersRaw.map((row) => ({
    subject: row._id.subject,
    chapter: row._id.chapter,
    count: row.count,
    mainsCount: row.mainsCount,
    advancedCount: row.advancedCount,
  }));

  const summary: CachedHealthSummary = {
    totalQuestions,
    subjectCounts,
    examCounts,
    chapters,
  };
  memCache.healthSummary = summary;
  return summary;
}
