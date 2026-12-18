import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ensureSeedQuestions } from "@/lib/seed";
import { handleApiError } from "@/lib/api-error";
import { QuestionModel } from "@/models";

export async function GET() {
  try {
    await connectToDatabase();
    const seedInfo = await ensureSeedQuestions();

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

    return NextResponse.json({
      connected: true,
      seededNow: seedInfo.seeded,
      totalQuestions: seedInfo.totalQuestions,
      subjectCounts,
      examCounts,
      chapters,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
