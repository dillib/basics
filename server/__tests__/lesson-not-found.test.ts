import { describe, expect, it } from "vitest";
import { isNotFoundError, retryUnlessNotFound } from "@/lib/httpErrors";

describe("lesson not-found handling", () => {
  it("treats only a 404 as not found", () => {
    expect(isNotFoundError(new Error("404: Topic not found"))).toBe(true);
    expect(isNotFoundError(new Error("429: Too many requests"))).toBe(false);
    expect(isNotFoundError(new Error("500: oops"))).toBe(false);
    expect(isNotFoundError(null)).toBe(false);
  });

  it("shows not-found at once but still retries other errors", () => {
    expect(retryUnlessNotFound(0, new Error("404: Topic not found"))).toBe(false);
    expect(retryUnlessNotFound(0, new Error("503: busy"))).toBe(true);
    expect(retryUnlessNotFound(1, new Error("503: busy"))).toBe(true);
    expect(retryUnlessNotFound(2, new Error("503: busy"))).toBe(false);
  });
});
