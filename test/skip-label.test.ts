import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { toEvent } from "../src/context.js";
import { CHECKS_MARKER, runChecks } from "../src/features/checks.js";
import { runClaims } from "../src/features/claims.js";
import { runConflicts } from "../src/features/conflicts.js";
import { runKindLabels } from "../src/features/kind-labels.js";
import { runNeedsInfo } from "../src/features/needs-info.js";
import { runPathLabels } from "../src/features/path-labels.js";
import { runPrSize } from "../src/features/pr-size.js";
import { runReviewers } from "../src/features/reviewers.js";
import { runStaleClaims } from "../src/features/stale-claims.js";
import { runThanks } from "../src/features/thanks.js";
import { fakeReader, prEvent } from "./fakes.js";

const label = "checks: skip";
const config = parseConfig('checks:\n  skip_label: "checks: skip"');

const labelEvent = (action: "labeled" | "unlabeled", name = label) =>
  toEvent({
    eventName: "pull_request_target",
    repo: { owner: "o", repo: "r" },
    payload: {
      action,
      label: { name },
      pull_request: {
        number: 42,
        title: "Fix the thing",
        user: { login: "alice", type: "User" },
        head: { sha: "abc1234def", ref: "fix" },
        base: { ref: "main" },
      },
    },
  });

const issueState = (labels: string[]) => ({
  state: "open" as const,
  isPullRequest: true,
  assignees: [],
  labels,
});

describe("maintainer skip label", () => {
  it("matches skip labels regardless of case", async () => {
    const reader = fakeReader({
      issue: async () => issueState(["CHECKS: SKIP"]),
    });

    const actions = await runChecks(labelEvent("labeled", "Checks: Skip"), config, reader);
    expect(actions[0]).toMatchObject({ state: "success" });

    const pushActions = await runChecks(prEvent(), config, reader);
    expect(pushActions[0]).toMatchObject({ state: "success" });
  });

  it("skips checks and updates an existing summary", async () => {
    const issue = vi.fn(async () => issueState([label]));
    const linkedIssues = vi.fn(async () => []);
    const reader = fakeReader({
      issue,
      linkedIssues,
      findBotComment: async () => 999,
    });

    const actions = await runChecks(labelEvent("labeled"), config, reader);

    expect(issue).toHaveBeenCalledWith(42);
    expect(linkedIssues).not.toHaveBeenCalled();
    expect(actions).toMatchObject([
      {
        type: "status",
        state: "success",
        context: "repoherd/checks",
        sha: "abc1234def",
      },
      {
        type: "upsertComment",
        issue: 42,
        commentId: 999,
      },
    ]);
    expect(actions[1]).toMatchObject({
      body: expect.stringContaining(CHECKS_MARKER),
    });
  });

  it("honours the label on a normal push without creating a comment", async () => {
    const reader = fakeReader({
      issue: async () => issueState([label]),
    });
    const actions = await runChecks(prEvent({}, { action: "synchronize" }), config, reader);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      type: "status",
      state: "success",
    });
  });

  it("runs normal checks when the label is missing", async () => {
    const reader = fakeReader({
      issue: async () => issueState([]),
    });
    expect(await runChecks(prEvent(), config, reader)).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: "status", state: "failure" })]),
    );
  });

  it("runs checks again after the label is removed", async () => {
    let labels = [label];
    const reader = fakeReader({
      issue: async () => issueState(labels),
      findBotComment: async () => 999,
    });

    expect((await runChecks(labelEvent("labeled"), config, reader))[0]).toMatchObject({ state: "success" });

    labels = [];

    const actions = await runChecks(labelEvent("unlabeled"), config, reader);
    expect(actions[0]).toMatchObject({ state: "failure" });
    expect(actions[1]).toMatchObject({
      commentId: 999,
      body: expect.stringContaining("Linked issue"),
    });
  });

  it("ignores unrelated label events without reading labels", async () => {
    const issue = vi.fn(async () => issueState([]));
    const reader = fakeReader({ issue });

    for (const action of ["labeled", "unlabeled"] as const) {
      expect(await runChecks(labelEvent(action, "docs"), config, reader)).toEqual([]);
    }
    expect(issue).not.toHaveBeenCalled();
  });

  it("makes no extra label request when the option is unset", async () => {
    const issue = vi.fn(async () => issueState([label]));
    const reader = fakeReader({ issue });
    const defaults = parseConfig(null);

    expect(await runChecks(labelEvent("labeled"), defaults, reader)).toEqual([]);
    expect((await runChecks(prEvent(), defaults, reader))[0]).toMatchObject({ state: "failure" });
    expect(issue).not.toHaveBeenCalled();
  });

  it.each(["labeled", "unlabeled"] as const)("keeps unrelated features quiet on %s events", async (action) => {
    const event = labelEvent(action);
    expect(event).toMatchObject({
      kind: "pull_request_label",
      action,
      label,
    });

    const enabled = parseConfig(`
mode: active
claims:
  enabled: true
  stale:
    enabled: true
pr_size:
  enabled: true
needs_info:
  enabled: true
thank_first_merge:
  enabled: true
kind_labels:
  enabled: true
conflicts:
  enabled: true
reviewers: [alice]
path_labels:
  docs: [docs/]
`);

    const reader = fakeReader();

    for (const feature of [
      runClaims,
      runConflicts,
      runKindLabels,
      runNeedsInfo,
      runPathLabels,
      runPrSize,
      runReviewers,
      runStaleClaims,
      runThanks,
    ]) {
      expect(await feature(event, enabled, reader)).toEqual([]);
    }
  });
});
