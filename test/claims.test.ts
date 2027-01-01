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
  it.each(["/help", "/help\n/take", "/take\n/help"])("only replies with instructions for %j", async (body) => {
    const actions = await runClaims(event(body), config, reader());
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("/take");
    expect(firstComment(actions)).toContain("/release");
  });

  it("offers help on closed, assigned issues without releasing them", async () => {
    const held = reader({ state: "closed", assignees: ["alice"] });
    const actions = await runClaims(event("/help"), config, held);
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("/take");
    expect(await runClaims(event("/release\n/help"), config, held)).toEqual(actions);
  });

  it("assigns on /take, then confirms", async () => {
    const actions = await runClaims(event("/take"), config, reader());
    expect(actions[0]).toEqual({ type: "assign", issue: 7, login: "alice" });
    expect(types(actions)).toEqual(["assign", "comment"]);
    expect(firstComment(actions)).toContain("now assigned to you");
    expect(firstComment(actions)).toMatch(/completely fine\.$/);
  });

  it("appends the welcome message when set", async () => {
    const withWelcome = parseConfig("claims:\n welcome_message: Welcome to the project!");
    const actions = await runClaims(event("/take"), withWelcome, reader());
    expect(firstComment(actions)).toContain("\n\nWelcome to the project!");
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
    expect(firstComment(actions)).toContain(
      "[Pick another open issue](https://github.com/o/r/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee)",
    );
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
    expect(await runClaims(event("/help", { isPullRequest: true }), config, reader())).toEqual(actions);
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

  it("only replies with a hint for an invalid username", async () => {
    const e = event("/release @bob--x", { author: "max", maintainer: true });
    const actions = await runClaims(e, config, reader({ assignees: ["bob"] }));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("alone on its line");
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

  it("replies with a hint when /take or /release has extra text on the line", async () => {
    for (const body of ["/take please", "/take."]) {
      const actions = await runClaims(event(body), config, reader());
      expect(types(actions)).toEqual(["comment"]);
      expect(firstComment(actions)).toContain("alone on its line");
    }
    const releaseHint = await runClaims(event("/release now"), config, reader({ assignees: ["alice"] }));
    expect(types(releaseHint)).toEqual(["comment"]);
    expect(firstComment(releaseHint)).toContain("`/release`");
  });

  it("does not hint for /takeover, quoted /take please, bots, or when a valid /take is present", async () => {
    expect(await runClaims(event("/takeover"), config, reader())).toEqual([]);
    expect(await runClaims(event("> /take please"), config, reader())).toEqual([]);
    expect(await runClaims(event("/take please", { bot: true }), config, reader())).toEqual([]);

    const validToo = await runClaims(event("/take\n/take please"), config, reader());
    expect(types(validToo)).toEqual(["assign", "comment"]);
    expect(firstComment(validToo)).toContain("now assigned to you");
  });

  it("answers hinted commands on pull requests with the pull request message", async () => {
    const actions = await runClaims(event("/take please", { isPullRequest: true }), config, reader());
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("not pull requests");
  });
});

describe("required claim labels", () => {
  const restricted = parseConfig(
    "claims:\n  max_per_user: 2\n  blocked_labels: [maintainers-only]\n  required_labels: [SWoC27, help-wanted]",
  );

  it("keeps claims unrestricted when the required list is empty", async () => {
    expect(types(await runClaims(event("/take"), config, reader({ labels: ["bug"] })))).toEqual(["assign", "comment"]);
  });

  it("accepts any one required label, ignoring case", async () => {
    expect(types(await runClaims(event("/take"), restricted, reader({ labels: ["bug", "SWOC27"] })))).toEqual([
      "assign",
      "comment",
    ]);
    expect(types(await runClaims(event("/take"), restricted, reader({ labels: ["help-wanted"] })))).toEqual([
      "assign",
      "comment",
    ]);
  });

  it("refuses missing required labels and lists the allowed labels", async () => {
    for (const labels of [[], ["bug"]]) {
      const actions = await runClaims(event("/take"), restricted, reader({ labels }));
      expect(types(actions)).toEqual(["comment"]);
      expect(firstComment(actions)).toContain("SWoC27");
      expect(firstComment(actions)).toContain("help-wanted");
    }
  });

  it("checks blocked labels before required labels", async () => {
    for (const labels of [["maintainers-only", "SWoC27"], ["maintainers-only"]]) {
      const actions = await runClaims(event("/take"), restricted, reader({ labels }));
      expect(types(actions)).toEqual(["comment"]);
      expect(firstComment(actions)).toContain("can't be claimed");
      expect(firstComment(actions)).not.toContain("at least one");
    }
  });

  it("checks missing required labels before the per-person limit", async () => {
    const actions = await runClaims(event("/take"), restricted, reader({ labels: [] }, [1, 2]));
    expect(types(actions)).toEqual(["comment"]);
    expect(firstComment(actions)).toContain("at least one");
    expect(firstComment(actions)).not.toContain("limit");
    const atLimit = await runClaims(event("/take"), restricted, reader({ labels: ["SWoC27"] }, [1, 2]));
    expect(firstComment(atLimit)).toContain("limit");
  });

  it("keeps existing closed and assigned issue refusals before the required label check", async () => {
    expect(firstComment(await runClaims(event("/take"), restricted, reader({ state: "closed" })))).toContain("closed");
    expect(firstComment(await runClaims(event("/take"), restricted, reader({ assignees: ["alice"] })))).toContain(
      "already assigned to you",
    );
    expect(firstComment(await runClaims(event("/take"), restricted, reader({ assignees: ["bob"] })))).toContain("@bob");
  });

  it("does not restrict release when labels are absent", async () => {
    expect(types(await runClaims(event("/release"), restricted, reader({ assignees: ["alice"], labels: [] })))).toEqual(
      ["unassign", "comment"],
    );
  });
});
