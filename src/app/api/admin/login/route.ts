import crypto from "node:crypto";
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

function safeSecretMatch(input: string, expected: string): boolean {
  const inputDigest = crypto.createHash("sha256").update(input).digest();
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(inputDigest, expectedDigest);
}

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    await ensureAdminUser();

    const body = (await req.json()) as {
      password?: string;
    };

    const password = typeof body.password === "string" ? body.password : "";

    if (!password) {
      return NextResponse.json(
        { error: "Admin password is required." },
        { status: 400 }
      );
    }

    const adminDocs = await UserModel.find({ role: "ADMIN" })
      .sort({ createdAt: 1 })
      .select("+passwordHash")
      .exec();

    const envPassword = process.env.ADMIN_PASSWORD?.trim();
    const envMatched = Boolean(envPassword && safeSecretMatch(password, envPassword));

    let matchedAdmin = envMatched
      ? adminDocs.find((doc) => doc.isActive !== false) ?? adminDocs[0] ?? null
      : null;

    if (!matchedAdmin) {
      matchedAdmin =
        adminDocs.find(
          (doc) => doc.passwordHash && verifyPassword(password, doc.passwordHash)
        ) ?? null;
    }

    if (!matchedAdmin) {
      return NextResponse.json(
        { error: "Invalid administrator password." },
        { status: 401 }
      );
    }

    if (matchedAdmin.isActive === false) {
      return NextResponse.json(
        { error: "This administrator account is disabled." },
        { status: 403 }
      );
    }

    const adminSession: SessionUser = {
      userId: String(matchedAdmin._id),
      name: matchedAdmin.name,
      email: matchedAdmin.email,
      avatarInitials: matchedAdmin.avatarInitials,
      targetExam: matchedAdmin.targetExam,
      role: "ADMIN",
    };

    const res = NextResponse.json({ admin: adminSession }, { status: 200 });
    attachAdminCookie(res, adminSession);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
