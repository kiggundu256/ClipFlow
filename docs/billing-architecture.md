# ClipFlow billing architecture

## Decisions

- Support both monthly and annual subscriptions.
- Keep one subscription per workspace, consistent with the existing workspace billing model.
- Start with Flutterwave hosted checkout; keep the provider field and payment records provider-neutral so another gateway can be added without rewriting subscription entitlements.
- Mobile and web clients use the same billing API and workspace subscription.
- Never activate a paid plan from a browser redirect. Only a server-verified provider response/webhook can mark a payment successful.

## Initial plans

The product prices are configuration, not hard-coded assumptions. Configure plan amounts and currency through server-side environment variables or a later admin-managed pricing table. Do not accept amounts, currency, plan entitlement, workspace ID, or billing interval as trusted values from the browser.

Proposed initial commercial tiers:
- Creator: USD 5/month or USD 50/year.
- Pro Creator: USD 10/month or USD 100/year.
- Agency: from USD 20/month or USD 200/year.

These are proposed launch prices and must be confirmed before live checkout. Uganda shilling pricing can be added as a separate price book after merchant settlement and gateway currency support are confirmed.

## Payment lifecycle

1. An authenticated workspace owner/admin requests checkout for an allow-listed plan and interval.
2. The server resolves the configured amount and currency, creates a cryptographically random transaction reference, and stores a PENDING Payment.
3. The server creates a Flutterwave hosted checkout session and returns only the checkout URL.
4. The browser or mobile client opens the hosted checkout.
5. A redirect is informational only. The server verifies the transaction directly with Flutterwave and checks transaction reference, amount, currency, and successful status against the stored payment.
6. A verified webhook is processed idempotently. The unique transaction reference/provider transaction ID and unique webhook event ID prevent duplicate processing.
7. Only then does the server update the workspace Subscription and paid entitlements.
8. Failed, canceled, expired, refunded, and disputed transactions never grant paid access.

## Security requirements

- Keep the Flutterwave secret key and webhook secret hash server-side only.
- Verify webhook signatures using the exact documented signature mechanism for the selected Flutterwave API version.
- Verify every transaction server-to-server before granting entitlements.
- Compare amount, currency, and transaction reference to the pending database record.
- Process webhook events and subscription updates in a database transaction.
- Make webhook processing idempotent and safe under concurrent delivery.
- Never trust a client-provided price or subscription status.
- Do not store card numbers, CVVs, or raw payment credentials.
- Log provider references and outcome codes, not secrets or full sensitive payloads.

## Recurring billing and mobile stores

Monthly and annual plans are supported as product intervals. Automatic renewal capability depends on the payment method and gateway product actually enabled for the merchant. Card-based recurring billing and mobile-money renewals must be represented separately; do not promise automatic mobile-money debits until Flutterwave confirms support for the account and method.

Mobile applications must follow Google Play and Apple App Store payment rules for digital subscriptions in each storefront/region. The apps should share entitlement state with the backend, but must not bypass required in-app purchase flows where store policy requires them. External checkout links are only used where the relevant store policy permits them.

## Required production configuration

- FLW_SECRET_KEY
- FLW_WEBHOOK_SECRET_HASH
- FLW_PUBLIC_KEY (only if a client-side provider component is later required; hosted checkout does not require exposing it)
- FLW_CURRENCY
- FLW_CREATOR_MONTHLY_AMOUNT
- FLW_CREATOR_ANNUAL_AMOUNT
- FLW_PRO_MONTHLY_AMOUNT
- FLW_PRO_ANNUAL_AMOUNT
- FLW_AGENCY_MONTHLY_AMOUNT
- FLW_AGENCY_ANNUAL_AMOUNT

No live values should be committed to the repository.
