import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAndApplyFlutterwavePayment } from "@/lib/billing/flutterwave";
import { hashWebhookPayload, isValidFlutterwaveWebhookHash } from "@/lib/billing/flutterwave-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type WebhookPayload = { event?: string; data?: { id?: number | string; status?: string; tx_ref?: string } };

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (!isValidFlutterwaveWebhookHash(request.headers.get("verif-hash"), process.env.FLW_WEBHOOK_SECRET_HASH)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }
  let payload: WebhookPayload;
  try { payload = JSON.parse(rawBody) as WebhookPayload; }
  catch { return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 }); }
  const event = payload.event || "unknown";
  const transactionId = payload.data?.id ? String(payload.data.id) : "";
  const status = payload.data?.status || "unknown";
  if (!transactionId) return NextResponse.json({ received: true });
  const providerEventId = event + ":" + transactionId + ":" + status;
  let eventRecord;
  try {
    eventRecord = await prisma.paymentWebhookEvent.create({
      data: { provider: "FLUTTERWAVE", providerEventId, eventType: event, transactionRef: payload.data?.tx_ref || null, payloadHash: hashWebhookPayload(rawBody) }
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const existing = await prisma.paymentWebhookEvent.findUnique({ where: { providerEventId } });
      if (existing?.processedAt) return NextResponse.json({ received: true, duplicate: true });
      eventRecord = existing;
    } else {
      return NextResponse.json({ error: "Could not record webhook" }, { status: 500 });
    }
  }
  if (!eventRecord) return NextResponse.json({ error: "Could not record webhook" }, { status: 500 });
  try {
    const applied = await verifyAndApplyFlutterwavePayment(transactionId, payload.data?.tx_ref);
    await prisma.paymentWebhookEvent.update({ where: { id: eventRecord.id }, data: { processedAt: new Date(), transactionRef: payload.data?.tx_ref || null } });
    return NextResponse.json({ received: true, applied });
  } catch {
    return NextResponse.json({ error: "Payment verification is temporarily unavailable" }, { status: 503 });
  }
}
