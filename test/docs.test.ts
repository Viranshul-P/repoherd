import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECKS } from "../src/checks/index.js";

const configuration = readFileSync(new URL("../docs/configuration.md", import.meta.url), "utf8");

describe("configuration documentation", () => {
  it.each(CHECKS.map((check) => check.id))("documents the %s check", (id) => {
    expect(configuration).toContain(`\`${id}\``);
  });
});
