import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ensureBuiltInTests, validateQuestionPayload } from "@/lib/seed";
import { invalidateCatalogCache } from "@/lib/cache";
import { handleApiError } from "@/lib/api-error";
import { QuestionModel } from "@/models";
import type { SeedQuestion } from "@/data/seedQuestions";

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    const body = await req.json();

    const rawItems: unknown[] = Array.isArray(body)
      ? body
      : Array.isArray(body?.questions)
        ? body.questions
        : [];

    if (rawItems.length === 0) {
      return NextResponse.json(
        {
          error:
            "Provide a non-empty JSON array of questions or { questions: [...] }.",
        },
        { status: 400 }
      );
    }

    const validQuestions: SeedQuestion[] = [];
    const errors: Array<{ index: number; error: string }> = [];

    rawItems.forEach((item, index) => {
      const result = validateQuestionPayload(item);
      if (result.valid) {
        validQuestions.push(result.data);
      } else {
        errors.push({ index, error: result.error });
      }
    });

    if (validQuestions.length === 0) {
      return NextResponse.json(
        {
          error: "No valid questions found in payload.",
          insertedCount: 0,
          errors,
        },
        { status: 400 }
      );
    }

    const inserted = await QuestionModel.insertMany(validQuestions, {
      ordered: false,
    });

    await ensureBuiltInTests(true);
    invalidateCatalogCache();

    return NextResponse.json(
      {
        insertedCount: inserted.length,
        rejectedCount: errors.length,
        errors,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
