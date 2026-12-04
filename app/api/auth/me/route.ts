import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email },
    workspaces: user.memberships.map((membership) => ({
      id: membership.workspaceId, name: membership.workspace.name, role: membership.role
    }))
  }, { headers: { "Cache-Control": "no-store" } });
}
