import { NextRequest, NextResponse } from "next/server";
import { verifyAndApplyFlutterwavePayment } from "@/lib/billing/flutterwave";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const url = new URL("/billing", request.url);
  const transactionId = request.nextUrl.searchParams.get("transaction_id");
  const transactionRef = request.nextUrl.searchParams.get("tx_ref");
  if (!transactionId || !transactionRef) {
    url.searchParams.set("payment", "unverified");
    return NextResponse.redirect(url);
  }
  try {
    const verified = await verifyAndApplyFlutterwavePayment(transactionId, transactionRef);
    url.searchParams.set("payment", verified ? "success" : "unverified");
  } catch {
    url.searchParams.set("payment", "pending");
  }
  return NextResponse.redirect(url);
}
