import { afterEach, describe, expect, it } from "vitest";
import { closeDb } from "../src/db/client.js";
import { resetStripeAdapter, setStripeAdapter } from "../src/billing/service.js";
import { demoSession, makeApp, switchRole } from "./helpers.js";

describe("billing scaffolding", () => {
  afterEach(async () => {
    resetStripeAdapter();
    delete process.env.BILLING_ENABLED;
    delete process.env.BILLING_ALLOW_LIVE;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.BILLING_PLAN_STARTER_PRICE_ID;
    await closeDb();
  });

  it("keeps billing off by default and Owner-only", async () => {
    const app = await makeApp();
    const demo = await demoSession(app);
    const operator = await app.inject({ method: "GET", url: "/api/billing", headers: { cookie: demo.cookie } });
    expect(operator.statusCode).toBe(403);

    const owner = await switchRole(app, demo.cookie, "Owner");
    const billing = await app.inject({ method: "GET", url: "/api/billing", headers: { cookie: owner.cookie } });
    expect(billing.statusCode).toBe(200);
    expect(billing.json().enabled).toBe(false);
    expect(billing.json().mode).toBe("disabled");
    expect(billing.json().plans.map((p: { name: string }) => p.name)).toEqual(["Starter", "Growth"]);

    const checkout = await app.inject({
      method: "POST",
      url: "/api/billing/checkout",
      headers: { cookie: owner.cookie, "content-type": "application/json" },
      payload: { plan_id: "starter" },
    });
    expect(checkout.statusCode).toBe(403);
    await app.close();
  });

  it("refuses to start billing with a live Stripe key unless the live flag is set", async () => {
    process.env.BILLING_ENABLED = "1";
    process.env.STRIPE_SECRET_KEY = "sk_live_forbidden_example";
    const app = await makeApp();
    const demo = await demoSession(app);
    const owner = await switchRole(app, demo.cookie, "Owner");
    const billing = await app.inject({ method: "GET", url: "/api/billing", headers: { cookie: owner.cookie } });
    expect(billing.json().live_key_blocked).toBe(true);
    expect(billing.json().key_error).toMatch(/owner approval/i);

    const checkout = await app.inject({
      method: "POST",
      url: "/api/billing/checkout",
      headers: { cookie: owner.cookie, "content-type": "application/json" },
      payload: { plan_id: "starter" },
    });
    expect(checkout.statusCode).toBe(403);
    expect(checkout.json().error).toMatch(/sk_live_/);

    const webhook = await app.inject({
      method: "POST",
      url: "/api/billing/webhook",
      headers: { "content-type": "application/json", "stripe-signature": "sig" },
      payload: { type: "ping" },
    });
    expect(webhook.statusCode).toBe(403);
    await app.close();
  });

  it("handles a mocked Stripe webhook and syncs subscription status", async () => {
    process.env.BILLING_ENABLED = "1";
    process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    process.env.BILLING_PLAN_STARTER_PRICE_ID = "price_test_starter";

    const app = await makeApp();
    const demo = await demoSession(app);
    const owner = await switchRole(app, demo.cookie, "Owner");
    const tenantId = owner.user.tenant_id;

    setStripeAdapter({
      createCheckoutSession: async () => ({ id: "cs_test_123", url: "https://checkout.stripe.test/session" }),
      createPortalSession: async () => ({ url: "https://billing.stripe.test/portal" }),
      constructEvent: () =>
        ({
          type: "checkout.session.completed",
          data: {
            object: {
              metadata: { tenant_id: tenantId },
              client_reference_id: tenantId,
              customer: "cus_test_123",
              subscription: "sub_test_123",
            },
          },
        }) as never,
    });

    const checkout = await app.inject({
      method: "POST",
      url: "/api/billing/checkout",
      headers: { cookie: owner.cookie, "content-type": "application/json" },
      payload: { plan_id: "starter" },
    });
    expect(checkout.statusCode).toBe(200);
    expect(checkout.json().url).toContain("checkout.stripe.test");

    const webhook = await app.inject({
      method: "POST",
      url: "/api/billing/webhook",
      headers: { "content-type": "application/json", "stripe-signature": "test_sig" },
      payload: { id: "evt_test" },
    });
    expect(webhook.statusCode).toBe(200);
    expect(webhook.json().received).toBe(true);

    const billing = await app.inject({ method: "GET", url: "/api/billing", headers: { cookie: owner.cookie } });
    expect(billing.json().account.status).toBe("active");
    expect(billing.json().account.stripe_customer_id).toBe("cus_test_123");

    setStripeAdapter({
      createCheckoutSession: async () => ({ id: "cs_test_123", url: "https://checkout.stripe.test/session" }),
      createPortalSession: async () => ({ url: "https://billing.stripe.test/portal" }),
      constructEvent: () =>
        ({
          type: "customer.subscription.updated",
          data: {
            object: {
              id: "sub_test_123",
              status: "past_due",
              customer: "cus_test_123",
              metadata: { tenant_id: tenantId },
              items: { data: [{ price: { id: "price_test_starter" } }] },
            },
          },
        }) as never,
    });
    const updated = await app.inject({
      method: "POST",
      url: "/api/billing/webhook",
      headers: { "content-type": "application/json", "stripe-signature": "test_sig" },
      payload: { id: "evt_test_2" },
    });
    expect(updated.statusCode).toBe(200);
    const after = await app.inject({ method: "GET", url: "/api/billing", headers: { cookie: owner.cookie } });
    expect(after.json().account.status).toBe("past_due");
    expect(after.json().account.plan_id).toBe("starter");
    await app.close();
  });
});
