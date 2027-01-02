// Shared test helpers. Use these in new tests instead of building fakes by hand.
import type { PullRequest } from "../src/checks/types.js";
import type { Event } from "../src/context.js";
import type { IssueState, Reader } from "../src/github.js";

/** A Reader with harmless defaults. Override only what your test cares about. */
export function fakeReader(overrides: Partial<Reader> = {}): Reader {
  const openIssue: IssueState = { state: "open", isPullRequest: false, assignees: [], labels: [] };
  return {
    defaultBranch: async () => "main",
    readFile: async () => null,
    openPullRequests: async () => [],
    issue: async () => openIssue,
    changedFiles: async () => [],
    fileChanges: async () => [],
    openIssuesAssignedTo: async () => [],
    openAssignedIssues: async () => [],
    issueTimeline: async () => [],
    pullRequestCommits: async () => [],
    openPullRequestsBy: async () => [],
    linkedIssues: async () => [],
    mergedPullRequestsBy: async () => [],
    openPullRequestsClosing: async () => [],
    findOpenPullRequestByHead: async () => null,
    pullRequestReviews: async () => [],
    commitChecks: async () => ({
      checkRuns: [],
      statuses: [],
      totalCount: 0,
      hasPending: false,
      truncated: false,
    }),
    findBotComment: async () => null,
    ...overrides,
  };
}

export function fakePr(overrides: Partial<PullRequest> = {}): PullRequest {
  return {
    number: 42,
    title: "Fix the thing",
    body: "Closes #7",
    author: "alice",
    authorIsMaintainer: false,
    headSha: "abc1234def",
    headBranch: "fix-the-thing",
    fromFork: true,
    changedLines: 10,
    baseBranch: "main",
    ...overrides,
  };
}

export function prEvent(
  pr: Partial<PullRequest> = {},
  opts: {
    isDraft?: boolean;
    authorIsBot?: boolean;
    action?: string;
    requestedReviewers?: string[];
    requestedTeams?: string[];
  } = {},
): Event {
  return {
    kind: "pull_request",
    owner: "o",
    repo: "r",
    defaultBranch: "main",
    action: opts.action ?? "opened",
    requestedReviewers: opts.requestedReviewers ?? [],
    requestedTeams: opts.requestedTeams ?? [],
    pr: fakePr(pr),
    isDraft: opts.isDraft ?? false,
    authorIsBot: opts.authorIsBot ?? false,
  };
}
