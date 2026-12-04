import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addBillingPeriod, type BillingInterval } from "@/lib/billing/plans";

const API_BASE = "https://api.flutterwave.com/v3";
type FlutterwaveTransaction = { id: number; tx_ref: string; status: string; amount: number | string; currency: string };

function secretKey() {
  const key = process.env.FLW_SECRET_KEY;
  if (!key) throw new Error("Flutterwave secret key is not configured");
  return key;
}

export function isValidFlutterwaveWebhookHash(received: string | null, expected: string | undefined) {
  if (!received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function hashWebhookPayload(rawBody: string) {
  return createHash("sha256").update(rawBody).digest("hex");
}

export async function createFlutterwaveCheckout(input: {
  transactionRef: string; amount: string; currency: string; email: string; name: string; phone?: string;
  redirectUrl: string; plan: string; interval: string; paymentPlanId?: string;
}) {
  const response = await fetch(API_BASE + "/payments", {
    method: "POST",
    headers: { Authorization: "Bearer " + secretKey(), "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: input.transactionRef, amount: input.amount, currency: input.currency, redirect_url: input.redirectUrl,
      customer: { email: input.email, name: input.name, ...(input.phone ? { phonenumber: input.phone } : {}) },
      customizations: { title: "ClipFlow subscription", description: input.plan.replaceAll("_", " ") + " — " + input.interval.toLowerCase() + " billing" },
      meta: { plan: input.plan, billing_interval: input.interval },
      ...(input.paymentPlanId ? { payment_plan: input.paymentPlanId } : {})
    }),
    signal: AbortSignal.timeout(15_000)
  });
  const payload = await response.json().catch(() => null) as { status?: string; data?: { link?: string } } | null;
  if (!response.ok || payload?.status !== "success" || !payload.data?.link) throw new Error("Flutterwave could not create a checkout session");
  const checkoutUrl = new URL(payload.data.link);
  if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.flutterwave.com") throw new Error("Flutterwave returned an unexpected checkout URL");
  return checkoutUrl.toString();
}

export async function verifyFlutterwaveTransaction(transactionId: string): Promise<FlutterwaveTransaction> {
  if (!/^\d{1,20}$/.test(transactionId)) throw new Error("Invalid Flutterwave transaction ID");
  const response = await fetch(API_BASE + "/transactions/" + transactionId + "/verify", {
    headers: { Authorization: "Bearer " + secretKey() }, cache: "no-store", signal: AbortSignal.timeout(15_000)
  });
  const payload = await response.json().catch(() => null) as { status?: string; data?: FlutterwaveTransaction } | null;
  if (!response.ok || payload?.status !== "success" || !payload.data) throw new Error("Flutterwave transaction verification failed");
  return payload.data;
}

export async function verifyAndApplyFlutterwavePayment(transactionId: string, expectedReference?: string) {
  const verified = await verifyFlutterwaveTransaction(transactionId);
  if (verified.status !== "successful" || (expectedReference && verified.tx_ref !== expectedReference)) return false;
  const payment = await prisma.payment.findUnique({ where: { transactionRef: verified.tx_ref } });
  if (!payment || payment.provider !== "FLUTTERWAVE") return false;
  if (payment.status === "SUCCEEDED") return payment.providerTransactionId === String(verified.id);
  if (payment.status !== "PENDING" || payment.currency !== verified.currency.toUpperCase()) return false;
  let verifiedAmount: Prisma.Decimal;
  try { verifiedAmount = new Prisma.Decimal(String(verified.amount)); } catch { return false; }
  if (!verifiedAmount.equals(payment.amount)) return false;

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING", providerTransactionId: null },
      data: { status: "SUCCEEDED", providerTransactionId: String(verified.id), paidAt: now }
    });
    if (claimed.count !== 1) return;
    const subscription = await tx.subscription.findUnique({ where: { workspaceId: payment.workspaceId } });
    const periodStart = subscription?.currentPeriodEnd && subscription.currentPeriodEnd > now ? subscription.currentPeriodEnd : now;
    const periodEnd = addBillingPeriod(periodStart, payment.billingInterval as BillingInterval);
    await tx.subscription.upsert({
      where: { workspaceId: payment.workspaceId },
      create: { workspaceId: payment.workspaceId, provider: "FLUTTERWAVE", plan: payment.plan, status: "ACTIVE", billingInterval: payment.billingInterval, currentPeriodEnd: periodEnd, cancelAtPeriodEnd: false },
      update: { provider: "FLUTTERWAVE", plan: payment.plan, status: "ACTIVE", billingInterval: payment.billingInterval, currentPeriodEnd: periodEnd, cancelAtPeriodEnd: false, gracePeriodEndsAt: null }
    });
    await tx.auditEvent.create({
      data: { workspaceId: payment.workspaceId, action: "billing.payment_succeeded", targetType: "Payment", targetId: payment.id,
        metadata: { provider: "FLUTTERWAVE", transactionId: String(verified.id), plan: payment.plan, interval: payment.billingInterval } }
    });
  });
  const updated = await prisma.payment.findUnique({ where: { id: payment.id } });
  return updated?.status === "SUCCEEDED" && updated.providerTransactionId === String(verified.id);
}
