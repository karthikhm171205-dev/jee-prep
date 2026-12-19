import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getCachedQuestionsMap } from "@/lib/cache";
import { handleApiError } from "@/lib/api-error";
import {
  buildAnalyticsReport,
  evaluateQuestionResponse,
} from "@/lib/scoring";
import {
  QuestionModel,
  QuestionResponseModel,
  TestAttemptModel,
} from "@/models";
import type { AnswerValue, NTAStatus, QuestionDTO } from "@/types/jee";

interface SubmitResponseItem {
  questionId: string;
  selectedAnswer: AnswerValue;
  ntaStatus: NTAStatus;
  timeSpentSeconds: number;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json(
        { error: "Authentication required.", code: "AUTH_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      timeRemainingSeconds?: number;
      responses?: SubmitResponseItem[];
    };

    const attempt = await TestAttemptModel.findById(id);
    if (!attempt) {
      return NextResponse.json(
        { error: "Test attempt not found." },
        { status: 404 }
      );
    }
    if (attempt.userId && String(attempt.userId) !== sessionUser.userId) {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403 }
      );
    }

    if (attempt.status === "SUBMITTED") {
      return NextResponse.json({ attempt, alreadySubmitted: true });
    }

    const dbResponses = await QuestionResponseModel.find({
      attemptId: attempt._id,
    }).sort({ orderIndex: 1 });

    const incomingMap = new Map<string, SubmitResponseItem>();
    if (Array.isArray(body.responses)) {
      for (const item of body.responses) {
        incomingMap.set(String(item.questionId), item);
      }
    }

    const cachedQMap = await getCachedQuestionsMap();
    const missingIds = dbResponses
      .map((r) => String(r.questionId))
      .filter((qId) => !cachedQMap.has(qId));

    if (missingIds.length > 0) {
      const missingDocs = await QuestionModel.find({
        _id: { $in: missingIds },
      }).lean();
      for (const doc of missingDocs) {
        cachedQMap.set(
          String(doc._id),
          doc as unknown as Record<string, unknown>
        );
      }
    }

    const scoredItems = [];
    const bulkOps = [];

    for (const r of dbResponses) {
      const q = cachedQMap.get(String(r.questionId)) as
        | {
            _id: unknown;
            examType: QuestionDTO["examType"];
            year: number;
            shift?: string;
            questionType: QuestionDTO["questionType"];
            subject: QuestionDTO["subject"];
            chapter: string;
            microConcept: string;
            questionText: string;
            imageUrl?: string;
            options?: QuestionDTO["options"];
            correctAnswer?: QuestionDTO["correctAnswer"];
            marksPositive: number;
            marksNegative: number;
            partialMarking: boolean;
            solution?: string;
            difficulty: QuestionDTO["difficulty"];
            paperSection?: string;
          }
        | undefined;
      if (!q) continue;

      const override = incomingMap.get(String(r.questionId));
      const selectedAnswer =
        override !== undefined ? override.selectedAnswer : r.selectedAnswer;
      const ntaStatus =
        override !== undefined ? override.ntaStatus : r.ntaStatus;
      const timeSpentSeconds =
        override !== undefined
          ? Math.max(0, Math.round(override.timeSpentSeconds ?? 0))
          : r.timeSpentSeconds;

      const qDto: QuestionDTO = {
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

      const scored = evaluateQuestionResponse(
        {
          question: qDto,
          selectedAnswer,
          ntaStatus,
          timeSpentSeconds,
        },
        attempt.testSnapshot.mode
      );

      scoredItems.push({
        question: qDto,
        selectedAnswer,
        ntaStatus,
        timeSpentSeconds,
        scored,
      });

      bulkOps.push({
        updateOne: {
          filter: { _id: r._id },
          update: {
            $set: {
              selectedAnswer,
              ntaStatus,
              timeSpentSeconds,
              isCorrect: scored.isCorrect,
              isPartiallyCorrect: scored.isPartiallyCorrect,
              marksAwarded: scored.marksAwarded,
              telemetryCategory: scored.telemetryCategory,
            },
          },
        },
      });
    }

    if (bulkOps.length > 0) {
      await QuestionResponseModel.bulkWrite(bulkOps);
    }

    const analytics = buildAnalyticsReport(
      scoredItems,
      attempt.testSnapshot.subjects
    );

    attempt.status = "SUBMITTED";
    attempt.submittedAt = new Date();
    if (typeof body.timeRemainingSeconds === "number") {
      attempt.timeRemainingSeconds = Math.max(
        0,
        Math.floor(body.timeRemainingSeconds)
      );
    }
    attempt.totalScore = analytics.totalScore;
    attempt.maxScore = analytics.maxScore;
    attempt.percentage = analytics.percentage;
    attempt.accuracy = analytics.accuracy;
    attempt.attemptRate = analytics.attemptRate;
    attempt.analytics = analytics;

    await attempt.save();

    return NextResponse.json({ attempt, analytics });
  } catch (error) {
    return handleApiError(error);
  }
}
