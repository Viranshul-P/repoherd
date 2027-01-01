import { describe, expect, it } from "vitest";
import { maxOpenPrs } from "../../src/checks/max-open-prs.js";
import { fakePr, fakeReader } from "../fakes.js";

function check(numbers: number[], max = 3) {
  const reader = fakeReader({
    openPullRequestsBy: async (login) => {
      expect(login).toBe("alice");
      return numbers;
    },
  });
  return maxOpenPrs.run(fakePr(), { enabled: true, max }, reader);
}

describe("max_open_prs check", () => {
  it("passes below and at the limit, counting the current PR once", async () => {
    expect((await check([42, 3])).passed).toBe(true);
    expect((await check([42, 3, 4])).passed).toBe(true);
  });
  it("lists all open PRs above the limit and suggests a next step", async () => {
    const result = await check([42, 3, 4, 5]);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("#42, #3, #4, #5");
    expect(result.message).toContain("finish one first");
  });
  it("honours a custom limit even before the new PR appears in the list", async () => {
    const result = await check([7], 1);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("#7, #42");
  });
});
