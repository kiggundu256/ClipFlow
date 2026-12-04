import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { findWorkspaceMediaAsset, findWorkspaceSocialAccounts } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updatePostSchema = z.object({
  workspaceId: z.string().cuid().optional(),
  caption: z.string().trim().max(2200).optional(),
  mediaAssetId: z.string().cuid().nullable().optional(),
  clientId: z.string().cuid().nullable().optional(),
  targetAccountIds: z.array(z.string().cuid()).max(20).optional(),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional()
});

const postInclude = {
  mediaAsset: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, durationSecs: true, width: true, height: true } },
  client: { select: { id: true, name: true } },
  targets: { include: { socialAccount: { select: { id: true, platform: true, username: true, displayName: true } } } }
} as const;

export async function PATCH(request: NextRequest, context: { params: Promise<{ postId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { postId } = await context.params;
  const parsed = updatePostSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid post details", details: parsed.error.flatten() }, { status: 400 });
  const membership = parsed.data.workspaceId
    ? user.memberships.find((item) => item.workspaceId === parsed.data.workspaceId)
    : user.memberships[0];
  if (!membership) return NextResponse.json({ error: "Workspace not found or access denied" }, { status: 404 });
  if (membership.role === "MEMBER") return NextResponse.json({ error: "You do not have permission to edit posts" }, { status: 403 });
  const existing = await prisma.post.findFirst({ where: { id: postId, workspaceId: membership.workspaceId } });
  if (!existing) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (["PUBLISHING", "PUBLISHED", "CANCELED"].includes(existing.status)) {
    return NextResponse.json({ error: "This post can no longer be edited" }, { status: 409 });
  }

  const data = parsed.data;
  if (data.mediaAssetId && !(await findWorkspaceMediaAsset(membership.workspaceId, data.mediaAssetId))) {
    return NextResponse.json({ error: "Media asset not found in this workspace" }, { status: 400 });
  }
  if (data.clientId && !(await prisma.client.findFirst({ where: { id: data.clientId, workspaceId: membership.workspaceId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Client not found in this workspace" }, { status: 400 });
  }
  const accounts = data.targetAccountIds === undefined
    ? null
    : await findWorkspaceSocialAccounts(membership.workspaceId, data.targetAccountIds);
  if (accounts && accounts.length !== data.targetAccountIds!.length) {
    return NextResponse.json({ error: "One or more selected channels are unavailable in this workspace" }, { status: 400 });
  }
  const scheduledDate = data.scheduledAt === undefined ? undefined : data.scheduledAt ? new Date(data.scheduledAt) : null;
  const updated = await prisma.$transaction(async (tx) => {
    if (accounts) await tx.postTarget.deleteMany({ where: { postId } });
    return tx.post.update({
      where: { id: postId },
      data: {
        ...(data.caption !== undefined ? { caption: data.caption } : {}),
        ...(data.mediaAssetId !== undefined ? { mediaAssetId: data.mediaAssetId } : {}),
        ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
        ...(scheduledDate !== undefined ? {
          scheduledAt: scheduledDate,
          status: scheduledDate && scheduledDate > new Date() ? "SCHEDULED" : "DRAFT"
        } : {}),
        ...(accounts ? {
          socialAccountId: accounts[0]?.id ?? null,
          targets: { create: accounts.map((account) => ({ socialAccountId: account.id })) }
        } : {})
      },
      include: postInclude
    });
  });
  return NextResponse.json({ post: { ...updated, mediaAsset: updated.mediaAsset ? { ...updated.mediaAsset, sizeBytes: updated.mediaAsset.sizeBytes.toString() } : null } }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ postId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { postId } = await context.params;
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = workspaceId
    ? user.memberships.find((item) => item.workspaceId === workspaceId)
    : user.memberships[0];
  if (!membership) return NextResponse.json({ error: "Workspace not found or access denied" }, { status: 404 });
  if (membership.role === "MEMBER") return NextResponse.json({ error: "You do not have permission to delete posts" }, { status: 403 });
  const post = await prisma.post.findFirst({ where: { id: postId, workspaceId: membership.workspaceId }, select: { id: true, status: true } });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (["PUBLISHING", "PUBLISHED"].includes(post.status)) return NextResponse.json({ error: "Published or publishing posts cannot be deleted" }, { status: 409 });
  await prisma.post.delete({ where: { id: post.id } });
  return NextResponse.json({ success: true });
}
