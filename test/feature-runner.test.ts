import { describe, expect, it } from "vitest";
import type { PlannedAction, Writer } from "../src/actions.js";
import { reportFeatureRun, runFeatures, type FeatureDefinition } from "../src/feature-runner.js";

const comment: PlannedAction = { type: "comment", issue: 1, body: "done" };

function recorder(failComment = false, failOnce = false) {
  const calls: string[] = [];
  let failedOnce = false;
  const writer: Writer = {
    comment: async (issue) => {
      calls.push(`comment ${issue}`);
      if (failComment && (!failOnce || !failedOnce)) {
        failedOnce = true;
        throw new Error("comment failed");
      }
    },
    updateComment: async () => {},
    assign: async () => [],
    unassign: async () => {},
    addLabel: async () => {},
    removeLabel: async () => {},
    setStatus: async () => {},
    requestReviewers: async () => {},
  };
  return { calls, writer };
}

const feature = (name: string, actions: PlannedAction[]): FeatureDefinition => ({
  name,
  plan: async () => actions,
});

describe("runFeatures", () => {
  it("runs every feature and reports its completed actions", async () => {
    const r = recorder();
    const result = await runFeatures([feature("claims", [comment]), feature("thanks", [comment])], "active", r.writer);

    expect(r.calls).toEqual(["comment 1", "comment 1"]);
    expect(result).toEqual({ lines: ["comment on #1: done", "comment on #1: done"], errors: [] });
  });

  it("continues after a feature planning failure", async () => {
    const r = recorder();
    const result = await runFeatures(
      [{ name: "claims", plan: async () => Promise.reject(new Error("reader failed")) }, feature("checks", [comment])],
      "active",
      r.writer,
    );

    expect(r.calls).toEqual(["comment 1"]);
    expect(result.lines).toEqual(["comment on #1: done"]);
    expect(result.errors).toEqual(["claims: planning failed: reader failed"]);
  });

  it("stops a failed feature's remaining actions and continues with later features", async () => {
    const r = recorder(true, true);
    const result = await runFeatures(
      [feature("claims", [comment, { type: "comment", issue: 2, body: "skip" }]), feature("thanks", [comment])],
      "active",
      r.writer,
    );

    expect(r.calls).toEqual(["comment 1", "comment 1"]);
    expect(result.lines).toEqual(["comment on #1: done"]);
    expect(result.errors).toEqual(["claims: comment on #1: done failed: comment failed"]);
  });

  it("retains multiple feature and action errors", async () => {
    const r = recorder(true);
    const result = await runFeatures(
      [
        { name: "claims", plan: async () => Promise.reject(new Error("read failed")) },
        feature("checks", [comment]),
        feature("reviewers", [comment]),
      ],
      "active",
      r.writer,
    );

    expect(result.errors).toEqual([
      "claims: planning failed: read failed",
      "checks: comment on #1: done failed: comment failed",
      "reviewers: comment on #1: done failed: comment failed",
    ]);
  });

  it("plans every feature in shadow mode and never writes", async () => {
    const r = recorder();
    const result = await runFeatures(
      [
        feature("claims", [comment]),
        { name: "checks", plan: async () => Promise.reject(new Error("read failed")) },
        feature("thanks", [comment]),
      ],
      "shadow",
      r.writer,
    );

    expect(r.calls).toEqual([]);
    expect(result).toEqual({
      lines: ["would comment on #1: done", "would comment on #1: done"],
      errors: ["checks: planning failed: read failed"],
    });
  });

  describe("reportFeatureRun", () => {
    it("does not write an empty report when no feature has work", async () => {
      const calls: string[] = [];

      await reportFeatureRun(
        { lines: [], errors: [] },
        async (lines) => {
          calls.push(lines.join("|"));
        },
        (message) => calls.push(`failed:${message}`),
      );

      expect(calls).toEqual([]);
    });

    it("writes all results before marking the workflow failed for every error", async () => {
      const calls: string[] = [];

      await reportFeatureRun(
        {
          lines: ["would comment on #1: done"],
          errors: ["claims: planning failed: read failed", "reviewers: request review failed"],
        },
        async (lines) => {
          calls.push(`report:${lines.join("|")}`);
        },
        (message) => calls.push(`failed:${message}`),
      );

      expect(calls).toEqual([
        "report:would comment on #1: done|ERROR: claims: planning failed: read failed|ERROR: reviewers: request review failed",
        "failed:claims: planning failed: read failed\nreviewers: request review failed",
      ]);
    });
  });

  it("does not invoke planning callbacks in off mode", async () => {
    let planned = false;
    const result = await runFeatures(
      [{ name: "claims", plan: async () => ((planned = true), [comment]) }],
      "off",
      recorder().writer,
    );

    expect(planned).toBe(false);
    expect(result).toEqual({ lines: [], errors: [] });
  });
});
