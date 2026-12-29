import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CHECKS } from "../src/checks/index.js";
import { ConfigSchema } from "../src/config.js";

const schema = JSON.parse(readFileSync(new URL("../schema.json", import.meta.url), "utf8"));

describe("schema.json", () => {
  it("matches the config (if this fails, run `npm run schema`)", () => {
    expect(schema).toEqual(z.toJSONSchema(ConfigSchema, { io: "input" }));
  });

  it("lists the options of every check", () => {
    for (const check of CHECKS) {
      const options = Object.keys(z.toJSONSchema(check.config, { io: "input" }).properties ?? {});
      expect(options).toContain("enabled");
      expect(Object.keys(schema.properties.checks.properties[check.id].properties)).toEqual(options);
    }
  });

  it("doesn't require any option, and flags unknown ones", () => {
    expect(schema.required).toBeUndefined();
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.claims.additionalProperties).toBe(false);
  });
});
