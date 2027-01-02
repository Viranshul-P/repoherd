import type { PullRequest } from "./checks/types.js";

/** The parts of a GitHub event that features need. Built once from the raw payload. */
export type Event =
  | { kind: "schedule"; owner: string; repo: string }
  | {
      kind: "issue_comment";
      owner: string;
      repo: string;
      defaultBranch: string;
      issueNumber: number;
      isPullRequest: boolean;
      comment: { body: string; author: string; authorIsBot: boolean; authorIsMaintainer: boolean };
    }
  | {
      kind: "pull_request";
      owner: string;
      repo: string;
      defaultBranch: string;
      action: string;
      requestedReviewers: string[];
      requestedTeams: string[];
      pr: PullRequest;
      isDraft: boolean;
      authorIsBot: boolean;
    }
  | {
      kind: "pull_request_label";
      owner: string;
      repo: string;
      defaultBranch: string;
      action: "labeled" | "unlabeled";
      label: string;
      pr: PullRequest;
      isDraft: boolean;
      authorIsBot: boolean;
    }
  | {
      kind: "issue";
      owner: string;
      repo: string;
      defaultBranch: string;
      action: "opened" | "edited";
      number: number;
      body: string;
      authorIsBot: boolean;
      authorIsMaintainer: boolean;
    }
  | {
      kind: "pull_request_closed";
      owner: string;
      repo: string;
      defaultBranch: string;
      number: number;
      author: string;
      authorIsBot: boolean;
      merged: boolean;
    }
  | {
      kind: "workflow_run";
      owner: string;
      repo: string;
      defaultBranch: string;
      headOwner: string;
      headBranch: string;
      headSha: string;
    }
  | { kind: "unsupported"; owner: string; repo: string; defaultBranch: string; name: string };

const PR_ACTIONS = ["opened", "edited", "synchronize", "reopened", "ready_for_review"];
const MAINTAINER_ROLES = ["OWNER", "MEMBER", "COLLABORATOR"];

/** Build a normal `pull_request` Event from a raw GitHub pull request object. */
export function mapPullRequest(
  base: { owner: string; repo: string; defaultBranch: string },
  action: string,
  pr: Record<string, any>,
): Extract<Event, { kind: "pull_request" }> {
  return {
    ...base,
    kind: "pull_request",
    action,
    requestedReviewers: (pr.requested_reviewers ?? []).map((r: any) => String(r.login ?? "")),
    requestedTeams: (pr.requested_teams ?? []).map((t: any) => String(t.slug ?? t.name ?? "")),
    isDraft: Boolean(pr.draft),
    authorIsBot: pr.user?.type === "Bot",
    pr: {
      number: pr.number,
      title: String(pr.title ?? ""),
      body: String(pr.body ?? ""),
      author: String(pr.user?.login ?? ""),
      authorIsMaintainer: MAINTAINER_ROLES.includes(pr.author_association),
      headSha: String(pr.head?.sha ?? ""),
      headBranch: String(pr.head?.ref ?? ""),
      fromFork: pr.head?.repo == null || pr.head.repo.full_name !== pr.base?.repo?.full_name,
      authorAssociation: String(pr.author_association ?? "NONE"),
      changedFileCount: typeof pr.changed_files === "number" ? pr.changed_files : null,
      changedLines: Number(pr.additions ?? 0) + Number(pr.deletions ?? 0),
      baseBranch: String(pr.base?.ref ?? ""),
    },
  };
}

/** Minimal shape of `@actions/github`'s context that we read. */
export interface RawContext {
  eventName: string;
  repo: { owner: string; repo: string };
  payload: Record<string, any>;
}

export function toEvent(ctx: RawContext): Event {
  if (ctx.eventName === "schedule") return { kind: "schedule", owner: ctx.repo.owner, repo: ctx.repo.repo };
  const base = {
    owner: ctx.repo.owner,
    repo: ctx.repo.repo,
    defaultBranch: String(ctx.payload.repository?.default_branch ?? "main"),
  };
  const p = ctx.payload;
  // Only new comments: re-running commands when someone edits an old comment would surprise people.
  if (ctx.eventName === "issue_comment" && p.action === "created" && p.issue && p.comment) {
    return {
      ...base,
      kind: "issue_comment",
      issueNumber: p.issue.number,
      isPullRequest: Boolean(p.issue.pull_request),
      comment: {
        body: String(p.comment.body ?? ""),
        author: String(p.comment.user?.login ?? ""),
        authorIsBot: p.comment.user?.type === "Bot",
        authorIsMaintainer: MAINTAINER_ROLES.includes(p.comment.author_association),
      },
    };
  }
  // pull_request_target is the one to use: it has a write token and runs the base branch's code.
  const isPrEvent = ctx.eventName === "pull_request_target" || ctx.eventName === "pull_request";
  if (
    isPrEvent &&
    (p.action === "labeled" || p.action === "unlabeled") &&
    p.pull_request &&
    typeof p.label?.name === "string"
  ) {
    const event = mapPullRequest(base, p.action, p.pull_request);
    return {
      ...base,
      kind: "pull_request_label",
      action: p.action,
      label: p.label.name,
      pr: event.pr,
      isDraft: event.isDraft,
      authorIsBot: event.authorIsBot,
    };
  }

  if (isPrEvent && PR_ACTIONS.includes(p.action) && p.pull_request) {
    return mapPullRequest(base, p.action, p.pull_request);
  }
  if (ctx.eventName === "workflow_run" && p.action === "completed" && p.workflow_run?.event === "pull_request") {
    const run = p.workflow_run;
    const headOwner = run.head_repository?.owner?.login;
    const headBranch = run.head_branch;
    const headSha = run.head_sha;
    if (headOwner && headBranch && headSha) {
      return {
        ...base,
        kind: "workflow_run",
        headOwner: String(headOwner),
        headBranch: String(headBranch),
        headSha: String(headSha),
      };
    }
  }
  if (ctx.eventName === "issues" && (p.action === "opened" || p.action === "edited") && p.issue) {
    const issue = p.issue;
    return {
      ...base,
      kind: "issue",
      action: p.action,
      number: issue.number,
      body: String(issue.body ?? ""),
      authorIsBot: issue.user?.type === "Bot",
      authorIsMaintainer: MAINTAINER_ROLES.includes(issue.author_association),
    };
  }
  // A separate kind, so that checks and size labels never run on a closed pull request.
  if (isPrEvent && p.action === "closed" && p.pull_request) {
    const pr = p.pull_request;
    return {
      ...base,
      kind: "pull_request_closed",
      number: pr.number,
      author: String(pr.user?.login ?? ""),
      authorIsBot: pr.user?.type === "Bot",
      merged: Boolean(pr.merged),
    };
  }
  return { ...base, kind: "unsupported", name: `${ctx.eventName}${p.action ? `.${p.action}` : ""}` };
}
