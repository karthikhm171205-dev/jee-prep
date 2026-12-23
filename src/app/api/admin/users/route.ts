import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import {
  computeInitials,
  getAdminSession,
  hashPassword,
} from "@/lib/auth";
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
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const roleFilter = searchParams.get("role") ?? "ALL";
    const targetFilter = searchParams.get("targetExam") ?? "ALL";

    const filter: Record<string, unknown> = {};
    if (roleFilter === "USER" || roleFilter === "ADMIN") {
      filter.role = roleFilter;
    }
    if (
      targetFilter === "MAINS" ||
      targetFilter === "ADVANCED" ||
      targetFilter === "BOTH"
    ) {
      filter.targetExam = targetFilter;
    }
    if (q) {
      filter.$or = [
        { name: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
        { notes: { $regex: q, $options: "i" } },
      ];
    }

    const [users, attemptStats] = await Promise.all([
      UserModel.find(filter).sort({ createdAt: -1 }).lean(),
      TestAttemptModel.aggregate([
        {
          $group: {
            _id: "$userId",
            attemptCount: { $sum: 1 },
            submittedCount: {
              $sum: { $cond: [{ $eq: ["$status", "SUBMITTED"] }, 1, 0] },
            },
            avgPercentage: {
              $avg: {
                $cond: [{ $eq: ["$status", "SUBMITTED"] }, "$percentage", null],
              },
            },
            bestPercentage: {
              $max: {
                $cond: [{ $eq: ["$status", "SUBMITTED"] }, "$percentage", null],
              },
            },
            lastActiveAt: { $max: "$updatedAt" },
            latestSubmitted: {
              $max: {
                $cond: [
                  { $eq: ["$status", "SUBMITTED"] },
                  {
                    submittedAt: "$submittedAt",
                    _id: "$_id",
                    testTitle: "$testSnapshot.title",
                    totalScore: "$totalScore",
                    maxScore: "$maxScore",
                    percentage: "$percentage",
                    accuracy: "$accuracy",
                  },
                  null,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const statsMap = new Map(
      attemptStats
        .filter((s) => s._id)
        .map((s) => [
          String(s._id),
          {
            attemptCount: s.attemptCount ?? 0,
            submittedCount: s.submittedCount ?? 0,
            avgPercentage:
              typeof s.avgPercentage === "number"
                ? Math.round(s.avgPercentage * 10) / 10
                : null,
            bestPercentage:
              typeof s.bestPercentage === "number"
                ? Math.round(s.bestPercentage * 10) / 10
                : null,
            lastActiveAt: s.lastActiveAt ?? null,
            latestResult: s.latestSubmitted
              ? {
                  _id: String(s.latestSubmitted._id),
                  testTitle: s.latestSubmitted.testTitle,
                  totalScore: s.latestSubmitted.totalScore,
                  maxScore: s.latestSubmitted.maxScore,
                  percentage: s.latestSubmitted.percentage,
                  accuracy: s.latestSubmitted.accuracy,
                  submittedAt: s.latestSubmitted.submittedAt,
                }
              : null,
          },
        ])
    );

    const enrichedUsers = users.map((u) => {
      const stats = statsMap.get(String(u._id)) ?? {
        attemptCount: 0,
        submittedCount: 0,
        avgPercentage: null,
        bestPercentage: null,
        lastActiveAt: null,
        latestResult: null,
      };
      return {
        _id: String(u._id),
        name: u.name,
        email: u.email,
        avatarInitials: u.avatarInitials,
        targetExam: u.targetExam,
        role: u.role ?? "USER",
        isActive: u.isActive ?? true,
        notes: u.notes ?? "",
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        ...stats,
      };
    });

    return NextResponse.json({ users: enrichedUsers });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdminSession();
    if (!admin) {
      return NextResponse.json(
        { error: "Admin authentication required.", code: "ADMIN_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
      targetExam?: "MAINS" | "ADVANCED" | "BOTH";
      role?: "USER" | "ADMIN";
      isActive?: boolean;
      notes?: string;
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const targetExam =
      body.targetExam === "MAINS" ||
      body.targetExam === "ADVANCED" ||
      body.targetExam === "BOTH"
        ? body.targetExam
        : "BOTH";
    const role = body.role === "ADMIN" ? "ADMIN" : "USER";
    const isActive = typeof body.isActive === "boolean" ? body.isActive : true;
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json(
        { error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    const created = await UserModel.create({
      name,
      email,
      passwordHash: hashPassword(password),
      avatarInitials: computeInitials(name),
      targetExam,
      role,
      isActive,
      notes,
    });

    return NextResponse.json(
      {
        user: {
          _id: String(created._id),
          name: created.name,
          email: created.email,
          avatarInitials: created.avatarInitials,
          targetExam: created.targetExam,
          role: created.role,
          isActive: created.isActive,
          notes: created.notes ?? "",
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
          attemptCount: 0,
          submittedCount: 0,
          avgPercentage: null,
          bestPercentage: null,
          lastActiveAt: null,
          latestResult: null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
