export type BillingPlan = "CREATOR" | "PRO_CREATOR" | "AGENCY";
export type BillingInterval = "MONTHLY" | "ANNUAL";

type PlanPrice = { plan: BillingPlan; interval: BillingInterval; amount: string; currency: string; paymentPlanId?: string };

const PRICE_ENV: Record<BillingPlan, Record<BillingInterval, string>> = {
  CREATOR: { MONTHLY: "FLW_CREATOR_MONTHLY_AMOUNT", ANNUAL: "FLW_CREATOR_ANNUAL_AMOUNT" },
  PRO_CREATOR: { MONTHLY: "FLW_PRO_MONTHLY_AMOUNT", ANNUAL: "FLW_PRO_ANNUAL_AMOUNT" },
  AGENCY: { MONTHLY: "FLW_AGENCY_MONTHLY_AMOUNT", ANNUAL: "FLW_AGENCY_ANNUAL_AMOUNT" }
};
const PAYMENT_PLAN_ENV: Record<BillingPlan, Record<BillingInterval, string>> = {
  CREATOR: { MONTHLY: "FLW_CREATOR_MONTHLY_PAYMENT_PLAN_ID", ANNUAL: "FLW_CREATOR_ANNUAL_PAYMENT_PLAN_ID" },
  PRO_CREATOR: { MONTHLY: "FLW_PRO_MONTHLY_PAYMENT_PLAN_ID", ANNUAL: "FLW_PRO_ANNUAL_PAYMENT_PLAN_ID" },
  AGENCY: { MONTHLY: "FLW_AGENCY_MONTHLY_PAYMENT_PLAN_ID", ANNUAL: "FLW_AGENCY_ANNUAL_PAYMENT_PLAN_ID" }
};

export function getConfiguredPlanPrice(plan: string, interval: string, env: Readonly<Record<string, string | undefined>> = process.env): PlanPrice | null {
  if (!Object.hasOwn(PRICE_ENV, plan) || (interval !== "MONTHLY" && interval !== "ANNUAL")) return null;
  const typedPlan = plan as BillingPlan;
  const typedInterval = interval as BillingInterval;
  const amount = env[PRICE_ENV[typedPlan][typedInterval]]?.trim();
  const currency = (env.FLW_CURRENCY || "").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  const amountPattern = currency === "UGX" ? /^\d+$/ : /^\d+(?:\.\d{1,2})?$/;
  if (!amount || !amountPattern.test(amount) || Number(amount) <= 0) return null;
  const paymentPlanId = env[PAYMENT_PLAN_ENV[typedPlan][typedInterval]]?.trim();
  return { plan: typedPlan, interval: typedInterval, amount: currency === "UGX" ? String(Number(amount)) : Number(amount).toFixed(2), currency, ...(paymentPlanId ? { paymentPlanId } : {}) };
}

export function addBillingPeriod(start: Date, interval: BillingInterval): Date {
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  if (interval === "ANNUAL") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end;
}
