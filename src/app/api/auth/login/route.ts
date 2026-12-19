import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import {
  attachSessionCookie,
  verifyPasswordAsync,
  type SessionUser,
} from "@/lib/auth";
import { UserModel } from "@/models";

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const userDoc = await UserModel.findOne({ email })
      .select("+passwordHash")
      .exec();

    if (
      !userDoc ||
      !userDoc.passwordHash ||
      !(await verifyPasswordAsync(password, userDoc.passwordHash))
    ) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (userDoc.isActive === false) {
      return NextResponse.json(
        {
          error:
            "This account has been deactivated. Please contact the administrator.",
        },
        { status: 403 }
      );
    }

    const sessionUser: SessionUser = {
      userId: String(userDoc._id),
      name: userDoc.name,
      email: userDoc.email,
      avatarInitials: userDoc.avatarInitials,
      targetExam: userDoc.targetExam,
      role: userDoc.role ?? "USER",
    };

    const res = NextResponse.json({ user: sessionUser }, { status: 200 });
    attachSessionCookie(res, sessionUser);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
