import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECKS } from "../src/checks/index.js";
import { parseConfig } from "../src/config.js";

const configuration = readFileSync(new URL("../docs/configuration.md", import.meta.url), "utf8");
const examples = readFileSync(new URL("../docs/examples.md", import.meta.url), "utf8");
const yamlBlocks = [...examples.matchAll(/```yaml\r?\n([\s\S]*?)```/g)].map(([, block = ""]) => block);

describe("configuration documentation", () => {
  it.each(CHECKS.map((check) => check.id))("documents the %s check", (id) => {
    expect(configuration).toContain(`\`${id}\``);
  });
});

describe("example configurations", () => {
  it("contains valid YAML configurations parseable by parseConfig", () => {
    expect(yamlBlocks.length).toBeGreaterThanOrEqual(5);
    for (const block of yamlBlocks) {
      expect(block.trim().length).toBeGreaterThan(0);
      expect(() => parseConfig(block)).not.toThrow();
    }
  });
});

const forContributors = readFileSync(new URL("../docs/for-contributors.md", import.meta.url), "utf8");

describe("contributor documentation", () => {
  it.each(CHECKS.map((check) => [check.title, check.id]))("explains the %s check", (title, id) => {
    expect(forContributors).toContain(`### ${title} (\`${id}\`)`);
  });
});
