import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getConfiguredPlanPrice } from "@/lib/billing/plans";
import { createFlutterwaveCheckout } from "@/lib/billing/flutterwave";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const checkoutSchema = z.object({ plan: z.enum(["CREATOR", "PRO_CREATOR", "AGENCY"]), interval: z.enum(["MONTHLY", "ANNUAL"]) });

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const membership = user.memberships[0];
  if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) return NextResponse.json({ error: "Workspace owner or admin access required" }, { status: 403 });
  const parsed = checkoutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid plan and billing interval" }, { status: 400 });
  const price = getConfiguredPlanPrice(parsed.data.plan, parsed.data.interval);
  if (!price) return NextResponse.json({ error: "This plan is not configured for checkout yet" }, { status: 503 });
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl || !process.env.FLW_SECRET_KEY) return NextResponse.json({ error: "Billing is not configured yet" }, { status: 503 });
  let redirectUrl: string;
  try {
    const base = new URL(appUrl);
    if (process.env.NODE_ENV === "production" && base.protocol !== "https:") throw new Error("HTTPS required");
    redirectUrl = new URL("/api/billing/return", base).toString();
  } catch {
    return NextResponse.json({ error: "The application URL is not configured correctly" }, { status: 503 });
  }
  const transactionRef = "clipflow-" + randomUUID();
  const subscription = await prisma.subscription.findUnique({ where: { workspaceId: membership.workspaceId }, select: { id: true } });
  const payment = await prisma.payment.create({
    data: { workspaceId: membership.workspaceId, subscriptionId: subscription?.id, provider: "FLUTTERWAVE",
      transactionRef, plan: price.plan, billingInterval: price.interval, amount: price.amount, currency: price.currency, status: "PENDING" },
    select: { id: true }
  });
  try {
    const checkoutUrl = await createFlutterwaveCheckout({
      transactionRef, amount: price.amount, currency: price.currency, email: user.email, name: user.name || user.email,
      redirectUrl, plan: price.plan, interval: price.interval, paymentPlanId: price.paymentPlanId
    });
    await prisma.payment.update({ where: { id: payment.id }, data: { checkoutUrl } });
    return NextResponse.json({ checkoutUrl, transactionRef });
  } catch {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return NextResponse.json({ error: "Could not start checkout. Please try again." }, { status: 502 });
  }
}
