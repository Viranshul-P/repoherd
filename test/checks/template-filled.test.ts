import { describe, expect, it } from "vitest";
import { templateFilled } from "../../src/checks/template-filled.js";
import { parseConfig } from "../../src/config.js";
import { runChecks } from "../../src/features/checks.js";
import { fakePr, fakeReader, prEvent } from "../fakes.js";

const on = { enabled: true, required_sections: ["What changed", "How I tested it"] };
const run = (body: string, config = on) => templateFilled.run(fakePr({ body }), config, fakeReader());

describe("template_filled check", () => {
  it("passes when both sections contain content", async () => {
    expect((await run("## What changed\nFixed a bug.\n## How I tested it\nRan the tests.")).passed).toBe(true);
  });

  it("names every missing section and gives instructions", async () => {
    const result = await run("A description with no headings");
    expect(result.passed).toBe(false);
    expect(result.message).toContain("What changed");
    expect(result.message).toContain("How I tested it");
    expect(result.message).toContain("Add content");
  });

  it("fails an empty or comment-only section", async () => {
    const result = await run("## What changed\n<!-- describe it\n here -->\n  \n## How I tested it\nRan tests");
    expect(result.passed).toBe(false);
    expect(result.message).toContain("What changed");
    expect(result.message).not.toContain("How I tested it");
  });

  it("stops a section at the next heading, regardless of level", async () => {
    const result = await run("# What changed\n### Other\nNot the requested content\n###### How I tested it\nTests");
    expect(result.passed).toBe(false);
    expect(result.message).toContain("What changed");
    expect(result.message).not.toContain("How I tested it");
  });

  it("matches different heading levels, case and surrounding whitespace", async () => {
    expect((await run(" ### WHAT CHANGED ### \nFixed.\n# how I TESTED it  \nPassed.")).passed).toBe(true);
  });

  it("passes when there are no required sections", async () => {
    expect((await run("", { enabled: true, required_sections: [] })).passed).toBe(true);
  });

  it("does not count a heading hidden in a comment or a code example", async () => {
    const result = await run("<!-- ## What changed\nFixed. -->\n```md\n## How I tested it\nTests\n```");
    expect(result.passed).toBe(false);
    expect(result.message).toContain("What changed");
    expect(result.message).toContain("How I tested it");
  });

  it("allows code as section content without treating a code line as the next heading", async () => {
    expect((await run("## What changed\n````md\n## Other\n```\n````\n## How I tested it\nRan tests")).passed).toBe(
      true,
    );
  });

  it("allows triple-backtick inline code without swallowing later headings", async () => {
    expect((await run("## What changed\n```npm run all```\n## How I tested it\nPassed.")).passed).toBe(true);
  });

  it("keeps a literal comment opener inside inline code", async () => {
    expect((await run("## What changed\nStrip `<!--` from the text.\n## How I tested it\nPassed.")).passed).toBe(true);
  });

  it("keeps an unclosed comment opener inside fenced code", async () => {
    expect((await run("## What changed\n```html\n<!--\n```\n## How I tested it\nPassed.")).passed).toBe(true);
  });

  it("is opt-in and reports a failing commit status when configured", async () => {
    const event = prEvent({ body: "## What changed\n<!-- fill it in -->" });
    const disabled = parseConfig("checks:\n  linked_issue:\n    enabled: false\n  config_valid:\n    enabled: false");
    expect(await runChecks(event, disabled, fakeReader())).toEqual([]);
    const enabled = parseConfig(
      "checks:\n  linked_issue:\n    enabled: false\n  template_filled:\n    enabled: true\n    required_sections: [What changed]",
    );
    const actions = await runChecks(event, enabled, fakeReader());
    expect(actions[0]).toMatchObject({ type: "status", state: "failure" });
    expect(actions[1]).toMatchObject({ type: "upsertComment" });
  });

  it("does not treat an invalid heading without a space as a section", async () => {
    expect((await run("##What changed\nFixed.\n## How I tested it\nTests")).passed).toBe(false);
  });
});
