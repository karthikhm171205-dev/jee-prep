import { NextResponse } from "next/server";
import { MongoConfigError } from "./db";

export function handleApiError(error: unknown) {
  if (error instanceof MongoConfigError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
      },
      { status: 503 }
    );
  }

  console.error("[API Error]", error);
  const message =
    error instanceof Error ? error.message : "Internal server error";
  return NextResponse.json({ error: message }, { status: 500 });
}
