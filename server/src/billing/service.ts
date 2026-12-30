import Stripe from "stripe";
import { getDb } from "../db/client.js";
import { nowIso } from "../crypto.js";
import { audit, HttpError } from "../services.js";
import type { AuthUser } from "../types.js";
import {
  assertBillingKeySafe,
  billingEnabled,
  billingPlans,
  billingPublicStatus,
  stripeSecretKey,
  stripeWebhookSecret,
} from "./config.js";

export interface StripeAdapter {
  createCheckoutSession(opts: {
    customerId?: string | null;
    priceId: string;
    tenantId: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ id: string; url: string | null }>;
  createPortalSession(opts: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  constructEvent(payload: Buffer | string, signature: string, secret: string): Stripe.Event;
}

function liveClient(): Stripe {
  assertBillingKeySafe();
  const key = stripeSecretKey();
  if (!key) throw new HttpError(400, "STRIPE_SECRET_KEY is not set");
  return new Stripe(key);
}

const defaultAdapter: StripeAdapter = {
  async createCheckoutSession(opts) {
    const stripe = liveClient();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: opts.customerId || undefined,
      line_items: [{ price: opts.priceId, quantity: 1 }],
      success_url: opts.successUrl,
      cancel_url: opts.cancelUrl,
      client_reference_id: opts.tenantId,
      metadata: { tenant_id: opts.tenantId },
    });
    return { id: session.id, url: session.url };
  },
  async createPortalSession(opts) {
    const stripe = liveClient();
    const session = await stripe.billingPortal.sessions.create({
      customer: opts.customerId,
      return_url: opts.returnUrl,
    });
    return { url: session.url };
  },
  constructEvent(payload, signature, secret) {
    const stripe = liveClient();
    return stripe.webhooks.constructEvent(payload, signature, secret);
  },
};

export let stripeAdapter: StripeAdapter = defaultAdapter;

export function setStripeAdapter(adapter: StripeAdapter): void {
  stripeAdapter = adapter;
}

export function resetStripeAdapter(): void {
  stripeAdapter = defaultAdapter;
}

function requireOwner(actor: AuthUser) {
  if (actor.role !== "Owner") throw new HttpError(403, "Only an Owner can manage billing");
}

function requireBillingReady() {
  if (!billingEnabled()) throw new HttpError(403, "Billing is not enabled");
  try {
    assertBillingKeySafe();
  } catch (err) {
    throw new HttpError(403, (err as Error).message);
  }
}

export async function getBillingAccount(tenantId: string) {
  return getDb().get<{
    tenant_id: string;
    stripe_customer_id: string | null;
    stripe_subscription_id: string | null;
    plan_id: string | null;
    status: string;
    updated_at: string;
  }>(`SELECT * FROM billing_accounts WHERE tenant_id = ?`, [tenantId]);
}

async function upsertBillingAccount(opts: {
  tenantId: string;
  customerId?: string | null;
  subscriptionId?: string | null;
  planId?: string | null;
  status: string;
}) {
  const existing = await getBillingAccount(opts.tenantId);
  if (existing) {
    await getDb().run(
      `UPDATE billing_accounts SET stripe_customer_id = ?, stripe_subscription_id = ?, plan_id = ?, status = ?, updated_at = ?
       WHERE tenant_id = ?`,
      [
        opts.customerId ?? existing.stripe_customer_id,
        opts.subscriptionId ?? existing.stripe_subscription_id,
        opts.planId ?? existing.plan_id,
        opts.status,
        nowIso(),
        opts.tenantId,
      ],
    );
  } else {
    await getDb().run(
      `INSERT INTO billing_accounts (tenant_id, stripe_customer_id, stripe_subscription_id, plan_id, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [opts.tenantId, opts.customerId ?? null, opts.subscriptionId ?? null, opts.planId ?? null, opts.status, nowIso()],
    );
  }
}

export async function billingOverview(actor: AuthUser) {
  requireOwner(actor);
  const account = await getBillingAccount(actor.tenant_id);
  return {
    ...billingPublicStatus(),
    account: account || { status: "none", plan_id: null, stripe_customer_id: null, stripe_subscription_id: null },
  };
}

export async function createCheckout(actor: AuthUser, planId: string, origin: string) {
  requireOwner(actor);
  requireBillingReady();
  const plan = billingPlans().find((p) => p.id === planId);
  if (!plan) throw new HttpError(400, "Unknown plan");
  if (plan.placeholder) throw new HttpError(400, "Plan price IDs are placeholders; set BILLING_PLAN_*_PRICE_ID from Stripe test mode");
  const account = await getBillingAccount(actor.tenant_id);
  const session = await stripeAdapter.createCheckoutSession({
    customerId: account?.stripe_customer_id,
    priceId: plan.price_id,
    tenantId: actor.tenant_id,
    successUrl: `${origin}/app/billing?checkout=success`,
    cancelUrl: `${origin}/app/billing?checkout=cancel`,
  });
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: "billing_checkout_started",
    entityType: "billing",
    entityId: session.id,
    detail: { plan_id: plan.id, price_id: plan.price_id, mode: "test" },
  });
  return session;
}

export async function createPortal(actor: AuthUser, origin: string) {
  requireOwner(actor);
  requireBillingReady();
  const account = await getBillingAccount(actor.tenant_id);
  if (!account?.stripe_customer_id) throw new HttpError(400, "No Stripe customer is linked to this workspace");
  const session = await stripeAdapter.createPortalSession({
    customerId: account.stripe_customer_id,
    returnUrl: `${origin}/app/billing`,
  });
  await audit({
    tenantId: actor.tenant_id,
    actor,
    action: "billing_portal_opened",
    entityType: "billing",
    detail: { customer_id: account.stripe_customer_id },
  });
  return session;
}

export async function handleStripeWebhook(payload: Buffer | string, signature: string | undefined) {
  if (!billingEnabled()) throw new HttpError(403, "Billing is not enabled");
  try {
    assertBillingKeySafe();
  } catch (err) {
    throw new HttpError(403, (err as Error).message);
  }
  const secret = stripeWebhookSecret();
  if (!secret) throw new HttpError(400, "STRIPE_WEBHOOK_SECRET is not set");
  if (!signature) throw new HttpError(400, "Missing Stripe signature");
  let event: Stripe.Event;
  try {
    event = stripeAdapter.constructEvent(payload, signature, secret);
  } catch {
    throw new HttpError(400, "Invalid Stripe webhook signature");
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const tenantId = session.metadata?.tenant_id || session.client_reference_id;
    if (tenantId) {
      await upsertBillingAccount({
        tenantId,
        customerId: typeof session.customer === "string" ? session.customer : session.customer?.id || null,
        subscriptionId: typeof session.subscription === "string" ? session.subscription : session.subscription?.id || null,
        status: "active",
      });
      await audit({
        tenantId,
        action: "billing_subscription_synced",
        entityType: "billing",
        detail: { event: event.type, status: "active" },
      });
    }
  }

  if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    const tenantId = sub.metadata?.tenant_id;
    const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const row = tenantId
      ? await getBillingAccount(tenantId)
      : await getDb().get<{ tenant_id: string }>(`SELECT tenant_id FROM billing_accounts WHERE stripe_customer_id = ?`, [
          customerId,
        ]);
    const resolvedTenant = tenantId || row?.tenant_id;
    if (resolvedTenant) {
      const priceId = sub.items?.data?.[0]?.price?.id || null;
      const plan = billingPlans().find((p) => p.price_id === priceId);
      await upsertBillingAccount({
        tenantId: resolvedTenant,
        customerId,
        subscriptionId: sub.id,
        planId: plan?.id || null,
        status: event.type === "customer.subscription.deleted" ? "canceled" : sub.status,
      });
      await audit({
        tenantId: resolvedTenant,
        action: "billing_subscription_synced",
        entityType: "billing",
        detail: { event: event.type, status: sub.status },
      });
    }
  }

  return { received: true, type: event.type };
}
