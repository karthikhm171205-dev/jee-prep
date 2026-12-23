import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { getAdminSession } from "@/lib/auth";
import { TestAttemptModel, UserModel } from "@/models";

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminSession();
    if (!admin) {
      return NextResponse.json(
        { error: "Admin authentication required.", code: "ADMIN_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId")?.trim() ?? "";
    const statusFilter = searchParams.get("status") ?? "ALL";
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const limitParam = Number(searchParams.get("limit") ?? "200");
    const limit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(500, Math.floor(limitParam))
        : 200;

    const filter: Record<string, unknown> = {};
    if (userId && userId !== "ALL") {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return NextResponse.json(
          { error: "Invalid userId filter." },
          { status: 400 }
        );
      }
      filter.userId = new mongoose.Types.ObjectId(userId);
    }

    if (statusFilter === "SUBMITTED" || statusFilter === "IN_PROGRESS") {
      filter.status = statusFilter;
    }

    const attempts = await TestAttemptModel.find(filter, { responses: 0 })
      .sort({ submittedAt: -1, updatedAt: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    const userIds = Array.from(
      new Set(
        attempts
          .map((a) => (a.userId ? String(a.userId) : ""))
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
      )
    );

    const userDocs =
      userIds.length > 0
        ? await UserModel.find(
            { _id: { $in: userIds } },
            { name: 1, email: 1, avatarInitials: 1, targetExam: 1, role: 1 }
          ).lean()
        : [];

    const userMap = new Map(userDocs.map((u) => [String(u._id), u]));

    const formatted = attempts
      .map((a) => {
        const user = a.userId ? userMap.get(String(a.userId)) : undefined;
        const analytics = a.analytics;
        return {
          _id: String(a._id),
          userId: a.userId ? String(a.userId) : null,
          candidateName: user?.name ?? a.candidateName,
          userEmail: user?.email ?? "",
          avatarInitials: user?.avatarInitials ?? "JA",
          targetExam: user?.targetExam ?? "BOTH",
          testId: String(a.testId),
          testSnapshot: a.testSnapshot,
          status: a.status,
          startedAt: a.startedAt,
          submittedAt: a.submittedAt ?? null,
          updatedAt: a.updatedAt,
          timeRemainingSeconds: a.timeRemainingSeconds,
          totalScore: a.totalScore ?? 0,
          maxScore: a.maxScore ?? a.testSnapshot.totalMarks,
          percentage: a.percentage ?? 0,
          accuracy: a.accuracy ?? 0,
          attemptRate: a.attemptRate ?? 0,
          summary: analytics
            ? {
                correctCount: analytics.correctCount,
                incorrectCount: analytics.incorrectCount,
                partialCount: analytics.partialCount,
                unattemptedCount: analytics.unattemptedCount,
                totalTimeSpentSeconds: analytics.totalTimeSpentSeconds,
                subjectBreakdown: analytics.subjectBreakdown ?? [],
                examComparison: analytics.examComparison ?? [],
                telemetrySummary: analytics.telemetrySummary,
                topWeakestConcepts: analytics.topWeakestConcepts ?? [],
              }
            : null,
        };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.candidateName.toLowerCase().includes(q) ||
          item.userEmail.toLowerCase().includes(q) ||
          item.testSnapshot.title.toLowerCase().includes(q)
        );
      });

    return NextResponse.json({ attempts: formatted });
  } catch (error) {
    return handleApiError(error);
  }
}
