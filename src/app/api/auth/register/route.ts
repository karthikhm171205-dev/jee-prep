import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import {
  attachSessionCookie,
  computeInitials,
  hashPasswordAsync,
  type SessionUser,
} from "@/lib/auth";
import { UserModel } from "@/models";

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
      targetExam?: "MAINS" | "ADVANCED" | "BOTH";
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

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in." },
        { status: 409 }
      );
    }

    const userDoc = await UserModel.create({
      name,
      email,
      passwordHash: await hashPasswordAsync(password),
      avatarInitials: computeInitials(name),
      targetExam,
    });

    const sessionUser: SessionUser = {
      userId: String(userDoc._id),
      name: userDoc.name,
      email: userDoc.email,
      avatarInitials: userDoc.avatarInitials,
      targetExam: userDoc.targetExam,
    };

    const res = NextResponse.json({ user: sessionUser }, { status: 201 });
    attachSessionCookie(res, sessionUser);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
