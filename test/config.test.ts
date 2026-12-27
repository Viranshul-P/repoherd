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
        blocked_files: { enabled: false, paths: [] },
      },
      pr_size: { enabled: false },
      path_labels: {},
    });
    expect(parseConfig("")).toEqual(parseConfig(null));
  });

  it("fills defaults inside a partial block", () => {
    const c = parseConfig("mode: active\nclaims:\n  max_per_user: 3");
    expect(c.mode).toBe("active");
    expect(c.claims).toEqual({ enabled: true, max_per_user: 3, blocked_labels: [] });
  });

  it("accepts path label mappings", () => {
    const c = parseConfig("path_labels:\n  docs: [docs/, README.md]");
    expect(c.path_labels).toEqual({ docs: ["docs/", "README.md"] });
  });

  it("rejects invalid path label mappings", () => {
    expect(() => parseConfig("path_labels:\n  docs: true")).toThrow(/path_labels/);
    expect(() => parseConfig("path_labels:\n  docs: [123]")).toThrow(/path_labels/);
    expect(() => parseConfig('path_labels:\n  docs: [""]')).toThrow(/path_labels/);
    expect(() => parseConfig('path_labels:\n  "": [docs/]')).toThrow(/path_labels/);
  });

  it("accepts blocked file configuration", () => {
    const c = parseConfig("checks:\n  blocked_files:\n    enabled: true\n    paths: [dist/, package-lock.json]");
    expect(c.checks).toMatchObject({
      blocked_files: {
        enabled: true,
        paths: ["dist/", "package-lock.json"],
      },
    });
  });

  it("rejects empty blocked paths", () => {
    expect(() => parseConfig('checks:\n  blocked_files:\n    paths: [""]')).toThrow(/blocked_files/);
  });

  it("rejects typos and bad values with a readable message", () => {
    expect(() => parseConfig("mod: active")).toThrow(/Invalid repoherd config/);
    expect(() => parseConfig("mode: yolo")).toThrow(/mode/);
    expect(() => parseConfig("claims:\n  max_per_user: 0")).toThrow(/claims\.max_per_user/);
    expect(() => parseConfig("checks:\n  no_such_check: {}")).toThrow(/checks/);
    expect(() => parseConfig("checks:\n  linked_issue:\n    enabld: true")).toThrow(/linked_issue/);
  });
});
