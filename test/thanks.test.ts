import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";
import { toEvent } from "../src/context.js";
import { runThanks } from "../src/features/thanks.js";
import { fakeReader } from "./fakes.js";

const on = parseConfig("thank_first_merge:\n  enabled: true");

function closed(extra: { merged?: boolean; type?: string } = {}) {
  return toEvent({
    eventName: "pull_request_target",
    repo: { owner: "o", repo: "r" },
    payload: {
      action: "closed",
      pull_request: { number: 42, merged: extra.merged ?? true, user: { login: "alice", type: extra.type ?? "User" } },
    },
  });
}

describe("runThanks", () => {
  it("thanks the author of a first merged pull request", async () => {
    const actions = await runThanks(closed(), on, fakeReader({ mergedPullRequestsBy: async () => [42] }));
    expect(actions).toEqual([{ type: "comment", issue: 42, body: expect.stringContaining("@alice") }]);
  });

  it("also works before search has caught up with the merge", async () => {
    expect(await runThanks(closed(), on, fakeReader())).toHaveLength(1);
  });

  it("says nothing on a second merge", async () => {
    const reader = fakeReader({ mergedPullRequestsBy: async () => [42, 7] });
    expect(await runThanks(closed(), on, reader)).toEqual([]);
  });

  it("says nothing when closed without merging, or for bots", async () => {
    expect(await runThanks(closed({ merged: false }), on, fakeReader())).toEqual([]);
    expect(await runThanks(closed({ type: "Bot" }), on, fakeReader())).toEqual([]);
  });

  it("does not thank twice when the workflow is run again", async () => {
    expect(await runThanks(closed(), on, fakeReader({ findBotComment: async () => 1 }))).toEqual([]);
  });

  it("is off by default", async () => {
    expect(await runThanks(closed(), parseConfig(null), fakeReader())).toEqual([]);
  });
});
