import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import {
  attachAdminCookie,
  verifyPassword,
  type SessionUser,
} from "@/lib/auth";
import { ensureAdminUser } from "@/lib/seed";
import { UserModel } from "@/models";

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    await ensureAdminUser();

    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Admin email and password are required." },
        { status: 400 }
      );
    }

    const adminDoc = await UserModel.findOne({ email, role: "ADMIN" })
      .select("+passwordHash")
      .exec();

    if (
      !adminDoc ||
      !adminDoc.passwordHash ||
      !verifyPassword(password, adminDoc.passwordHash)
    ) {
      return NextResponse.json(
        { error: "Invalid administrator credentials." },
        { status: 401 }
      );
    }

    if (adminDoc.isActive === false) {
      return NextResponse.json(
        { error: "This administrator account is disabled." },
        { status: 403 }
      );
    }

    const adminSession: SessionUser = {
      userId: String(adminDoc._id),
      name: adminDoc.name,
      email: adminDoc.email,
      avatarInitials: adminDoc.avatarInitials,
      targetExam: adminDoc.targetExam,
      role: "ADMIN",
    };

    const res = NextResponse.json({ admin: adminSession }, { status: 200 });
    attachAdminCookie(res, adminSession);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
