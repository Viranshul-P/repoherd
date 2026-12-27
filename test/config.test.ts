import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

describe("parseConfig", () => {
  it("uses safe defaults when there is no config file", () => {
    expect(parseConfig(null)).toEqual({
      mode: "shadow",
      claims: { enabled: true, max_per_user: 2, blocked_labels: [] },
      checks: {
        enabled: true,
        skip_maintainers: true,
        linked_issue: { enabled: true },
        template_filled: { enabled: false, required_sections: [] },
      },
      pr_size: { enabled: false },
    });
    expect(parseConfig("")).toEqual(parseConfig(null));
  });

  it("fills defaults inside a partial block", () => {
    const c = parseConfig("mode: active\nclaims:\n  max_per_user: 3");
    expect(c.mode).toBe("active");
    expect(c.claims).toEqual({ enabled: true, max_per_user: 3, blocked_labels: [] });
  });

  it("accepts a configured template check and validates section names", () => {
    expect(
      parseConfig(
        "checks:\n  template_filled:\n    enabled: true\n    required_sections: [What changed, How I tested it]",
      ),
    ).toMatchObject({
      checks: { template_filled: { enabled: true, required_sections: ["What changed", "How I tested it"] } },
    });
    expect(() => parseConfig("checks:\n  template_filled:\n    required_sections: [42]")).toThrow(/required_sections/);
    expect(() => parseConfig("checks:\n  template_filled:\n    required_sections: ['  ']")).toThrow(
      /required_sections/,
    );
  });

  it("rejects typos and bad values with a readable message", () => {
    expect(() => parseConfig("mod: active")).toThrow(/Invalid repoherd config/);
    expect(() => parseConfig("mode: yolo")).toThrow(/mode/);
    expect(() => parseConfig("claims:\n  max_per_user: 0")).toThrow(/claims\.max_per_user/);
    expect(() => parseConfig("checks:\n  no_such_check: {}")).toThrow(/checks/);
    expect(() => parseConfig("checks:\n  linked_issue:\n    enabld: true")).toThrow(/linked_issue/);
  });
});
