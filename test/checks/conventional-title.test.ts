import { describe, expect, it } from "vitest";
import { conventionalTitle } from "../../src/checks/conventional-title.js";
import { fakePr, fakeReader } from "../fakes.js";

function check(title: string, types?: string[]) {
  const config = conventionalTitle.config.parse({ enabled: true, types });
  return conventionalTitle.run(fakePr({ title }), config, fakeReader());
}

describe("conventional_title check", () => {
  it.each(["feat", "fix(parser)", "refactor!", "feat(api)!"])("accepts %s with a subject", async (prefix) => {
    expect((await check(prefix + ": handle empty input")).passed).toBe(true);
  });

  it.each([
    "unknown: change",
    "fix change",
    "fix:change",
    "fix:",
    "fix:   ",
    "fix(): change",
    "fix( ): change",
    "fix!(api): change",
    "",
  ])("rejects %j", async (title) => {
    expect((await check(title)).passed).toBe(false);
  });

  it("uses the configured types instead of the defaults", async () => {
    expect((await check("ship(ui)!: add tabs", ["ship"])).passed).toBe(true);
    const result = await check("feat: add tabs", ["ship"]);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("ship: add tabs");
  });

  it("suggests a valid title using the original text", async () => {
    expect((await check("Add tabs")).message).toContain("feat: Add tabs");
    expect((await check("Add tabs: settings")).message).toContain("feat: Add tabs: settings");
  });

  it.each(["fix", "fix(api)!"])("keeps the valid prefix %s when the space is missing", async (prefix) => {
    const result = await check(prefix + ":change");
    expect(result.passed).toBe(false);
    expect(result.message).toContain(prefix + ": change");
  });

  it("suggests a non-empty subject when the title has none", async () => {
    expect((await check("fix: ")).message).toContain("fix: describe the change");
  });

  it("keeps the example inside one Markdown table cell", async () => {
    expect((await check("Support a | b")).message).toContain("`feat: Support a b`");
  });

  it("keeps pull request mentions inside inline code", async () => {
    expect((await check("Support @someone")).message).toContain("`feat: Support @someone`");
  });

  it("sanitizes backticks in a title so mentions stay inside inline code", async () => {
    expect((await check("Support `@someone`")).message).toContain("`feat: Support @someone `");
  });
});
