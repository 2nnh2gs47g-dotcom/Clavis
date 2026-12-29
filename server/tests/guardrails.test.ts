import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const SKIP = new Set(["node_modules", "dist", ".git", "coverage"]);

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|json|md|yml|yaml|html|css|svg)$/.test(entry.name) && entry.name !== "guardrails.test.ts") files.push(full);
  }
  return files;
}

describe("product guardrails", () => {
  it("never ships forbidden brand, certification, or personal names", () => {
    const forbidden = [
      /Clavis AI/i,
      /\bSOC 2\b/i,
      /\bcertified\b/i,
      /\bAnthropic\b/i,
      /\bClaude\b/i,
      /\bDilip\b/i,
      /\bSonal\b/i,
      /\bLLC\b/,
    ];
    const hits: string[] = [];
    for (const file of walk(ROOT)) {
      const text = fs.readFileSync(file, "utf8");
      for (const re of forbidden) {
        if (re.test(text)) hits.push(`${path.relative(ROOT, file)} matched ${re}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
