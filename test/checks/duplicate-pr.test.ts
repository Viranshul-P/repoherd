import { describe, expect, it } from "vitest";
import { duplicatePr } from "../../src/checks/duplicate-pr.js";
import type { PullRequestRef } from "../../src/github.js";
import { fakePr, fakeReader } from "../fakes.js";

const on = { enabled: true };
const me: PullRequestRef = { number: 42, author: "alice" };
const bob: PullRequestRef = { number: 12, author: "bob" };

/** `closing` maps each issue this PR closes to the open PRs that close it. */
const run = (closing: Record<number, PullRequestRef[]>) =>
  duplicatePr.run(
    fakePr({ number: 42 }),
    on,
    fakeReader({
      linkedIssues: async () => Object.keys(closing).map(Number),
      openPullRequestsClosing: async (issue) => closing[issue] ?? [],
    }),
  );

describe("duplicate_pr check", () => {
  it("passes when no other pull request closes the issue", async () => {
    expect((await run({ 7: [] })).passed).toBe(true);
  });

  it("does not count the pull request itself", async () => {
    expect((await run({ 7: [me] })).passed).toBe(true);
  });

  it("passes when no issue is linked, which linked_issue reports", async () => {
    expect((await run({})).passed).toBe(true);
  });

  it("fails and names the other open pull request", async () => {
    const result = await run({ 7: [me, bob] });
    expect(result.passed).toBe(false);
    expect(result.message).toContain("#12 by @bob");
    expect(result.message).not.toContain("#42");
  });

  it("fails when only one of two linked issues has a duplicate", async () => {
    const result = await run({ 7: [me], 9: [me, bob] });
    expect(result.passed).toBe(false);
    expect(result.message).toContain("#12 by @bob");
  });

  it("names a pull request once when it closes both issues", async () => {
    const result = await run({ 7: [me, bob], 9: [me, bob] });
    expect(result.message.match(/#12/g)).toHaveLength(1);
  });
});
