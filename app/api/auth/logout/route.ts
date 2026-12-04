import { NextResponse } from "next/server";
import { destroySession, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  await destroySession();
  return NextResponse.json({ success: true });
}
