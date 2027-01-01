import { describe, expect, it, vi } from "vitest";
import { authorAssigned } from "../../src/checks/author-assigned.js";
import type { IssueState } from "../../src/github.js";
import { fakePr, fakeReader } from "../fakes.js";

const on = { enabled: true };
const issue = (assignees: string[]): IssueState => ({ state: "open", isPullRequest: false, assignees, labels: [] });

describe("author_assigned check", () => {
  it("passes when the author is assigned to every linked issue", async () => {
    const readIssue = vi.fn(async () => issue(["alice", "bob"]));
    const result = await authorAssigned.run(
      fakePr(),
      on,
      fakeReader({ linkedIssues: async () => [7, 9], issue: readIssue }),
    );
    expect(result).toEqual({ passed: true, message: "The author is assigned to #7, #9." });
    expect(readIssue.mock.calls).toEqual([[7], [9]]);
  });

  it("fails and explains what to do when the author is not assigned", async () => {
    const result = await authorAssigned.run(
      fakePr(),
      on,
      fakeReader({ linkedIssues: async () => [7], issue: async () => issue(["bob"]) }),
    );
    expect(result.passed).toBe(false);
    expect(result.message).toContain("#7");
    expect(result.message).toContain("`/take`");
    expect(result.message).toContain("ask the current assignee");
  });

  it("reports only the linked issues missing the author", async () => {
    const result = await authorAssigned.run(
      fakePr(),
      on,
      fakeReader({ linkedIssues: async () => [7, 9], issue: async (number) => issue(number === 7 ? ["alice"] : []) }),
    );
    expect(result.passed).toBe(false);
    expect(result.message).toContain("#9");
    expect(result.message).not.toContain("#7");
  });

  it("compares GitHub logins case-insensitively", async () => {
    const result = await authorAssigned.run(
      fakePr({ author: "ALIce" }),
      on,
      fakeReader({ linkedIssues: async () => [7], issue: async () => issue(["aLiCe"]) }),
    );
    expect(result.passed).toBe(true);
  });

  it("passes neutrally without linked issues and does not fetch an issue", async () => {
    const readIssue = vi.fn(async () => issue([]));
    const result = await authorAssigned.run(fakePr(), on, fakeReader({ issue: readIssue }));
    expect(result).toEqual({ passed: true, message: "No linked issues to check." });
    expect(readIssue).not.toHaveBeenCalled();
  });
});
