import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { findWorkspaceMediaAsset, findWorkspaceSocialAccounts } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createPostSchema = z.object({
  workspaceId: z.string().cuid().optional(),
  caption: z.string().trim().max(2200).default(""),
  mediaAssetId: z.string().cuid().optional().nullable(),
  clientId: z.string().cuid().optional().nullable(),
  targetAccountIds: z.array(z.string().cuid()).max(20).default([]),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable()
});

const postInclude = {
  mediaAsset: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, durationSecs: true, width: true, height: true } },
  client: { select: { id: true, name: true } },
  targets: { include: { socialAccount: { select: { id: true, platform: true, username: true, displayName: true } } } }
} as const;

function membershipFor(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>, workspaceId?: string) {
  return workspaceId
    ? user.memberships.find((item) => item.workspaceId === workspaceId) ?? null
    : user.memberships[0] ?? null;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const membership = membershipFor(user, request.nextUrl.searchParams.get("workspaceId") ?? undefined);
  if (!membership) return NextResponse.json({ error: "Workspace not found or access denied" }, { status: 404 });
  const requestedStatus = request.nextUrl.searchParams.get("status");
  const allowedStatuses = ["DRAFT", "SCHEDULED", "QUEUED", "PUBLISHING", "PUBLISHED", "FAILED", "CANCELED"];
  if (requestedStatus && !allowedStatuses.includes(requestedStatus)) {
    return NextResponse.json({ error: "Invalid post status" }, { status: 400 });
  }
  const posts = await prisma.post.findMany({
    where: { workspaceId: membership.workspaceId, ...(requestedStatus ? { status: requestedStatus as never } : {}) },
    include: postInclude,
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
    take: 100
  });
  return NextResponse.json({ posts: posts.map((post) => ({ ...post, mediaAsset: post.mediaAsset ? { ...post.mediaAsset, sizeBytes: post.mediaAsset.sizeBytes.toString() } : null })) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = createPostSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid post details", details: parsed.error.flatten() }, { status: 400 });
  const membership = membershipFor(user, parsed.data.workspaceId);
  if (!membership) return NextResponse.json({ error: "Workspace not found or access denied" }, { status: 404 });
  if (membership.role === "MEMBER") return NextResponse.json({ error: "You do not have permission to create posts" }, { status: 403 });

  const { mediaAssetId, clientId, targetAccountIds, scheduledAt } = parsed.data;
  if (mediaAssetId && !(await findWorkspaceMediaAsset(membership.workspaceId, mediaAssetId))) {
    return NextResponse.json({ error: "Media asset not found in this workspace" }, { status: 400 });
  }
  if (clientId && !(await prisma.client.findFirst({ where: { id: clientId, workspaceId: membership.workspaceId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Client not found in this workspace" }, { status: 400 });
  }
  const accounts = await findWorkspaceSocialAccounts(membership.workspaceId, targetAccountIds);
  if (accounts.length !== targetAccountIds.length) {
    return NextResponse.json({ error: "One or more selected channels are unavailable in this workspace" }, { status: 400 });
  }

  const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;
  const post = await prisma.post.create({
    data: {
      workspaceId: membership.workspaceId,
      caption: parsed.data.caption,
      ...(mediaAssetId ? { mediaAssetId } : {}),
      ...(clientId ? { clientId } : {}),
      ...(scheduledDate ? { scheduledAt: scheduledDate, status: scheduledDate > new Date() ? "SCHEDULED" : "DRAFT" } : {}),
      ...(accounts.length ? {
        socialAccountId: accounts[0].id,
        targets: { create: accounts.map((account) => ({ socialAccountId: account.id })) }
      } : {})
    },
    include: postInclude
  });
  return NextResponse.json({ post: { ...post, mediaAsset: post.mediaAsset ? { ...post.mediaAsset, sizeBytes: post.mediaAsset.sizeBytes.toString() } : null } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
