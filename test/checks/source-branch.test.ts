import { describe, expect, it } from "vitest";
import { sourceBranch } from "../../src/checks/source-branch.js";
import { toEvent } from "../../src/context.js";
import { fakePr, fakeReader } from "../fakes.js";

describe("source_branch check", () => {
  const defaultConfig = sourceBranch.config.parse({});

  it("fails when a fork opens a PR from main", async () => {
    const res = await sourceBranch.run(fakePr({ headBranch: "main", fromFork: true }), defaultConfig, fakeReader());
    expect(res.passed).toBe(false);
    expect(res.message).toContain("git checkout -b my-change");
  });

  it("passes when a fork opens a PR from another branch", async () => {
    const res = await sourceBranch.run(fakePr({ headBranch: "feat-123", fromFork: true }), defaultConfig, fakeReader());
    expect(res.passed).toBe(true);
  });

  it("passes when main is in the same repository", async () => {
    const res = await sourceBranch.run(fakePr({ headBranch: "main", fromFork: false }), defaultConfig, fakeReader());
    expect(res.passed).toBe(true);
  });

  it("respects a custom blocked list with exact matching", async () => {
    const config = sourceBranch.config.parse({ enabled: true, blocked: ["release"] });
    const blockedRes = await sourceBranch.run(fakePr({ headBranch: "release", fromFork: true }), config, fakeReader());
    const allowedRes = await sourceBranch.run(fakePr({ headBranch: "main", fromFork: true }), config, fakeReader());
    expect(blockedRes.passed).toBe(false);
    expect(allowedRes.passed).toBe(true);
  });

  it("treats a deleted fork (head.repo === null) as a fork", async () => {
    const event = toEvent({
      eventName: "pull_request_target",
      repo: { owner: "o", repo: "r" },
      payload: {
        action: "opened",
        pull_request: {
          number: 10,
          title: "Deleted fork PR",
          body: "",
          user: { login: "alice", type: "User" },
          author_association: "NONE",
          head: { sha: "abc", ref: "main", repo: null },
          base: { repo: { full_name: "o/r" } },
        },
      },
    });
    expect(event.kind).toBe("pull_request");
    if (event.kind === "pull_request") {
      expect(event.pr.fromFork).toBe(true);
      const res = await sourceBranch.run(event.pr, defaultConfig, fakeReader());
      expect(res.passed).toBe(false);
    }
  });
});
