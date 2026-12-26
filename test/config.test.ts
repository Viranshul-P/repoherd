import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

describe("parseConfig", () => {
  it("uses safe defaults when there is no config file", () => {
    expect(parseConfig(null)).toEqual({
      mode: "shadow",
      claims: { enabled: true, max_per_user: 2, blocked_labels: [] },
      checks: { enabled: true, skip_maintainers: true, linked_issue: { enabled: true } },
      pr_size: { enabled: false, small_max: 50, medium_max: 250 },
    });
    expect(parseConfig("")).toEqual(parseConfig(null));
  });

  it("fills defaults inside a partial block", () => {
    const c = parseConfig("mode: active\nclaims:\n  max_per_user: 3");
    expect(c.mode).toBe("active");
    expect(c.claims).toEqual({ enabled: true, max_per_user: 3, blocked_labels: [] });
  });

  it("rejects typos and bad values with a readable message", () => {
    expect(() => parseConfig("mod: active")).toThrow(/Invalid repoherd config/);
    expect(() => parseConfig("mode: yolo")).toThrow(/mode/);
    expect(() => parseConfig("claims:\n  max_per_user: 0")).toThrow(/claims\.max_per_user/);
    expect(() => parseConfig("checks:\n  no_such_check: {}")).toThrow(/checks/);
    expect(() => parseConfig("checks:\n  linked_issue:\n    enabld: true")).toThrow(/linked_issue/);
  });
});

describe("PR size configuration", () => {
  it("accepts custom size limits", () => {
    const config = parseConfig("pr_size: { small_max: 20, medium_max: 100 }");
    expect(config.pr_size.small_max).toBe(20);
    expect(config.pr_size.medium_max).toBe(100);
  });

  it.each([
    [50, 50],
    [100, 50],
  ])("rejects invalid limit ordering", (small, medium) => {
    expect(() => parseConfig(`pr_size: { small_max: ${small}, medium_max: ${medium} }`)).toThrow(
      /small_max must be less than medium_max/,
    );
  });

  it.each(["small_max", "medium_max"])("rejects invalid %s values", (key) => {
    for (const value of [0, -1, 1.5]) {
      expect(() => parseConfig(`pr_size: { ${key}: ${value} }`)).toThrow(/Invalid repoherd config/);
    }
  });
});
