import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ensureDefaultUser, ensureSeedQuestions } from "@/lib/seed";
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
    const tests = await TestModel.find().sort({ createdAt: -1 }).limit(20).lean();
    return NextResponse.json({ tests });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    await ensureSeedQuestions();
    const user = await ensureDefaultUser();

    const body = (await req.json()) as Partial<TestConfigInput>;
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
    const candidateName =
      typeof body.candidateName === "string" && body.candidateName.trim()
        ? body.candidateName.trim()
        : user.name;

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
        {
          error:
            "No PYQ questions matched your selected filters. Try selecting more chapters or subjects.",
        },
        { status: 400 }
      );
    }

    let chosenQuestions: IQuestion[] = [];

    if (mode === "OFFICIAL_MAINS") {
      for (const subj of selectedSubjects) {
        const subjQs = pool.filter((q) => q.subject === subj);
        const mcqs = shuffleArray(
          subjQs.filter((q) => q.questionType === "SINGLE_CHOICE")
        ).slice(0, 20);
        const numericals = shuffleArray(
          subjQs.filter((q) => q.questionType === "NUMERICAL")
        ).slice(0, 5);
        chosenQuestions.push(...mcqs, ...numericals);
      }
    } else if (
      mode === "OFFICIAL_ADVANCED_P1" ||
      mode === "OFFICIAL_ADVANCED_P2"
    ) {
      for (const subj of selectedSubjects) {
        const subjQs = pool.filter((q) => q.subject === subj);
        const singles = shuffleArray(
          subjQs.filter((q) => q.questionType === "SINGLE_CHOICE")
        ).slice(0, 6);
        const multis = shuffleArray(
          subjQs.filter((q) => q.questionType === "MULTIPLE_CHOICE")
        ).slice(0, 6);
        const nums = shuffleArray(
          subjQs.filter((q) => q.questionType === "NUMERICAL")
        ).slice(0, 6);
        chosenQuestions.push(...singles, ...multis, ...nums);
      }
    } else {
      // CUSTOM_HYBRID: balance Mains vs Advanced ratio across selected subjects
      const requestedCount = Math.min(
        pool.length,
        Math.max(1, Number(body.questionCount ?? pool.length))
      );
      const targetMains = Math.round((requestedCount * mainsPercent) / 100);
      const targetAdv = requestedCount - targetMains;

      const mainsPool = shuffleArray(pool.filter((q) => q.examType === "MAINS"));
      const advPool = shuffleArray(
        pool.filter((q) => q.examType === "ADVANCED")
      );

      const pickedMains = mainsPool.slice(0, targetMains);
      const pickedAdv = advPool.slice(0, targetAdv);

      const pickedIds = new Set(
        [...pickedMains, ...pickedAdv].map((q) => String(q._id))
      );

      // Top up if one examType pool had fewer items than requested
      const remainingPool = shuffleArray(
        pool.filter((q) => !pickedIds.has(String(q._id)))
      );
      const combined = [...pickedMains, ...pickedAdv];
      while (combined.length < requestedCount && remainingPool.length > 0) {
        combined.push(remainingPool.shift()!);
      }

      // Order cleanly by Subject -> QuestionType
      const typeOrder: Record<string, number> = {
        SINGLE_CHOICE: 0,
        MULTIPLE_CHOICE: 1,
        NUMERICAL: 2,
      };
      chosenQuestions = combined.sort((a, b) => {
        const sDiff =
          SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject);
        if (sDiff !== 0) return sDiff;
        return (typeOrder[a.questionType] ?? 0) - (typeOrder[b.questionType] ?? 0);
      });
    }

    if (chosenQuestions.length === 0) {
      return NextResponse.json(
        { error: "Unable to assemble test questions from current pool." },
        { status: 400 }
      );
    }

    const totalMarks = chosenQuestions.reduce((acc, q) => {
      const rule = getEffectiveMarkingRule(toQuestionDTO(q), mode);
      return acc + rule.marksPositive;
    }, 0);

    const defaultTitle =
      mode === "OFFICIAL_MAINS"
        ? "JEE Main Official Pattern Mock Test"
        : mode === "OFFICIAL_ADVANCED_P1"
          ? "JEE Advanced Paper 1 Official Pattern Mock"
          : mode === "OFFICIAL_ADVANCED_P2"
            ? "JEE Advanced Paper 2 Official Pattern Mock"
            : `Hybrid PYQ Mock (${mainsPercent}% Main / ${advancedPercent}% Adv)`;

    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : defaultTitle;

    const testDoc = await TestModel.create({
      title,
      mode,
      durationMinutes,
      subjects: selectedSubjects,
      difficultyRatio: { mainsPercent, advancedPercent },
      chapters,
      questionIds: chosenQuestions.map((q) => q._id),
      totalMarks,
      createdBy: user._id,
    });

    const attemptDoc = await TestAttemptModel.create({
      userId: user._id,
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
