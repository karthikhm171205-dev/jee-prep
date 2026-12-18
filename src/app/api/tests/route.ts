import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  ensureBuiltInTests,
  ensureSeedQuestions,
} from "@/lib/seed";
import { handleApiError } from "@/lib/api-error";
import { getEffectiveMarkingRule } from "@/lib/scoring";
import {
  QuestionModel,
  QuestionResponseModel,
  TestAttemptModel,
  TestModel,
  type IQuestion,
} from "@/models";
import type { QuestionDTO, Subject, TestConfigInput, TestMode } from "@/types/jee";

const SUBJECT_ORDER: Subject[] = ["PHYSICS", "CHEMISTRY", "MATHEMATICS"];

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

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function toQuestionDTO(q: IQuestion): QuestionDTO {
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

export async function GET() {
  try {
    await connectToDatabase();
    await ensureSeedQuestions();
    await ensureBuiltInTests();

    const builtInDocs = await TestModel.find({ isBuiltIn: true }).lean();
    const sorted = builtInDocs.sort((a, b) => {
      const [ga, na] = presetSortRank(a.presetKey);
      const [gb, nb] = presetSortRank(b.presetKey);
      if (ga !== gb) return ga - gb;
      return na - nb;
    });

    const tests = sorted.map((t) => ({
      _id: String(t._id),
      title: t.title,
      description: t.description ?? "",
      presetKey: t.presetKey,
      mode: t.mode,
      durationMinutes: t.durationMinutes,
      subjects: t.subjects,
      difficultyRatio: t.difficultyRatio,
      questionCount: t.questionIds.length,
      totalMarks: t.totalMarks,
    }));

    return NextResponse.json({ tests });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json(
        {
          error: "Please sign in or create an account to attend a mock test.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 }
      );
    }

    await connectToDatabase();
    await ensureSeedQuestions();

    const body = (await req.json()) as Partial<TestConfigInput> & {
      testId?: string;
    };

    const candidateName = sessionUser.name;

    // Launch a pre-built Test directly when testId is provided
    if (body.testId) {
      const testDoc = await TestModel.findById(body.testId).exec();
      if (!testDoc) {
        return NextResponse.json(
          { error: "Built-in test not found." },
          { status: 404 }
        );
      }

      const questions = await QuestionModel.find({
        _id: { $in: testDoc.questionIds },
      }).exec();
      const qMap = new Map(questions.map((q) => [String(q._id), q]));
      const orderedQuestions: typeof questions = [];
      for (const id of testDoc.questionIds) {
        const q = qMap.get(String(id));
        if (q) orderedQuestions.push(q);
      }

      if (orderedQuestions.length === 0) {
        return NextResponse.json(
          { error: "No questions available in this test." },
          { status: 400 }
        );
      }

      const attemptDoc = await TestAttemptModel.create({
        userId: sessionUser.userId,
        candidateName,
        testId: testDoc._id,
        testSnapshot: {
          title: testDoc.title,
          mode: testDoc.mode,
          durationMinutes: testDoc.durationMinutes,
          totalMarks: testDoc.totalMarks,
          subjects: testDoc.subjects,
        },
        status: "IN_PROGRESS",
        startedAt: new Date(),
        timeRemainingSeconds: testDoc.durationMinutes * 60,
        maxScore: testDoc.totalMarks,
      });

      const responseDocs = orderedQuestions.map((q, index) => ({
        attemptId: attemptDoc._id,
        questionId: q._id,
        orderIndex: index,
        subject: q.subject,
        selectedAnswer: null,
        ntaStatus: index === 0 ? "NOT_ANSWERED" : "NOT_VISITED",
        timeSpentSeconds: 0,
        isCorrect: false,
        isPartiallyCorrect: false,
        marksAwarded: 0,
        telemetryCategory: "NORMAL_UNATTEMPTED",
      }));

      await QuestionResponseModel.insertMany(responseDocs);

      return NextResponse.json(
        {
          testId: String(testDoc._id),
          attemptId: String(attemptDoc._id),
          questionCount: orderedQuestions.length,
          totalMarks: testDoc.totalMarks,
        },
        { status: 201 }
      );
    }

    // Fallback preset launch by mode
    const mode: TestMode = body.mode ?? "CUSTOM_HYBRID";
    const selectedSubjects: Subject[] =
      Array.isArray(body.subjects) && body.subjects.length > 0
        ? SUBJECT_ORDER.filter((s) => body.subjects!.includes(s))
        : [...SUBJECT_ORDER];

    const chapters = Array.isArray(body.chapters)
      ? body.chapters.filter((c) => typeof c === "string" && c.trim().length > 0)
      : [];

    const mainsPercent =
      mode === "OFFICIAL_MAINS"
        ? 100
        : mode === "OFFICIAL_ADVANCED_P1" || mode === "OFFICIAL_ADVANCED_P2"
          ? 0
          : Math.max(0, Math.min(100, Number(body.mainsPercent ?? 70)));
    const advancedPercent = 100 - mainsPercent;

    const durationMinutes = Number(body.durationMinutes ?? 180);

    const queryFilter: Record<string, unknown> = {
      subject: { $in: selectedSubjects },
    };

    if (mode === "OFFICIAL_MAINS") {
      queryFilter.examType = "MAINS";
    } else if (
      mode === "OFFICIAL_ADVANCED_P1" ||
      mode === "OFFICIAL_ADVANCED_P2"
    ) {
      queryFilter.examType = "ADVANCED";
    } else if (chapters.length > 0) {
      queryFilter.chapter = { $in: chapters };
    }

    const pool = await QuestionModel.find(queryFilter).exec();
    if (pool.length === 0) {
      return NextResponse.json(
        { error: "No PYQ questions available." },
        { status: 400 }
      );
    }

    let chosenQuestions: IQuestion[] = [];
    if (mode === "OFFICIAL_MAINS") {
      for (const subj of selectedSubjects) {
        const subjQs = pool.filter((q) => q.subject === subj);
        chosenQuestions.push(
          ...shuffleArray(
            subjQs.filter((q) => q.questionType === "SINGLE_CHOICE")
          ).slice(0, 20),
          ...shuffleArray(
            subjQs.filter((q) => q.questionType === "NUMERICAL")
          ).slice(0, 5)
        );
      }
    } else if (
      mode === "OFFICIAL_ADVANCED_P1" ||
      mode === "OFFICIAL_ADVANCED_P2"
    ) {
      for (const subj of selectedSubjects) {
        const subjQs = pool.filter((q) => q.subject === subj);
        chosenQuestions.push(
          ...shuffleArray(
            subjQs.filter((q) => q.questionType === "SINGLE_CHOICE")
          ).slice(0, 6),
          ...shuffleArray(
            subjQs.filter((q) => q.questionType === "MULTIPLE_CHOICE")
          ).slice(0, 6),
          ...shuffleArray(
            subjQs.filter((q) => q.questionType === "NUMERICAL")
          ).slice(0, 6)
        );
      }
    } else {
      chosenQuestions = pool;
    }

    const totalMarks = chosenQuestions.reduce((acc, q) => {
      const rule = getEffectiveMarkingRule(toQuestionDTO(q), mode);
      return acc + rule.marksPositive;
    }, 0);

    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : `Hybrid PYQ Mock (${mainsPercent}% Main / ${advancedPercent}% Adv)`;

    const testDoc = await TestModel.create({
      title,
      isBuiltIn: false,
      mode,
      durationMinutes,
      subjects: selectedSubjects,
      difficultyRatio: { mainsPercent, advancedPercent },
      chapters,
      questionIds: chosenQuestions.map((q) => q._id),
      totalMarks,
      createdBy: sessionUser.userId,
    });

    const attemptDoc = await TestAttemptModel.create({
      userId: sessionUser.userId,
      candidateName,
      testId: testDoc._id,
      testSnapshot: {
        title,
        mode,
        durationMinutes,
        totalMarks,
        subjects: selectedSubjects,
      },
      status: "IN_PROGRESS",
      startedAt: new Date(),
      timeRemainingSeconds: durationMinutes * 60,
      maxScore: totalMarks,
    });

    const responseDocs = chosenQuestions.map((q, index) => ({
      attemptId: attemptDoc._id,
      questionId: q._id,
      orderIndex: index,
      subject: q.subject,
      selectedAnswer: null,
      ntaStatus: index === 0 ? "NOT_ANSWERED" : "NOT_VISITED",
      timeSpentSeconds: 0,
      isCorrect: false,
      isPartiallyCorrect: false,
      marksAwarded: 0,
      telemetryCategory: "NORMAL_UNATTEMPTED",
    }));

    await QuestionResponseModel.insertMany(responseDocs);

    return NextResponse.json(
      {
        testId: String(testDoc._id),
        attemptId: String(attemptDoc._id),
        questionCount: chosenQuestions.length,
        totalMarks,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
