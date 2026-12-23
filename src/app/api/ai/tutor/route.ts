import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { connectToDatabase } from "@/lib/db";
import { getAdminSession, getSessionUser } from "@/lib/auth";
import { getCachedQuestionsMap } from "@/lib/cache";
import { handleApiError } from "@/lib/api-error";
import {
  buildTutorSystemPrompt,
  generateBuiltInTutorResponse,
  type TutorContextInput,
  type TutorMessage,
} from "@/lib/tutor";
import {
  QuestionModel,
  QuestionResponseModel,
  TestAttemptModel,
} from "@/models";
import type { QuestionDTO } from "@/types/jee";

export async function POST(req: NextRequest) {
  try {
    const [sessionUser, adminSession] = await Promise.all([
      getSessionUser(),
      getAdminSession(),
    ]);
    if (!sessionUser && !adminSession) {
      return NextResponse.json(
        { error: "Please sign in to use the AI Tutor.", code: "AUTH_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();

    const body = (await req.json()) as {
      attemptId?: string;
      questionId?: string;
      messages?: TutorMessage[];
    };

    const questionId = body.questionId;
    if (!questionId) {
      return NextResponse.json(
        { error: "questionId is required." },
        { status: 400 }
      );
    }

    const messages = Array.isArray(body.messages) ? body.messages : [];
    const lastUserMessage =
      [...messages].reverse().find((m) => m.role === "user")?.content?.trim() ||
      "Explain this question step-by-step";

    const cachedQMap = await getCachedQuestionsMap();
    const cachedQ = cachedQMap.get(questionId);
    const questionDoc = cachedQ
      ? (cachedQ as unknown as {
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
        })
      : await QuestionModel.findById(questionId).lean();
    if (!questionDoc) {
      return NextResponse.json(
        { error: "Question not found." },
        { status: 404 }
      );
    }

    let selectedAnswer = null;
    let isCorrect = false;
    let isPartiallyCorrect = false;
    let marksAwarded = 0;
    let timeSpentSeconds = 0;
    let telemetryCategory: TutorContextInput["telemetryCategory"] =
      "NORMAL_UNATTEMPTED";

    if (body.attemptId) {
      const attempt = await TestAttemptModel.findById(body.attemptId).lean();
      if (attempt) {
        if (
          !adminSession &&
          attempt.userId &&
          String(attempt.userId) !== sessionUser?.userId
        ) {
          return NextResponse.json({ error: "Forbidden." }, { status: 403 });
        }
        if (attempt.status !== "SUBMITTED") {
          return NextResponse.json(
            {
              error:
                "AI Tutor is available after submitting the test so mock exam integrity is preserved.",
            },
            { status: 400 }
          );
        }

        const embeddedMatch = Array.isArray(attempt.responses)
          ? attempt.responses.find((r) => String(r.questionId) === questionId)
          : undefined;

        const resp =
          embeddedMatch ??
          (await QuestionResponseModel.findOne({
            attemptId: attempt._id,
            questionId: String(questionDoc._id),
          }).lean());

        if (resp) {
          selectedAnswer = resp.selectedAnswer;
          isCorrect = resp.isCorrect;
          isPartiallyCorrect = resp.isPartiallyCorrect;
          marksAwarded = resp.marksAwarded;
          timeSpentSeconds = resp.timeSpentSeconds;
          telemetryCategory = resp.telemetryCategory;
        }
      }
    }

    const qDto: QuestionDTO = {
      _id: String(questionDoc._id),
      examType: questionDoc.examType,
      year: questionDoc.year,
      shift: questionDoc.shift,
      questionType: questionDoc.questionType,
      subject: questionDoc.subject,
      chapter: questionDoc.chapter,
      microConcept: questionDoc.microConcept,
      questionText: questionDoc.questionText,
      imageUrl: questionDoc.imageUrl,
      options: questionDoc.options ?? [],
      correctAnswer: questionDoc.correctAnswer,
      marksPositive: questionDoc.marksPositive,
      marksNegative: questionDoc.marksNegative,
      partialMarking: questionDoc.partialMarking,
      solution: questionDoc.solution,
      difficulty: questionDoc.difficulty,
      paperSection: questionDoc.paperSection,
    };

    const tutorCtx: TutorContextInput = {
      question: qDto,
      selectedAnswer,
      isCorrect,
      isPartiallyCorrect,
      marksAwarded,
      timeSpentSeconds,
      telemetryCategory,
    };

    // If Vercel AI Gateway key is configured, use live LLM via Vercel AI SDK v7
    if (process.env.AI_GATEWAY_API_KEY?.trim()) {
      try {
        const system = buildTutorSystemPrompt(tutorCtx);
        const { text } = await generateText({
          model: "google/gemini-3-flash",
          system,
          messages: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        });

        if (text && text.trim()) {
          return NextResponse.json({
            reply: text,
            provider: "ai-gateway",
          });
        }
      } catch (aiErr) {
        console.warn("[AI Tutor Gateway Fallback]", aiErr);
      }
    }

    // Fallback to built-in Socratic JEE Tutor Engine
    const reply = generateBuiltInTutorResponse(tutorCtx, lastUserMessage);
    return NextResponse.json({
      reply,
      provider: "built-in-jee-coach",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
