import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ensureSeedQuestions } from "@/lib/seed";
import { getCachedHealthSummary } from "@/lib/cache";
import { handleApiError } from "@/lib/api-error";

export async function GET() {
  try {
    await connectToDatabase();
    const seedInfo = await ensureSeedQuestions();
    const summary = await getCachedHealthSummary(seedInfo.totalQuestions);

    return NextResponse.json({
      connected: true,
      seededNow: seedInfo.seeded,
      ...summary,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
