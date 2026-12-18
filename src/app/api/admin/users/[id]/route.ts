import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import {
  computeInitials,
  getAdminSession,
  hashPassword,
} from "@/lib/auth";
import { QuestionResponseModel, TestAttemptModel, UserModel } from "@/models";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAdminSession();
    if (!admin) {
      return NextResponse.json(
        { error: "Admin authentication required.", code: "ADMIN_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const { id } = await context.params;
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      targetExam?: "MAINS" | "ADVANCED" | "BOTH";
      role?: "USER" | "ADMIN";
      isActive?: boolean;
      notes?: string;
      newPassword?: string;
    };

    const user = await UserModel.findById(id).select("+passwordHash").exec();
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (typeof body.name === "string") {
      const trimmed = body.name.trim();
      if (trimmed.length < 2) {
        return NextResponse.json(
          { error: "Name must be at least 2 characters." },
          { status: 400 }
        );
      }
      user.name = trimmed;
      user.avatarInitials = computeInitials(trimmed);
    }

    if (typeof body.email === "string") {
      const nextEmail = body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        return NextResponse.json(
          { error: "Invalid email address." },
          { status: 400 }
        );
      }
      if (nextEmail !== user.email) {
        const conflict = await UserModel.findOne({
          email: nextEmail,
          _id: { $ne: user._id },
        }).lean();
        if (conflict) {
          return NextResponse.json(
            { error: "Another user already uses this email address." },
            { status: 409 }
          );
        }
        user.email = nextEmail;
      }
    }

    if (
      body.targetExam === "MAINS" ||
      body.targetExam === "ADVANCED" ||
      body.targetExam === "BOTH"
    ) {
      user.targetExam = body.targetExam;
    }

    if (body.role === "USER" || body.role === "ADMIN") {
      if (String(user._id) === admin.userId && body.role !== "ADMIN") {
        return NextResponse.json(
          { error: "You cannot demote your own currently signed-in admin account." },
          { status: 400 }
        );
      }
      user.role = body.role;
    }

    if (typeof body.isActive === "boolean") {
      if (String(user._id) === admin.userId && !body.isActive) {
        return NextResponse.json(
          { error: "You cannot disable your own currently signed-in admin account." },
          { status: 400 }
        );
      }
      user.isActive = body.isActive;
    }

    if (typeof body.notes === "string") {
      user.notes = body.notes.trim();
    }

    if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
      if (body.newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      user.passwordHash = hashPassword(body.newPassword);
    }

    await user.save();

    // Sync updated candidateName across user's test attempts
    if (typeof body.name === "string") {
      await TestAttemptModel.updateMany(
        { userId: user._id },
        { $set: { candidateName: user.name } }
      );
    }

    return NextResponse.json({
      user: {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        avatarInitials: user.avatarInitials,
        targetExam: user.targetExam,
        role: user.role,
        isActive: user.isActive,
        notes: user.notes ?? "",
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAdminSession();
    if (!admin) {
      return NextResponse.json(
        { error: "Admin authentication required.", code: "ADMIN_REQUIRED" },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const { id } = await context.params;

    if (id === admin.userId) {
      return NextResponse.json(
        { error: "You cannot delete your own currently signed-in admin account." },
        { status: 400 }
      );
    }

    const user = await UserModel.findById(id).lean();
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const attempts = await TestAttemptModel.find({ userId: id }, { _id: 1 }).lean();
    const attemptIds = attempts.map((a) => a._id);
    if (attemptIds.length > 0) {
      await QuestionResponseModel.deleteMany({ attemptId: { $in: attemptIds } });
      await TestAttemptModel.deleteMany({ _id: { $in: attemptIds } });
    }

    await UserModel.findByIdAndDelete(id);

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
