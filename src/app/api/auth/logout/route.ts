import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST() {
  const res = NextResponse.json({ loggedOut: true });
  clearSessionCookie(res);
  return res;
}
