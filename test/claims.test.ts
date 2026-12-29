import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";
import type { Event } from "../src/context.js";
import { runClaims } from "../src/features/claims.js";
import type { IssueState, Reader } from "../src/github.js";
import { fakeReader } from "./fakes.js";

const config = parseConfig("claims:\n  max_per_user: 2\n  blocked_labels: [maintainers-only]");

function event(
  body: string,
  opts: { author?: string; isPullRequest?: boolean; bot?: boolean; maintainer?: boolean } = {},
): Event {
  return {
    kind: "issue_comment",
    owner: "o",
    repo: "r",
    defaultBranch: "main",
    issueNumber: 7,
    isPullRequest: opts.isPullRequest ?? false,
    comment: {
      body,
      author: opts.author ?? "alice",
      authorIsBot: opts.bot ?? false,
      authorIsMaintainer: opts.maintainer ?? false,
    },
  };
}

function reader(issue: Partial<IssueState> = {}, held: number[] = []): Reader {
  return fakeReader({
    issue: async () => ({ state: "open", isPullRequest: false, assignees: [], labels: [], ...issue }),
    openIssuesAssignedTo: async () => held,
  });
}

const types = (actions: { type: string }[]) => actions.map((a) => a.type);
const firstComment = (actions: any[]) => actions.find((a) => a.type === "comment")?.body as string;

describe("claims", () => {
  it("assigns on /take, then confirms", async () => {
    const actions = await runClaims(event("/take"), config, reader());
    expect(actions[0]).toEqual({ type: "assign", issue: 7, login: "alice" });
    expect(types(actions)).toEqual(["assign", "comment"]);
    expect(firstComment(actions)).toContain("now assigned to you");
  });

  it("unassigns on /release when the user holds it", async () => {
    const actions = await runClaims(event("/release"), config, reader({ assignees: ["Alice"] }));
    expect(types(actions)).toEqual(["unassign", "comment"]);
  });

  it("refuses /release when the user does not hold it", async () => {
    const actions = await runClaims(event("/release"), config, reader({ assignees: ["bob"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("isn't assigned to you");
  });

  it("refuses an issue someone else holds", async () => {
    const actions = await runClaims(event("/take"), config, reader({ assignees: ["bob"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("@bob");
  });

  it("says so when the user already holds it", async () => {
    const actions = await runClaims(event("/take"), config, reader({ assignees: ["alice"] }));
    expect(firstComment(actions)).toContain("already assigned to you");
  });

  it("refuses closed issues", async () => {
    const actions = await runClaims(event("/take"), config, reader({ state: "closed" }));
    expect(firstComment(actions)).toContain("closed");
  });

  it("refuses blocked labels, case-insensitively", async () => {
    const actions = await runClaims(event("/take"), config, reader({ labels: ["Maintainers-Only"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("can't be claimed");
  });

  it("enforces the per-person limit, not counting this issue", async () => {
    const atLimit = await runClaims(event("/take"), config, reader({}, [1, 2]));
    expect(types(atLimit)).toEqual(["comment"]);
    expect(firstComment(atLimit)).toContain("#1, #2");

    const underLimit = await runClaims(event("/take"), config, reader({}, [1, 7]));
    expect(types(underLimit)).toEqual(["assign", "comment"]);
  });

  it("answers commands on pull requests with a pointer", async () => {
    const actions = await runClaims(event("/take", { isPullRequest: true }), config, reader());
    expect(firstComment(actions)).toContain("not pull requests");
  });

  it("refuses a comment with both commands", async () => {
    const actions = await runClaims(event("/take\n/release"), config, reader());
    expect(firstComment(actions)).toContain("both");
  });

  it("lets a maintainer release someone else's claim, and tells both", async () => {
    const e = event("/release @alice", { author: "max", maintainer: true });
    const actions = await runClaims(e, config, reader({ assignees: ["bob", "Alice"] }));
    expect(actions[0]).toEqual({ type: "unassign", issue: 7, login: "Alice" });
    expect(types(actions)).toEqual(["unassign", "comment"]);
    expect(firstComment(actions)).toContain("@Alice");
    expect(firstComment(actions)).toContain("@max");
  });

  it("refuses /release @user from anyone else", async () => {
    const e = event("/release @bob", { author: "alice" });
    const actions = await runClaims(e, config, reader({ assignees: ["bob"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("only maintainers");
  });

  it("says so, without notifying them, when that user isn't assigned", async () => {
    const e = event("/release @carol", { author: "max", maintainer: true });
    const actions = await runClaims(e, config, reader({ assignees: ["bob"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("isn't assigned to `carol`");
    expect(firstComment(actions)).not.toContain("@carol");
  });

  it("does nothing for an invalid username", async () => {
    const e = event("/release @bob--x", { author: "max", maintainer: true });
    expect(await runClaims(e, config, reader({ assignees: ["bob"] }))).toEqual([]);
  });

  it("only releases the maintainer's own claim on a bare /release", async () => {
    const e = event("/release", { author: "max", maintainer: true });
    const actions = await runClaims(e, config, reader({ assignees: ["bob"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("isn't assigned to you");
  });

  it("refuses several releases, or /take with /release @user, in one comment", async () => {
    const max = { author: "max", maintainer: true };
    const held = reader({ assignees: ["alice", "bob"] });
    const two = await runClaims(event("/release @alice\n/release @bob", max), config, held);
    expect(types(two)).toEqual(["comment"]);
    expect(firstComment(two)).toContain("one per comment");
    const mixed = await runClaims(event("/take\n/release @bob", max), config, held);
    expect(types(mixed)).toEqual(["comment"]);
    expect(firstComment(mixed)).toContain("both");
  });

  it("ignores bots, comments without commands, and a disabled feature", async () => {
    expect(await runClaims(event("/take", { bot: true }), config, reader())).toEqual([]);
    expect(await runClaims(event("can I take this?"), config, reader())).toEqual([]);
    const off = parseConfig("claims:\n  enabled: false");
    expect(await runClaims(event("/take"), off, reader())).toEqual([]);
  });
});
