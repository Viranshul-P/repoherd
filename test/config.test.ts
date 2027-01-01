import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

describe("parseConfig", () => {
  it("uses safe defaults when there is no config file", () => {
    expect(parseConfig(null)).toEqual({
      mode: "shadow",
      claims: {
        enabled: true,
        max_per_user: 2,
        blocked_labels: [],
        required_labels: [],
      },
      checks: {
        enabled: true,
        skip_maintainers: true,
        linked_issue: {
          enabled: true,
        },
        title_length: {
          enabled: false,
          min_length: 10,
        },
      },
      pr_size: {
        enabled: false,
      },
    });
    expect(parseConfig("")).toEqual(parseConfig(null));
  });

  it("fills defaults inside a partial block", () => {
    const c = parseConfig("mode: active\nclaims:\n  max_per_user: 3");
    expect(c.mode).toBe("active");
    expect(c.claims).toEqual({ enabled: true, max_per_user: 3, blocked_labels: [], required_labels: [] });
  });

  it("accepts required claim labels and rejects non-string entries", () => {
    const c = parseConfig("claims:\n  required_labels: [SWoC27, help-wanted]");
    expect(c.claims.required_labels).toEqual(["SWoC27", "help-wanted"]);
    expect(() => parseConfig("claims:\n  required_labels: [123]")).toThrow(/claims\.required_labels/);
  });

  it.each([0, 1.5])("rejects a title minimum of %s", (min) => {
    expect(() => parseConfig(`checks:\n  title_length:\n    min_length: ${min}`)).toThrow(/title_length\.min_length/);
  });

  it("rejects typos and bad values with a readable message", () => {
    expect(() => parseConfig("mod: active")).toThrow(/Invalid repoherd config/);
    expect(() => parseConfig("mode: yolo")).toThrow(/mode/);
    expect(() => parseConfig("claims:\n  max_per_user: 0")).toThrow(/claims\.max_per_user/);
    expect(() => parseConfig("checks:\n  no_such_check: {}")).toThrow(/checks/);
    expect(() => parseConfig("checks:\n  linked_issue:\n    enabld: true")).toThrow(/linked_issue/);
  });
});
