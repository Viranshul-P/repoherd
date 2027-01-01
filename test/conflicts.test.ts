import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { runConflicts } from "../src/features/conflicts.js";
import type { PullRequestState } from "../src/github.js";
import { fakeReader, prEvent } from "./fakes.js";

const schedule = { kind: "schedule", owner: "o", repo: "r" } as const;
const on = parseConfig("conflicts:\n  enabled: true");
const pr: PullRequestState = {
  number: 42,
  baseRefName: "release/v2",
  repositoryUrl: "https://github.com/o/r",
  isDraft: false,
  authorIsBot: false,
  mergeable: "CONFLICTING",
  labels: ["bug"],
};
const add = { type: "addLabel", issue: 42, label: "needs-rebase" };

describe("runConflicts", () => {
  it("does not scan unless explicitly enabled on schedule", async () => {
    const openPullRequests = vi.fn(async () => [pr]);
    const reader = fakeReader({ openPullRequests });
    expect(await runConflicts(schedule, parseConfig(null), reader)).toEqual([]);
    expect(await runConflicts(prEvent(), on, reader)).toEqual([]);
    expect(openPullRequests).not.toHaveBeenCalled();
  });

  it("labels a conflict and gives fork-safe commands for the PR's actual base", async () => {
    const findBotComment = vi.fn(async () => null);
    const actions = await runConflicts(
      schedule,
      on,
      fakeReader({ openPullRequests: async () => [pr], findBotComment }),
    );
    expect(actions).toEqual([add, { type: "comment", issue: 42, body: expect.any(String) }]);
    expect(findBotComment).toHaveBeenCalledWith(42, "<!-- repoherd:conflicts -->");
    const reply = actions[1];
    if (reply?.type !== "comment") throw new Error("Expected a rebase reminder");
    expect(reply.body).toContain("git fetch 'https://github.com/o/r' 'refs/heads/release/v2' && git rebase FETCH_HEAD");
    expect(reply.body).toContain("git rebase --continue");
    expect(reply.body).toContain("git push --force-with-lease origin HEAD");
    expect(reply.body).toContain("<!-- repoherd:conflicts -->");
  });

  it("quotes shell metacharacters even when the base contains a single quote", async () => {
    const unusual = { ...pr, baseRefName: "team's/$release" };
    const actions = await runConflicts(schedule, on, fakeReader({ openPullRequests: async () => [unusual] }));
    expect(actions[1]).toMatchObject({ body: expect.stringContaining("'refs/heads/team'\"'\"'s/$release'") });
  });

  it("keeps one reminder across repeated scans, resolution and recurrence", async () => {
    const labeled = { ...pr, labels: ["bug", "Needs-Rebase"] };
    const scan = (pull: PullRequestState) =>
      runConflicts(schedule, on, fakeReader({ openPullRequests: async () => [pull], findBotComment: async () => 123 }));
    expect(await scan(labeled)).toEqual([]);
    expect(await scan({ ...labeled, mergeable: "MERGEABLE" })).toEqual([{ ...add, type: "removeLabel" }]);
    expect(await scan(pr)).toEqual([add]);
  });

  it("recovers when a previous run applied the label but failed to comment", async () => {
    const reader = fakeReader({ openPullRequests: async () => [{ ...pr, labels: ["needs-rebase"] }] });
    expect(await runConflicts(schedule, on, reader)).toEqual([
      { type: "comment", issue: 42, body: expect.any(String) },
    ]);
  });

  it("leaves drafts, bots, clean PRs and pending mergeability alone", async () => {
    const findBotComment = vi.fn();
    const reader = fakeReader({
      openPullRequests: async () => [
        { ...pr, isDraft: true },
        { ...pr, number: 43, authorIsBot: true },
        { ...pr, number: 44, mergeable: "MERGEABLE" },
        { ...pr, number: 45, mergeable: "UNKNOWN", labels: ["needs-rebase"] },
        { ...pr, number: 46, mergeable: null, labels: ["needs-rebase"] },
      ],
      findBotComment,
    });
    expect(await runConflicts(schedule, on, reader)).toEqual([]);
    expect(findBotComment).not.toHaveBeenCalled();
  });

  it("does not mistake a failed marker lookup for a missing comment", async () => {
    const reader = fakeReader({
      openPullRequests: async () => [pr],
      findBotComment: async () => {
        throw new Error("rate limited");
      },
    });
    await expect(runConflicts(schedule, on, reader)).rejects.toThrow("rate limited");
  });
});
