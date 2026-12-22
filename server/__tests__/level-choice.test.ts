import { afterEach, describe, expect, it, vi } from "vitest";
import { LEVEL_CHOICES, LEVEL_LABELS } from "@shared/levels";
import { loadLevel, saveLevel } from "@/lib/levelChoice";

function fakeStorage() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
  return m;
}

describe("lesson level choice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("remembers the last pick and ignores anything unknown", () => {
    const m = fakeStorage();
    expect(loadLevel()).toBe("adult");
    saveLevel("teen");
    expect(loadLevel()).toBe("teen");
    m.set("lesson:level", "wizard");
    expect(loadLevel()).toBe("adult");
  });

  it("works when storage is blocked", () => {
    vi.stubGlobal("localStorage", { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
    expect(() => saveLevel("kid")).not.toThrow();
    expect(loadLevel()).toBe("adult");
  });

  it("renames the choice without touching what search engines read", () => {
    expect(LEVEL_CHOICES.adult).toBe("College & adults");
    expect(LEVEL_LABELS.adult).toBe("Adults");
  });
});
