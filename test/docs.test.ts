import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECKS } from "../src/checks/index.js";

const configuration = readFileSync(new URL("../docs/configuration.md", import.meta.url), "utf8");

describe("configuration documentation", () => {
  it.each(CHECKS.map((check) => check.id))("documents the %s check", (id) => {
    expect(configuration).toContain(`\`${id}\``);
  });
});

const forContributors = readFileSync(new URL("../docs/for-contributors.md", import.meta.url), "utf8");

describe("contributor documentation", () => {
  it.each(CHECKS.map((check) => [check.title, check.id]))("explains the %s check", (title, id) => {
    expect(forContributors).toContain(`### ${title} (\`${id}\`)`);
  });
});
