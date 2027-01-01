import { describe, expect, it } from "vitest";
import { ConfigSchema, parseConfig } from "../src/config.js";
import { PRESET_NAMES, PRESETS } from "../src/presets/index.js";

describe("program presets", () => {
  it("validates every registered preset and never sets mode or program", () => {
    for (const name of PRESET_NAMES) {
      const preset = PRESETS[name] as Record<string, unknown>;
      expect(preset).not.toHaveProperty("mode");
      expect(preset).not.toHaveProperty("program");
      expect(ConfigSchema.safeParse(preset).success).toBe(true);
    }
  });

  it("applies the swoc preset while keeping mode shadow by default", () => {
    const config = parseConfig("program: swoc\n");
    expect(config.program).toBe("swoc");
    expect(config.mode).toBe("shadow");
    expect(config.claims.required_labels).toEqual(["SWoC27"]);
    const checks = config.checks as unknown as Record<string, { enabled: boolean }>;
    expect(checks.author_assigned?.enabled).toBe(true);
    expect(checks.duplicate_pr?.enabled).toBe(true);
    // Project-specific options stay at their defaults.
    expect(config.claims.stale.enabled).toBe(false);
    expect(checks.template_filled?.enabled).toBe(false);
  });

  it("merges nested objects so sibling preset options stay enabled", () => {
    const config = parseConfig(`
program: swoc
mode: active
claims:
  max_per_user: 4
checks:
  author_assigned:
    enabled: false
`);
    expect(config.mode).toBe("active");
    expect(config.claims.max_per_user).toBe(4);
    expect(config.claims.required_labels).toEqual(["SWoC27"]);
    const checks = config.checks as unknown as Record<string, { enabled: boolean }>;
    expect(checks.author_assigned?.enabled).toBe(false);
    expect(checks.duplicate_pr?.enabled).toBe(true);
  });

  it("replaces arrays wholesale instead of combining them", () => {
    const cleared = parseConfig(`
program: swoc
claims:
  required_labels: []
`);
    expect(cleared.claims.required_labels).toEqual([]);

    const custom = parseConfig(`
program: swoc
claims:
  required_labels: [custom-label]
`);
    expect(custom.claims.required_labels).toEqual(["custom-label"]);
  });

  it("rejects unknown program presets clearly", () => {
    expect(() => parseConfig("program: unknown\n")).toThrow(/unknown preset "unknown"/);
    expect(() => parseConfig("program: unknown\n")).toThrow(/swoc/);
  });

  it("still rejects unknown config keys when a preset is set", () => {
    expect(() => parseConfig("program: swoc\ntypo: true\n")).toThrow(/Invalid repoherd config/);
  });

  it("leaves config without program unchanged", () => {
    const config = parseConfig(null);
    expect(config.program).toBeUndefined();
    expect(config.claims.required_labels).toEqual([]);
    const checks = config.checks as unknown as Record<string, { enabled: boolean }>;
    expect(checks.author_assigned?.enabled).toBe(false);
    expect(checks.duplicate_pr?.enabled).toBe(false);
  });
});
