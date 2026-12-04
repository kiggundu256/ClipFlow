import assert from "node:assert/strict";
import test from "node:test";
import { hashWebhookPayload, isValidFlutterwaveWebhookHash } from "@/lib/billing/flutterwave-utils";

test("validates Flutterwave v3 webhook secret hashes", () => {
  assert.equal(isValidFlutterwaveWebhookHash("shared-secret", "shared-secret"), true);
  assert.equal(isValidFlutterwaveWebhookHash("wrong-secret", "shared-secret"), false);
  assert.equal(isValidFlutterwaveWebhookHash(null, "shared-secret"), false);
  assert.equal(isValidFlutterwaveWebhookHash("shared-secret", undefined), false);
});
test("hashes webhook payloads deterministically", () => {
  const raw = '{"event":"charge.completed"}';
  assert.equal(hashWebhookPayload(raw), hashWebhookPayload(raw));
  assert.equal(hashWebhookPayload(raw).length, 64);
});
