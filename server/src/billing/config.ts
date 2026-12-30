export interface BillingPlan {
  id: string;
  name: string;
  price_id: string;
  placeholder: boolean;
}

export function billingEnabled(): boolean {
  return process.env.BILLING_ENABLED === "1" || process.env.BILLING_ENABLED === "true";
}

export function billingAllowLive(): boolean {
  return process.env.BILLING_ALLOW_LIVE === "1" || process.env.BILLING_ALLOW_LIVE === "true";
}

export function stripeSecretKey(): string {
  return process.env.STRIPE_SECRET_KEY || "";
}

export function stripeWebhookSecret(): string {
  return process.env.STRIPE_WEBHOOK_SECRET || "";
}

export function isLiveStripeKey(key = stripeSecretKey()): boolean {
  return key.startsWith("sk_live_");
}

export function billingPlans(): BillingPlan[] {
  const starterPrice = process.env.BILLING_PLAN_STARTER_PRICE_ID || "price_placeholder_starter";
  const growthPrice = process.env.BILLING_PLAN_GROWTH_PRICE_ID || "price_placeholder_growth";
  return [
    {
      id: "starter",
      name: process.env.BILLING_PLAN_STARTER_NAME || "Starter",
      price_id: starterPrice,
      placeholder: starterPrice.startsWith("price_placeholder_"),
    },
    {
      id: "growth",
      name: process.env.BILLING_PLAN_GROWTH_NAME || "Growth",
      price_id: growthPrice,
      placeholder: growthPrice.startsWith("price_placeholder_"),
    },
  ];
}

export function assertBillingKeySafe(): void {
  const key = stripeSecretKey();
  if (isLiveStripeKey(key) && !billingAllowLive()) {
    throw new Error(
      "Live Stripe keys (sk_live_) are refused unless BILLING_ALLOW_LIVE=1. Live billing requires owner approval.",
    );
  }
}

export function billingPublicStatus() {
  const enabled = billingEnabled();
  let live_key_blocked = false;
  let key_error: string | null = null;
  try {
    if (enabled) assertBillingKeySafe();
  } catch (err) {
    live_key_blocked = true;
    key_error = (err as Error).message;
  }
  const key = stripeSecretKey();
  return {
    enabled,
    mode: !enabled ? "disabled" : key.startsWith("sk_test_") ? "test" : key ? "configured" : "missing_key",
    live_key_blocked,
    key_error,
    allow_live: billingAllowLive(),
    plans: billingPlans(),
    note: "Billing scaffolding runs in Stripe test mode only. Live billing requires owner approval.",
  };
}
