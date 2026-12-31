import { describe, expect, it } from "vitest";
import { DEMO_ADAPTERS } from "../src/connectors/demo.js";
import { DEMO_CONNECTOR_IDS } from "../src/types.js";

describe("shared connector contract", () => {
  it("registers a demo adapter for every library system", () => {
    expect(DEMO_ADAPTERS.map((a) => a.id).sort()).toEqual([...DEMO_CONNECTOR_IDS].sort());
  });

  it.each(DEMO_ADAPTERS.map((adapter) => [adapter.id, adapter]))(
    "%s implements the read-only demo contract",
    (_id, adapter) => {
      expect(adapter.readOnly).toBe(true);
      expect(adapter.mode).toBe("demo");
      expect(adapter.name.length).toBeGreaterThan(0);
      if (adapter.id !== "quickbooks" && adapter.id !== "salesforce") {
        expect(adapter.liveSupported).toBe(false);
      }
      const result = adapter.read({ asOf: "2026-12-24", profile: "field-services" });
      expect(result.provider).toBe(adapter.id);
      expect(result.as_of).toBe("2026-12-24");
      expect(result.mode).toBe("demo");
      expect(result.read_only).toBe(true);
      const ids = new Set<string>();
      let count = 0;
      for (const rows of Object.values(result.collections)) {
        expect(Array.isArray(rows)).toBe(true);
        for (const row of rows) {
          expect(row.id).toBeTruthy();
          expect(ids.has(row.id)).toBe(false);
          ids.add(row.id);
          count += 1;
        }
      }
      expect(count).toBeGreaterThan(0);
    },
  );
});
