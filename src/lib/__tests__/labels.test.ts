import { describe, it, expect } from "vitest";
import { labelLeaf } from "@/lib/labels";

describe("labelLeaf", () => {
  it("returns the trailing segment of a nested path", () => {
    expect(labelLeaf("Other Services/Amazon/AWS")).toBe("AWS");
  });

  it("returns the whole name when there is no separator", () => {
    expect(labelLeaf("Inbox")).toBe("Inbox");
  });

  it("handles a single level of nesting", () => {
    expect(labelLeaf("Work/Projects")).toBe("Projects");
  });

  it("returns an empty string for a trailing separator", () => {
    expect(labelLeaf("Work/")).toBe("");
  });
});
