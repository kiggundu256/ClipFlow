import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CreditCard } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getConfiguredPlanPrice } from "@/lib/billing/plans";
import { BillingPlans } from "./billing-plans";

export const dynamic = "force-dynamic";

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const membership = user.memberships[0];
  if (!membership) redirect("/register");

  const [subscription, payments] = await Promise.all([
    prisma.subscription.findUnique({ where: { workspaceId: membership.workspaceId } }),
    prisma.payment.findMany({
      where: { workspaceId: membership.workspaceId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, plan: true, billingInterval: true, amount: true, currency: true, status: true, createdAt: true, paidAt: true }
    })
  ]);

  const canManage = ["OWNER", "ADMIN"].includes(membership.role);
  const params = await searchParams;
  const prices = {
    CREATOR: {
      MONTHLY: getConfiguredPlanPrice("CREATOR", "MONTHLY"),
      ANNUAL: getConfiguredPlanPrice("CREATOR", "ANNUAL")
    },
    PRO_CREATOR: {
      MONTHLY: getConfiguredPlanPrice("PRO_CREATOR", "MONTHLY"),
      ANNUAL: getConfiguredPlanPrice("PRO_CREATOR", "ANNUAL")
    },
    AGENCY: {
      MONTHLY: getConfiguredPlanPrice("AGENCY", "MONTHLY"),
      ANNUAL: getConfiguredPlanPrice("AGENCY", "ANNUAL")
    }
  };
  return <main className="billing-page">
    <header className="billing-top"><Link href="/"><ArrowLeft size={16}/> Back to workspace</Link><span>CLIPFLOW / BILLING</span></header>
    <section className="billing-content">
      <div className="billing-eyebrow">WORKSPACE SUBSCRIPTION</div>
      <h1>Plans and billing.</h1>
      <p className="billing-lead">Choose a monthly or annual plan. Your workspace subscription is shared across web, Android and iOS.</p>
      <article className="billing-current">
        <div><span className="billing-label">CURRENT PLAN</span><h2>{subscription?.plan === "FREE" || !subscription ? "Free" : subscription.plan.replaceAll("_", " ")}</h2>
          <p>{subscription?.status || "ACTIVE"}{subscription?.currentPeriodEnd ? " · Renews or expires " + subscription.currentPeriodEnd.toLocaleDateString() : ""}</p>
        </div>
        <div className="billing-status"><CreditCard size={18}/>{subscription?.billingInterval || "No paid billing interval"}</div>
      </article>
      {params.payment === "success" ? <p className="billing-message success">Payment verified. Your subscription is active.</p> : null}
      {params.payment === "pending" ? <p className="billing-message">Payment received but verification is still pending. Refresh this page shortly.</p> : null}
      {params.payment === "unverified" ? <p className="billing-message">We could not verify that payment. Your plan has not been upgraded.</p> : null}
      {canManage ? <BillingPlans prices={prices} /> : <p className="billing-message">Only workspace owners and admins can change the subscription.</p>}
      <div className="billing-history">
        <h2>Payment history</h2>
        {payments.length === 0 ? <p>No payments have been recorded yet.</p> : <div className="billing-table">
          {payments.map((payment) => <div className="billing-row" key={payment.id}>
            <div><b>{payment.plan.replaceAll("_", " ")}</b><span>{payment.billingInterval.toLowerCase()} · {payment.createdAt.toLocaleDateString()}</span></div>
            <strong>{payment.currency} {payment.amount.toString()}</strong>
            <span className={"billing-pill " + payment.status.toLowerCase()}>{payment.status}</span>
          </div>)}
        </div>}
      </div>
      <p className="billing-footnote">Payments are confirmed by ClipFlow&apos;s server before paid features are enabled. Card and mobile-money options depend on the payment methods activated for the merchant account.</p>
    </section>
  </main>;
}
