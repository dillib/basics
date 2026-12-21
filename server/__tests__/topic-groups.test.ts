import { describe, expect, it } from "vitest";
import { groupByField } from "@/lib/topicGroups";

const t = (slug: string, category: string) => ({ slug, category });

describe("groupByField", () => {
  it("keeps every lesson exactly once, a few up front and the rest behind Show all", () => {
    const topics = [t("a", "Physics"), t("b", "Quantum Physics"), t("c", "Physics"), t("d", "Physics"), t("e", "Biology"), t("f", "")];
    const groups = groupByField(topics, 3);
    expect(groups.map((g) => [g.field, g.first.length, g.rest.length])).toEqual([
      ["Biology & Health", 1, 0],
      ["Physics", 3, 1],
      ["Other", 1, 0],
    ]);
    expect(groups.flatMap((g) => [...g.first, ...g.rest]).map((x) => x.slug).sort()).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});
