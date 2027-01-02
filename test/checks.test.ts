import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";
import { CHECKS_MARKER, runChecks } from "../src/features/checks.js";
import { fakeReader, prEvent } from "./fakes.js";

const config = parseConfig("mode: active");
const linked = fakeReader({ linkedIssues: async () => [7] });
const unlinked = fakeReader({ linkedIssues: async () => [] });

const byType = (actions: any[], type: string) => actions.find((a) => a.type === type);

describe("runChecks", () => {
  it("sets a failing status and posts a summary when a check fails", async () => {
    const actions = await runChecks(prEvent(), config, unlinked);
    expect(byType(actions, "status")).toMatchObject({
      state: "failure",
      sha: "abc1234def",
      context: "repoherd/checks",
      description: "Failing: Linked issue",
    });
    const comment = byType(actions, "upsertComment");
    expect(comment).toMatchObject({ issue: 42, commentId: null });
    expect(comment.body).toContain("❌ | Linked issue");
    expect(comment.body).toContain(CHECKS_MARKER);
  });

  it("passes quietly: status only, no new comment", async () => {
    const actions = await runChecks(prEvent(), config, linked);
    expect(actions.map((a) => a.type)).toEqual(["status"]);
    expect(byType(actions, "status").state).toBe("success");
  });

  it("updates its earlier comment once everything passes", async () => {
    const reader = fakeReader({ linkedIssues: async () => [7], findBotComment: async () => 999 });
    const comment = byType(await runChecks(prEvent(), config, reader), "upsertComment");
    expect(comment.commentId).toBe(999);
    expect(comment.body).toContain("everything looks good");
  });

  // Any read would throw, so these also prove that a skipped pull request runs no check and gets no comment.
  const unread = fakeReader({
    linkedIssues: () => Promise.reject(new Error("a skipped pull request must not be checked")),
    findBotComment: () => Promise.reject(new Error("a skipped pull request must not get a comment")),
  });
  const skippedStatus = (description: string) => [
    { type: "status", sha: "abc1234def", state: "success", description, context: "repoherd/checks" },
  ];

  it("gives a bot's pull request a passing status without checking it", async () => {
    const expected = skippedStatus("Not checked: opened by a bot");
    expect(await runChecks(prEvent({}, { authorIsBot: true }), config, unread)).toEqual(expected);

    const strict = parseConfig("checks:\n  skip_maintainers: false");
    expect(await runChecks(prEvent({}, { authorIsBot: true }), strict, unread)).toEqual(expected);
  });

  it("gives a skipped maintainer's pull request a passing status without checking it", async () => {
    expect(await runChecks(prEvent({ authorIsMaintainer: true }), config, unread)).toEqual(
      skippedStatus("Not checked: opened by a maintainer"),
    );
  });

  it("checks maintainers when skip_maintainers is false", async () => {
    const strict = parseConfig("checks:\n  skip_maintainers: false");
    const actions = await runChecks(prEvent({ authorIsMaintainer: true }), strict, unlinked);
    expect(byType(actions, "status")).toMatchObject({ state: "failure", description: "Failing: Linked issue" });
  });

  it("gives drafts no status, whoever opened them", async () => {
    expect(await runChecks(prEvent({}, { isDraft: true }), config, unread)).toEqual([]);
    expect(await runChecks(prEvent({}, { isDraft: true, authorIsBot: true }), config, unread)).toEqual([]);
    expect(await runChecks(prEvent({ authorIsMaintainer: true }, { isDraft: true }), config, unread)).toEqual([]);
  });

  it("does nothing when checks, or every single check, are disabled", async () => {
    const allOff = parseConfig("checks:\n  enabled: false");
    const noneOn = parseConfig("checks:\n  linked_issue:\n    enabled: false\n  config_valid:\n    enabled: false");
    const events = [prEvent(), prEvent({}, { authorIsBot: true }), prEvent({ authorIsMaintainer: true })];
    for (const event of events) {
      expect(await runChecks(event, allOff, unlinked)).toEqual([]);
      expect(await runChecks(event, noneOn, unlinked)).toEqual([]);
    }
  });
});
