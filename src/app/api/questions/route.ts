import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ensureSeedQuestions } from "@/lib/seed";
import { handleApiError } from "@/lib/api-error";
import { QuestionModel } from "@/models";

export async function GET(req: NextRequest) {
  try {
    await connectToDatabase();
    await ensureSeedQuestions();

    const { searchParams } = new URL(req.url);
    const subject = searchParams.get("subject");
    const examType = searchParams.get("examType");
    const chapter = searchParams.get("chapter");

    const filter: Record<string, unknown> = {};
    if (subject && subject !== "ALL") filter.subject = subject;
    if (examType && examType !== "ALL") filter.examType = examType;
    if (chapter && chapter !== "ALL") filter.chapter = chapter;

    const questions = await QuestionModel.find(filter)
      .sort({ subject: 1, examType: 1, year: -1 })
      .lean();

    return NextResponse.json({ questions });
  } catch (error) {
    return handleApiError(error);
  }
}
