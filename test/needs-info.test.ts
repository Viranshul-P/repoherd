import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";
import { toEvent } from "../src/context.js";
import { runNeedsInfo } from "../src/features/needs-info.js";
import { fakeReader } from "./fakes.js";

const on = parseConfig("needs_info:\n  enabled: true");
const flagged = fakeReader({
  issue: async () => ({ state: "open", isPullRequest: false, assignees: [], labels: ["needs-info"] }),
});

function issue(body: string | null, extra: { action?: string; association?: string; type?: string } = {}) {
  return toEvent({
    eventName: "issues",
    repo: { owner: "o", repo: "r" },
    payload: {
      action: extra.action ?? "opened",
      issue: {
        number: 5,
        body,
        author_association: extra.association ?? "NONE",
        user: { login: "alice", type: extra.type ?? "User" },
      },
    },
  });
}

const long = "The app crashes when I press save on an empty form.";

describe("runNeedsInfo", () => {
  it("labels an empty issue and comments once", async () => {
    expect(await runNeedsInfo(issue(null), on, fakeReader())).toEqual([
      { type: "addLabel", issue: 5, label: "needs-info" },
      { type: "comment", issue: 5, body: expect.stringContaining("reproduce") },
    ]);
  });

  it("does not count template comments, closed or not", async () => {
    const template = "<!-- Please describe the problem in as much detail as you can -->\n\nbroken";
    expect(await runNeedsInfo(issue(template), on, fakeReader())).toHaveLength(2);
    expect(await runNeedsInfo(issue(`<!-- ${long}`), on, fakeReader())).toHaveLength(2);
  });

  it("leaves a long enough issue alone", async () => {
    expect(await runNeedsInfo(issue(long), on, fakeReader())).toEqual([]);
  });

  it("removes the label once the author adds details", async () => {
    expect(await runNeedsInfo(issue(long, { action: "edited" }), on, flagged)).toEqual([
      { type: "removeLabel", issue: 5, label: "needs-info" },
    ]);
  });

  it("does not start flagging an issue on edit", async () => {
    expect(await runNeedsInfo(issue("", { action: "edited" }), on, fakeReader())).toEqual([]);
  });

  it("does not comment a second time", async () => {
    const reader = fakeReader({ findBotComment: async () => 1 });
    expect(await runNeedsInfo(issue(""), on, reader)).toEqual([{ type: "addLabel", issue: 5, label: "needs-info" }]);
  });

  it("ignores maintainers and bots", async () => {
    expect(await runNeedsInfo(issue("", { association: "OWNER" }), on, fakeReader())).toEqual([]);
    expect(await runNeedsInfo(issue("", { type: "Bot" }), on, fakeReader())).toEqual([]);
  });

  it("is off by default", async () => {
    expect(await runNeedsInfo(issue(""), parseConfig(null), fakeReader())).toEqual([]);
  });
});
