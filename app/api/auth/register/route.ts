import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createApiSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128)
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid registration details" }, { status: 400 });
  const name = parsed.data.name;
  const email = parsed.data.email.toLowerCase();
  const baseSlug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "creator";
  const slug = baseSlug + "-" + randomBytes(3).toString("hex");

  try {
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({ data: { name, email, passwordHash: hashPassword(parsed.data.password) } });
      const workspace = await tx.workspace.create({ data: { name: name + "'s workspace", slug } });
      await tx.membership.create({ data: { userId: createdUser.id, workspaceId: workspace.id, role: "OWNER" } });
      await tx.subscription.create({ data: { workspaceId: workspace.id, plan: "FREE", status: "ACTIVE" } });
      return createdUser;
    });
    const session = await createApiSession(user.id);
    return NextResponse.json({
      accessToken: session.token,
      tokenType: "Bearer",
      expiresAt: session.expiresAt.toISOString(),
      user: { id: user.id, name: user.name, email: user.email },
      workspace: { name: name + "'s workspace", role: "OWNER" }
    }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "An account with that email already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not create your account" }, { status: 500 });
  }
}
