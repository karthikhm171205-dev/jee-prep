import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
import { TestAttemptModel } from "@/models";

export async function GET() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ attempts: [], requiresAuth: true });
    }

    await connectToDatabase();
    const attempts = await TestAttemptModel.find({
      userId: sessionUser.userId,
    })
      .select("-responses")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json({ attempts, requiresAuth: false });
  } catch (error) {
    return handleApiError(error);
  }
}
