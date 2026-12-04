import assert from "node:assert/strict";
import test from "node:test";
import { addBillingPeriod, getConfiguredPlanPrice } from "@/lib/billing/plans";

test("requires server-configured prices and a valid currency", () => {
  assert.equal(getConfiguredPlanPrice("CREATOR", "MONTHLY", {}), null);
  assert.deepEqual(
    getConfiguredPlanPrice("CREATOR", "MONTHLY", {
      FLW_CREATOR_MONTHLY_AMOUNT: "5",
      FLW_CURRENCY: "USD"
    }),
    { plan: "CREATOR", interval: "MONTHLY", amount: "5.00", currency: "USD" }
  );
});

test("keeps UGX amounts as whole shillings", () => {
  assert.deepEqual(
    getConfiguredPlanPrice("CREATOR", "MONTHLY", {
      FLW_CREATOR_MONTHLY_AMOUNT: "15000",
      FLW_CURRENCY: "UGX"
    }),
    { plan: "CREATOR", interval: "MONTHLY", amount: "15000", currency: "UGX" }
  );
  assert.equal(
    getConfiguredPlanPrice("CREATOR", "MONTHLY", {
      FLW_CREATOR_MONTHLY_AMOUNT: "15000.50",
      FLW_CURRENCY: "UGX"
    }),
    null
  );
});

test("rejects invalid prices and unknown plans", () => {
  assert.equal(getConfiguredPlanPrice("CREATOR", "MONTHLY", {
    FLW_CREATOR_MONTHLY_AMOUNT: "-5",
    FLW_CURRENCY: "USD"
  }), null);
  assert.equal(getConfiguredPlanPrice("UNKNOWN", "MONTHLY", {
    FLW_CURRENCY: "USD"
  }), null);
});

test("adds monthly billing periods without overflowing month ends", () => {
  assert.equal(
    addBillingPeriod(new Date("2026-01-31T00:00:00.000Z"), "MONTHLY").toISOString(),
    "2026-02-28T00:00:00.000Z"
  );
});

test("adds annual billing periods", () => {
  assert.equal(
    addBillingPeriod(new Date("2026-06-15T00:00:00.000Z"), "ANNUAL").toISOString(),
    "2027-06-15T00:00:00.000Z"
  );
});
