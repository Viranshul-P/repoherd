import { describe, expect, it } from "vitest";
import { descriptionLength } from "../../src/checks/description-length.js";
import { fakePr, fakeReader } from "../fakes.js";

const config = { enabled: true, min_length: 30 };

describe("description_length", () => {
  it("fails on empty body", async () => {
    const result = await descriptionLength.run(fakePr({ body: "" }), config, fakeReader());
    expect(result.passed).toBe(false);
  });

  it("fails on body with only single-line HTML comments", async () => {
    const result = await descriptionLength.run(
      fakePr({ body: "<!-- Describe your changes here -->   " }),
      config,
      fakeReader(),
    );
    expect(result.passed).toBe(false);
  });

  it("fails on body with multi-line HTML comments", async () => {
    const result = await descriptionLength.run(
      fakePr({
        body: `<!--
        Line 1 of template
        Line 2 of template
        -->`,
      }),
      config,
      fakeReader(),
    );
    expect(result.passed).toBe(false);
  });

  it("passes when real text meets exactly the minimum length", async () => {
    const body = "a".repeat(30);
    const result = await descriptionLength.run(fakePr({ body }), config, fakeReader());
    expect(result.passed).toBe(true);
  });

  it("passes when there is enough real text along with HTML comments", async () => {
    const body = "<!-- template -->\nThis PR adds the description length check to ensure clear PR summaries.";
    const result = await descriptionLength.run(fakePr({ body }), config, fakeReader());
    expect(result.passed).toBe(true);
  });
});
