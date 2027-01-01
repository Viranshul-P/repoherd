import { describe, expect, it } from "vitest";
import { titleLength } from "../../src/checks/title-length.js";
import { fakePr, fakeReader } from "../fakes.js";

function check(title: string, min_length = 10) {
  return titleLength.run(fakePr({ title }), { enabled: true, min_length }, fakeReader());
}

describe("title_length check", () => {
  it.each(["Fix", "  Fix login  ", "          ", ""])("rejects a short trimmed title %j", async (title) => {
    const result = await check(title);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("at least 10 characters");
    expect(result.message).toContain("describe the change");
  });

  it.each(["Fix logout", "Fix logout redirect"])("accepts %j at or above the minimum", async (title) => {
    expect((await check(title)).passed).toBe(true);
  });

  it("uses the configured minimum for validation and feedback", async () => {
    expect((await check("Fix", 3)).passed).toBe(true);
    const result = await check("Fix", 4);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("4 characters");
  });
});
