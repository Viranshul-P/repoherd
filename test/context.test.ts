import { describe, expect, it } from "vitest";
import { toEvent } from "../src/context.js";

const repo = { owner: "o", repo: "r" };
const payload = (extra: object) => ({ repository: { default_branch: "trunk" }, ...extra });

describe("toEvent", () => {
  it("maps a schedule without guessing the default branch from an empty payload", () => {
    expect(toEvent({ eventName: "schedule", repo, payload: {} })).toEqual({ kind: "schedule", ...repo });
  });

  it("maps a new issue comment", () => {
    const e = toEvent({
      eventName: "issue_comment",
      repo,
      payload: payload({
        action: "created",
        issue: { number: 5 },
        comment: { body: "/take", user: { login: "alice", type: "User" } },
      }),
    });
    expect(e).toEqual({
      kind: "issue_comment",
      owner: "o",
      repo: "r",
      defaultBranch: "trunk",
      issueNumber: 5,
      isPullRequest: false,
      comment: { body: "/take", author: "alice", authorIsBot: false, authorIsMaintainer: false },
    });
  });

  it("flags bots and pull request comments", () => {
    const e = toEvent({
      eventName: "issue_comment",
      repo,
      payload: payload({
        action: "created",
        issue: { number: 5, pull_request: {} },
        comment: { body: "x", user: { login: "dependabot[bot]", type: "Bot" } },
      }),
    });
    expect(e.kind === "issue_comment" && e.isPullRequest && e.comment.authorIsBot).toBe(true);
  });

  it("knows whether a comment comes from a maintainer", () => {
    const comment = (association?: string) =>
      toEvent({
        eventName: "issue_comment",
        repo,
        payload: payload({
          action: "created",
          issue: { number: 5 },
          comment: { body: "x", author_association: association, user: { login: "alice" } },
        }),
      });
    for (const role of ["OWNER", "MEMBER", "COLLABORATOR"]) {
      expect(comment(role)).toMatchObject({ comment: { authorIsMaintainer: true } });
    }
    for (const role of ["CONTRIBUTOR", "NONE", undefined]) {
      expect(comment(role)).toMatchObject({ comment: { authorIsMaintainer: false } });
    }
  });

  it("ignores edited comments and other events", () => {
    const edited = toEvent({
      eventName: "issue_comment",
      repo,
      payload: payload({ action: "edited", issue: { number: 5 }, comment: { body: "/take" } }),
    });
    expect(edited).toMatchObject({ kind: "unsupported", name: "issue_comment.edited" });
    expect(toEvent({ eventName: "push", repo, payload: payload({}) })).toMatchObject({
      kind: "unsupported",
      name: "push",
    });
  });

  it("maps a pull_request_target event", () => {
    const e = toEvent({
      eventName: "pull_request_target",
      repo,
      payload: payload({
        action: "synchronize",
        pull_request: {
          number: 9,
          title: "Fix",
          body: null,
          draft: true,
          author_association: "FIRST_TIME_CONTRIBUTOR",
          user: { login: "bob", type: "User" },
          head: { sha: "deadbeef" },
          base: { ref: "dev" },
          additions: 12,
          changed_files: 2,
          deletions: 3,
        },
      }),
    });
    expect(e).toEqual({
      kind: "pull_request",
      owner: "o",
      repo: "r",
      defaultBranch: "trunk",
      action: "synchronize",
      requestedReviewers: [],
      requestedTeams: [],
      isDraft: true,
      authorIsBot: false,
      pr: {
        number: 9,
        title: "Fix",
        body: "",
        author: "bob",
        authorIsMaintainer: false,
        headSha: "deadbeef",
        headBranch: "",
        fromFork: true,
        changedLines: 15,
        authorAssociation: "FIRST_TIME_CONTRIBUTOR",
        changedFileCount: 2,
        baseBranch: "dev",
      },
    });
  });

  it("treats owners, members and collaborators as maintainers, and keeps closed PRs apart", () => {
    const pr = (association: string, action = "opened") =>
      toEvent({
        eventName: "pull_request_target",
        repo,
        payload: payload({ action, pull_request: { number: 1, author_association: association, user: {}, head: {} } }),
      });
    for (const role of ["OWNER", "MEMBER", "COLLABORATOR"]) {
      expect(pr(role)).toMatchObject({ pr: { authorIsMaintainer: true } });
    }
    expect(pr("CONTRIBUTOR")).toMatchObject({ pr: { authorIsMaintainer: false } });
    expect(pr("OWNER", "closed")).toMatchObject({ kind: "pull_request_closed" });
  });

  it("sets fromFork to false for a pull request from the same repository", () => {
    const e = toEvent({
      eventName: "pull_request_target",
      repo,
      payload: payload({
        action: "opened",
        pull_request: {
          number: 9,
          head: { ref: "release", sha: "abc", repo: { full_name: "o/r" } },
          base: { repo: { full_name: "o/r" } },
        },
      }),
    });
    expect(e).toMatchObject({
      kind: "pull_request",
      pr: { headBranch: "release", fromFork: false },
    });
  });

  it("maps a completed workflow_run from pull_request and rejects incomplete or non-PR runs", () => {
    const valid = toEvent({
      eventName: "workflow_run",
      repo,
      payload: payload({
        action: "completed",
        workflow_run: {
          event: "pull_request",
          head_branch: "feat/fork-fix",
          head_sha: "abc123",
          head_repository: { owner: { login: "alice" } },
        },
      }),
    });
    expect(valid).toEqual({
      kind: "workflow_run",
      owner: "o",
      repo: "r",
      defaultBranch: "trunk",
      headOwner: "alice",
      headBranch: "feat/fork-fix",
      headSha: "abc123",
    });

    const nonPr = toEvent({
      eventName: "workflow_run",
      repo,
      payload: payload({
        action: "completed",
        workflow_run: {
          event: "push",
          head_branch: "main",
          head_sha: "abc123",
          head_repository: { owner: { login: "alice" } },
        },
      }),
    });
    expect(nonPr).toMatchObject({ kind: "unsupported", name: "workflow_run.completed" });

    const deletedFork = toEvent({
      eventName: "workflow_run",
      repo,
      payload: payload({
        action: "completed",
        workflow_run: { event: "pull_request", head_branch: "feat", head_sha: "abc123", head_repository: null },
      }),
    });
    expect(deletedFork).toMatchObject({ kind: "unsupported", name: "workflow_run.completed" });

    const requested = toEvent({
      eventName: "workflow_run",
      repo,
      payload: payload({
        action: "requested",
        workflow_run: {
          event: "pull_request",
          head_branch: "feat",
          head_sha: "abc123",
          head_repository: { owner: { login: "alice" } },
        },
      }),
    });
    expect(requested).toMatchObject({ kind: "unsupported", name: "workflow_run.requested" });
  });
});
