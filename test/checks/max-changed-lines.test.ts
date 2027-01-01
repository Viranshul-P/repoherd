import { describe, expect, it } from "vitest";
import { maxChangedLines } from "../../src/checks/max-changed-lines.js";
import { fakePr, fakeReader } from "../fakes.js";

const defaults = { enabled: true, max: 500 };

describe("max_changed_lines check", () => {
  it("passes when changed lines are under the limit", async () => {
    const result = await maxChangedLines.run(fakePr({ changedLines: 120 }), defaults, fakeReader());
    expect(result).toEqual({ passed: true, message: "120 changed lines (limit: 500)." });
  });

  it("passes when changed lines are exactly at the limit", async () => {
    const result = await maxChangedLines.run(fakePr({ changedLines: 500 }), defaults, fakeReader());
    expect(result).toEqual({ passed: true, message: "500 changed lines (limit: 500)." });
  });

  it("fails with both numbers and advice when over the limit", async () => {
    const result = await maxChangedLines.run(fakePr({ changedLines: 501 }), defaults, fakeReader());
    expect(result.passed).toBe(false);
    expect(result.message).toContain("501");
    expect(result.message).toContain("500");
    expect(result.message).toContain("smaller pull requests");
  });

  it("respects a custom max limit", async () => {
    const custom = { enabled: true, max: 100 };
    expect((await maxChangedLines.run(fakePr({ changedLines: 100 }), custom, fakeReader())).passed).toBe(true);
    expect((await maxChangedLines.run(fakePr({ changedLines: 101 }), custom, fakeReader())).passed).toBe(false);
  });

  it("handles zero changed lines", async () => {
    const result = await maxChangedLines.run(fakePr({ changedLines: 0 }), defaults, fakeReader());
    expect(result.passed).toBe(true);
  });
});
