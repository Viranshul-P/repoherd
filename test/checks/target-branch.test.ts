import { describe, expect, it } from "vitest";
import { targetBranch } from "../../src/checks/target-branch.js";
import { fakePr, fakeReader } from "../fakes.js";

describe("target_branch check", () => {
  it("passes when the PR targets an allowed branch", async () => {
    const result = await targetBranch.run(
      fakePr({ baseBranch: "dev" }),
      { enabled: true, allowed: ["dev"] },
      fakeReader(),
    );
    expect(result).toEqual({ passed: true, message: "Targets `dev`." });
  });

  it("passes when the PR matches one of several allowed branches", async () => {
    const result = await targetBranch.run(
      fakePr({ baseBranch: "release" }),
      { enabled: true, allowed: ["main", "dev", "release"] },
      fakeReader(),
    );
    expect(result).toEqual({ passed: true, message: "Targets `release`." });
  });

  it("fails with allowed branches and instructions when the target is wrong", async () => {
    const result = await targetBranch.run(
      fakePr({ baseBranch: "main" }),
      { enabled: true, allowed: ["dev", "staging"] },
      fakeReader(),
    );
    expect(result.passed).toBe(false);
    expect(result.message).toContain("`dev`");
    expect(result.message).toContain("`staging`");
    expect(result.message).toContain("Edit next to the title");
    expect(result.message).toContain("base branch");
  });

  it("requires an exact branch name match", async () => {
    const caseMismatch = await targetBranch.run(
      fakePr({ baseBranch: "Main" }),
      { enabled: true, allowed: ["main"] },
      fakeReader(),
    );
    expect(caseMismatch.passed).toBe(false);

    const prefixMismatch = await targetBranch.run(
      fakePr({ baseBranch: "main-2" }),
      { enabled: true, allowed: ["main"] },
      fakeReader(),
    );
    expect(prefixMismatch.passed).toBe(false);
  });
});
