import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { TestAttemptModel } from "@/models";

export async function GET() {
  try {
    await connectToDatabase();
    const attempts = await TestAttemptModel.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json({ attempts });
  } catch (error) {
    return handleApiError(error);
  }
}
