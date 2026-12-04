import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = requestedWorkspaceId
    ? user.memberships.find((item) => item.workspaceId === requestedWorkspaceId)
    : user.memberships[0];
  if (!membership) return NextResponse.json({ error: "Workspace not found or access denied" }, { status: 404 });
  const assets = await prisma.mediaAsset.findMany({
    where: { workspaceId: membership.workspaceId },
    select: { id: true, fileName: true, mimeType: true, sizeBytes: true, durationSecs: true, width: true, height: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 100
  });
  return NextResponse.json({ assets: assets.map((asset) => ({ ...asset, sizeBytes: asset.sizeBytes.toString() })) }, { headers: { "Cache-Control": "no-store" } });
}
