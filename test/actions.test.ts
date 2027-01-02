import { describe, expect, it } from "vitest";
import type { Writer } from "../src/actions.js";
import { runFeatures } from "../src/feature-runner.js";

function recorder(assignWorks = true) {
  const calls: string[] = [];
  const writer: Writer = {
    comment: async (i, b) => void calls.push(`comment ${i} ${b}`),
    updateComment: async (id, b) => void calls.push(`update ${id} ${b}`),
    setStatus: async (sha, state) => void calls.push(`status ${sha} ${state}`),
    addLabel: async (i, l) => void calls.push(`label ${i} ${l}`),
    removeLabel: async (i, l) => void calls.push(`unlabel ${i} ${l}`),
    assign: async (i, l) => (calls.push(`assign ${i} ${l}`), assignWorks ? [l] : []),
    unassign: async (i, l) => void calls.push(`unassign ${i} ${l}`),
    requestReviewers: async (pr, rs) => void calls.push(`requestReviewers ${pr} ${rs.join(",")}`),
  };
  return { calls, writer };
}

describe("runFeatures actions", () => {
  it("runs each action type in order", async () => {
    const r = recorder();
    const result = await runFeatures(
      [
        {
          name: "all-actions",
          plan: async () => [
            { type: "comment", issue: 3, body: "done" },
            { type: "upsertComment", issue: 5, commentId: 77, body: "edit" },
            { type: "upsertComment", issue: 5, commentId: null, body: "new" },
            { type: "assign", issue: 3, login: "alice" },
            { type: "unassign", issue: 3, login: "alice" },
            { type: "addLabel", issue: 5, label: "size: L" },
            { type: "removeLabel", issue: 5, label: "size: S" },
            { type: "status", sha: "abc", state: "failure", description: "d", context: "c" },
            { type: "requestReview", issue: 5, login: "bob" },
          ],
        },
      ],
      "active",
      r.writer,
    );
    expect(r.calls).toEqual([
      "comment 3 done",
      "update 77 edit",
      "comment 5 new",
      "assign 3 alice",
      "unassign 3 alice",
      "label 5 size: L",
      "unlabel 5 size: S",
      "status abc failure",
      "requestReviewers 5 bob",
    ]);
    expect(result.errors).toEqual([]);
  });

  it("does not post a confirmation after a failed assignment", async () => {
    const r = recorder(false);
    const result = await runFeatures(
      [
        {
          name: "claims",
          plan: async () => [
            { type: "assign", issue: 3, login: "alice" },
            { type: "comment", issue: 3, body: "done" },
          ],
        },
        { name: "thanks", plan: async () => [{ type: "comment", issue: 4, body: "later feature" }] },
      ],
      "active",
      r.writer,
    );
    expect(r.calls).toEqual(["assign 3 alice", "comment 4 later feature"]);
    expect(result.errors).toEqual([
      "claims: assign @alice to #3 failed: GitHub did not assign @alice to #3. On private repos only collaborators can be assigned.",
    ]);
  });
});
