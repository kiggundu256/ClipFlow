import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createApiSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid email or password" }, { status: 400 });
  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    include: { memberships: { orderBy: { createdAt: "asc" }, include: { workspace: true } } }
  });
  if (!user?.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
  const session = await createApiSession(user.id);
  const membership = user.memberships[0];
  return NextResponse.json({
    accessToken: session.token,
    tokenType: "Bearer",
    expiresAt: session.expiresAt.toISOString(),
    user: { id: user.id, name: user.name, email: user.email },
    workspace: membership ? { id: membership.workspaceId, name: membership.workspace.name, role: membership.role } : null
  });
}
