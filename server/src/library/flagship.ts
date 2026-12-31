import { catalogById } from "./catalog.js";
import { LIVE_WORKFLOWS } from "../workflows/detectors.js";
import type { AuthUser, ConnectorId, DemoProfileId } from "../types.js";
import { isDemoProfile } from "../seed/demoData.js";

export interface FlagshipWorkflow {
  key: string;
  name: string;
  systems: string;
  mode: string;
  required_connectors: ConnectorId[];
}

const PROFILE_FLAGSHIP_KEYS: Record<DemoProfileId, string[]> = {
  "field-services": [
    "uc1-renewal-collections-risk",
    "uc2-closed-won-invoice-check",
    "uc3-duplicate-vendor-bill",
    "uc4-early-payment-discounts",
    "uc5-open-ap-aging",
  ],
  manufacturing: ["lib-001", "lib-002", "lib-003", "lib-012", "lib-011"],
  restaurants: ["lib-006", "lib-007", "lib-008", "uc3-duplicate-vendor-bill", "uc5-open-ap-aging"],
  "professional-services": [
    "uc1-renewal-collections-risk",
    "uc2-closed-won-invoice-check",
    "lib-024",
    "lib-016",
    "lib-029",
  ],
  "it-ops": ["lib-026", "lib-027", "lib-028", "lib-030", "lib-020"],
};

function fromCatalog(key: string): FlagshipWorkflow {
  const item = catalogById(key);
  if (item) {
    return {
      key: item.id,
      name: item.name,
      systems: item.systems,
      mode: item.mode,
      required_connectors: item.required_connectors,
    };
  }
  const live = LIVE_WORKFLOWS.find((w) => w.key === key);
  if (!live) throw new Error(`Unknown flagship workflow ${key}`);
  return {
    key: live.key,
    name: live.name,
    systems: live.systems,
    mode: live.mode,
    required_connectors: live.systems.toLowerCase().includes("salesforce")
      ? live.systems.toLowerCase().includes("quickbooks")
        ? ["salesforce", "quickbooks"]
        : ["salesforce"]
      : ["quickbooks"],
  };
}

export function flagshipKeysFor(actor: Pick<AuthUser, "is_demo" | "demo_profile">): string[] {
  if (actor.is_demo && isDemoProfile(actor.demo_profile)) {
    return PROFILE_FLAGSHIP_KEYS[actor.demo_profile];
  }
  return PROFILE_FLAGSHIP_KEYS["field-services"];
}

export function flagshipWorkflowsFor(actor: Pick<AuthUser, "is_demo" | "demo_profile">): FlagshipWorkflow[] {
  return flagshipKeysFor(actor).map(fromCatalog);
}

export function workflowStatusLabel(
  required: ConnectorId[],
  connections: Array<{ provider: string; mode: string; status: string }>,
): "LIVE" | "DEMO" {
  const liveOnly = required.every((provider) => provider === "quickbooks" || provider === "salesforce");
  if (!liveOnly) return "DEMO";
  const allLive = required.every((provider) =>
    connections.some((row) => row.provider === provider && row.status === "connected" && row.mode === "live_oauth"),
  );
  return allLive ? "LIVE" : "DEMO";
}
