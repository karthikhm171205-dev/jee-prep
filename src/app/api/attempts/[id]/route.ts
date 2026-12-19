import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getCachedQuestionsMap } from "@/lib/cache";
import { handleApiError } from "@/lib/api-error";
import { getEffectiveMarkingRule } from "@/lib/scoring";
import {
  QuestionModel,
  QuestionResponseModel,
  TestAttemptModel,
} from "@/models";
import type { AnswerValue, NTAStatus, QuestionDTO } from "@/types/jee";

interface PatchResponseItem {
  questionId: string;
  selectedAnswer: AnswerValue;
  ntaStatus: NTAStatus;
  timeSpentSeconds: number;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json(
        { error: "Please log in to view this test attempt.", code: "AUTH_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const { id } = await context.params;

    const attempt = await TestAttemptModel.findById(id).lean();
    if (!attempt) {
      return NextResponse.json(
        { error: "Test attempt not found." },
        { status: 404 }
      );
    }
    if (attempt.userId && String(attempt.userId) !== sessionUser.userId) {
      return NextResponse.json(
        { error: "You do not have permission to access this attempt." },
        { status: 403 }
      );
    }

    const rawResponses = await QuestionResponseModel.find({
      attemptId: attempt._id,
    })
      .sort({ orderIndex: 1 })
      .lean();

    const cachedQMap = await getCachedQuestionsMap();
    const missingIds = rawResponses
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

    const isSubmitted = attempt.status === "SUBMITTED";

    const responses = rawResponses
      .map((r) => {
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
        if (!q) return null;

        const qDto: QuestionDTO = {
          _id: String(q._id),
          examType: q.examType,
          year: isSubmitted ? q.year : 0,
          shift: isSubmitted ? q.shift : undefined,
          questionType: q.questionType,
          subject: q.subject,
          chapter: q.chapter,
          microConcept: q.microConcept,
          questionText: q.questionText,
          imageUrl: q.imageUrl,
          options: q.options ?? [],
          correctAnswer: isSubmitted ? q.correctAnswer : undefined,
          marksPositive: q.marksPositive,
          marksNegative: q.marksNegative,
          partialMarking: q.partialMarking,
          solution: isSubmitted ? q.solution : undefined,
          difficulty: q.difficulty,
          paperSection: q.paperSection,
        };

        const effectiveRule = getEffectiveMarkingRule(
          qDto,
          attempt.testSnapshot.mode
        );
        qDto.marksPositive = effectiveRule.marksPositive;
        qDto.marksNegative = effectiveRule.marksNegative;
        qDto.partialMarking = effectiveRule.partialMarking;

        return {
          _id: String(r._id),
          attemptId: String(r.attemptId),
          questionId: String(r.questionId),
          orderIndex: r.orderIndex,
          subject: r.subject,
          selectedAnswer: r.selectedAnswer,
          ntaStatus: r.ntaStatus,
          timeSpentSeconds: r.timeSpentSeconds,
          isCorrect: r.isCorrect,
          isPartiallyCorrect: r.isPartiallyCorrect,
          marksAwarded: r.marksAwarded,
          telemetryCategory: r.telemetryCategory,
          question: qDto,
        };
      })
      .filter(Boolean);

    return NextResponse.json({ attempt, responses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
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
    const body = (await req.json()) as {
      timeRemainingSeconds?: number;
      responses?: PatchResponseItem[];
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
      return NextResponse.json(
        { error: "Attempt already submitted." },
        { status: 400 }
      );
    }

    if (typeof body.timeRemainingSeconds === "number") {
      attempt.timeRemainingSeconds = Math.max(
        0,
        Math.floor(body.timeRemainingSeconds)
      );
      await attempt.save();
    }

    if (Array.isArray(body.responses) && body.responses.length > 0) {
      const bulkOps = body.responses.map((item) => ({
        updateOne: {
          filter: { attemptId: attempt._id, questionId: item.questionId },
          update: {
            $set: {
              selectedAnswer: item.selectedAnswer ?? null,
              ntaStatus: item.ntaStatus,
              timeSpentSeconds: Math.max(0, Math.round(item.timeSpentSeconds ?? 0)),
            },
          },
        },
      }));
      await QuestionResponseModel.bulkWrite(bulkOps);
    }

    return NextResponse.json({ saved: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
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

    const attempt = await TestAttemptModel.findById(id).lean();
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

    await QuestionResponseModel.deleteMany({ attemptId: id });
    await TestAttemptModel.findByIdAndDelete(id);

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
