"use client";

import { useState } from "react";
import { ArrowUpRight, Check, LoaderCircle } from "lucide-react";

const plans = [
  { id: "CREATOR", name: "Creator", description: "For individual creators building a consistent publishing routine." },
  { id: "PRO_CREATOR", name: "Pro Creator", description: "For frequent publishers managing several channels." },
  { id: "AGENCY", name: "Agency", description: "For teams managing multiple clients and workspaces." }
] as const;

type Price = { amount: string; currency: string } | null;
type Prices = Record<string, Record<"MONTHLY" | "ANNUAL", Price>>;

export function BillingPlans({ prices }: { prices: Prices }) {
  const [interval, setInterval] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function startCheckout(plan: string) {
    setLoading(plan);
    setError("");
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ plan, interval })
      });
      const result = await response.json() as { checkoutUrl?: string; error?: string };
      if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Could not start checkout.");
      window.location.assign(result.checkoutUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start checkout.");
      setLoading(null);
    }
  }

  return <section className="billing-plans">
    <div className="billing-plans-head"><div><h2>Choose your plan</h2><p>Monthly and annual billing are available where configured.</p></div>
      <div className="billing-toggle">
        <button type="button" className={interval === "MONTHLY" ? "selected" : ""} onClick={() => setInterval("MONTHLY")}>Monthly</button>
        <button type="button" className={interval === "ANNUAL" ? "selected" : ""} onClick={() => setInterval("ANNUAL")}>Annual</button>
      </div>
    </div>
    <div className="billing-plan-grid">
      {plans.map((plan) => {
        const price = prices[plan.id]?.[interval] ?? null;
        return <article className="billing-plan-card" key={plan.id}>
        <span className="billing-label">{interval === "MONTHLY" ? "MONTHLY PLAN" : "ANNUAL PLAN"}</span>
        <h3>{plan.name}</h3><div className="billing-price">{price ? price.currency + " " + price.amount : "Price not configured"}<span> / {interval === "MONTHLY" ? "month" : "year"}</span></div><p>{plan.description}</p>
        <ul><li><Check size={14}/> Workspace-based subscription</li><li><Check size={14}/> Shared web and mobile access</li><li><Check size={14}/> Secure hosted checkout</li></ul>
        <button type="button" disabled={loading !== null || !price} onClick={() => void startCheckout(plan.id)}>
          {loading === plan.id ? <><LoaderCircle size={15} className="spin"/> Preparing checkout</> : <>Continue to payment <ArrowUpRight size={15}/></>}
        </button>
      </article>;
      })}
    </div>
    {error && <p className="billing-error" role="alert">{error}</p>}
    <p className="billing-footnote">Plan prices are configured by the ClipFlow team and are not accepted from the browser. Checkout remains unavailable until the payment gateway is configured.</p>
  </section>;
}
