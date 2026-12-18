/**
 * Guardrail for docs/DESIGN.md: colours and font sizes in the app come from
 * tokens, never a raw Tailwind palette colour (green-600, amber-500…) or a
 * one-off pixel size (text-[11px]).
 *
 * Older files still hold some; they are listed with their current count in
 * design-token-baseline.json. The test fails when a file goes over its count
 * or a new file adds one. When you clean a file up, lower its count (or
 * delete its line) so it can't slide back.
 */
import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import baseline from "./design-token-baseline.json";

const ROOT = path.resolve(__dirname, "../../client/src");

export const RAW_COLOUR =
  /\b(?:bg|text|border|ring|fill|stroke|from|via|to|divide|outline|decoration|placeholder|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
export const ONE_OFF_SIZE = /\btext-\[\d+(?:\.\d+)?(?:px|rem)\]/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(tsx?|css)$/.test(name) ? [full] : [];
  });
}

export function countViolations(source: string): number {
  return (source.match(RAW_COLOUR)?.length ?? 0) + (source.match(ONE_OFF_SIZE)?.length ?? 0);
}

function currentCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const file of files(ROOT)) {
    const n = countViolations(readFileSync(file, "utf8"));
    if (n > 0) out[path.relative(ROOT, file).split(path.sep).join("/")] = n;
  }
  return out;
}

describe("design tokens (docs/DESIGN.md)", () => {
  it("spots raw palette colours and one-off sizes", () => {
    expect(countViolations('className="bg-green-600 text-white"')).toBe(1);
    expect(countViolations('className="text-[11px] border-amber-500/40"')).toBe(2);
    expect(countViolations('className="bg-success text-muted-foreground text-sm"')).toBe(0);
  });

  it("no file adds a raw colour or one-off size", () => {
    const allowed = baseline as Record<string, number>;
    const over = Object.entries(currentCounts())
      .filter(([file, n]) => n > (allowed[file] ?? 0))
      .map(([file, n]) => `${file}: ${n} (allowed ${allowed[file] ?? 0})`);
    expect(over, "Use tokens from docs/DESIGN.md instead").toEqual([]);
  });
});
