import type { getOctokit } from "@actions/github";
import type { Writer } from "./actions.js";
import { messages } from "./messages.js";

export interface PullRequestState {
  number: number;
  baseRefName: string;
  repositoryUrl: string;
  isDraft: boolean;
  authorIsBot: boolean;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN" | null;
  labels: string[];
}

interface PullRequestPage {
  repository: {
    url: string;
    pullRequests: {
      nodes: Array<
        Pick<PullRequestState, "number" | "baseRefName" | "isDraft" | "mergeable"> & {
          author: { __typename: string } | null;
          labels: { nodes: { name: string }[]; pageInfo: { hasNextPage: boolean } };
        }
      >;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  };
}

export interface PullRequestCommit {
  sha: string;
  message: string;
  isMerge: boolean;
}

export interface PullRequestReview {
  author: string;
  authorIsBot: boolean;
  authorAssociation: string;
  state: string;
  commitId: string | null;
  submittedAt: string | null;
}

export interface CommitCheckRun {
  name: string;
  status: string;
  conclusion: string | null;
}

export interface CommitStatusCheck {
  context: string;
  state: string;
}

export interface CommitChecks {
  checkRuns: CommitCheckRun[];
  statuses: CommitStatusCheck[];
  totalCount: number;
  hasPending: boolean;
  truncated: boolean;
}

export interface IssueState {
  state: "open" | "closed";
  isPullRequest: boolean;
  assignees: string[];
  labels: string[];
}

export interface PullRequestRef {
  number: number;
  author: string;
}

export interface AssignedIssue {
  number: number;
  assignees: string[];
}

export type TimelineEvent =
  | {
      kind: "assigned";
      assignee: string;
      actorIsBot: boolean;
      createdAt: string;
    }
  | {
      kind: "commented";
      author: string;
      authorIsBot: boolean;
      body: string;
      createdAt: string;
    };

/** Read-only queries features may make. Tests use a fake; production uses OctokitGitHub. */
export interface Reader {
  defaultBranch(): Promise<string>;
  readFile(path: string, ref: string): Promise<string | null>;
  openPullRequests(): Promise<PullRequestState[]>;
  /** Fresh state, not the event payload: another run may have changed it since the event fired. */
  issue(issue: number): Promise<IssueState>;
  /** Lines added plus deleted in each file changed by this pull request. */
  fileChanges(pr: number): Promise<{ path: string; lines: number }[]>;
  /** Paths of all files changed by this pull request. */
  changedFiles(pr: number): Promise<string[]>;
  /** Numbers of open issues (not PRs) in this repo assigned to `login`. */
  openIssuesAssignedTo(login: string): Promise<number[]>;
  /** Open issues (not PRs) in this repo that currently have at least one assignee. */
  openAssignedIssues(): Promise<AssignedIssue[]>;
  /** Relevant `assigned` and `commented` timeline events for one issue in a single paginated read. */
  issueTimeline(issue: number): Promise<TimelineEvent[]>;
  pullRequestCommits(pr: number): Promise<PullRequestCommit[]>;
  openPullRequestsBy(login: string): Promise<number[]>;
  /** Issues in this repo that the PR will close (`Closes #12`, or linked in the sidebar). */
  linkedIssues(pr: number): Promise<number[]>;
  /** Numbers of merged pull requests in this repo opened by `login`. */
  mergedPullRequestsBy(login: string): Promise<number[]>;
  /** Open PRs in this repo that will close the issue, drafts included. */
  openPullRequestsClosing(issue: number): Promise<PullRequestRef[]>;
  /** Find an open PR by `headOwner:headBranch`, kept only when its head commit equals `headSha`. */
  findOpenPullRequestByHead(
    headOwner: string,
    headBranch: string,
    headSha: string,
  ): Promise<Record<string, any> | null>;
  /** All reviews submitted on `pr`. Missing `commitId` or `submittedAt` is preserved as `null`. */
  pullRequestReviews(pr: number): Promise<PullRequestReview[]>;
  /** Check runs and commit statuses for `ref`, surfacing missing (`totalCount === 0`), pending, and truncated states. */
  commitChecks(ref: string): Promise<CommitChecks>;
  /** Id of RepoHerd's own earlier comment containing `marker`, or null. */
  findBotComment(issue: number, marker: string): Promise<number | null>;
}

type Octokit = ReturnType<typeof getOctokit>;

export class OctokitGitHub implements Reader, Writer {
  constructor(
    private octokit: Octokit,
    private owner: string,
    private repo: string,
  ) {}

  private get r() {
    return { owner: this.owner, repo: this.repo };
  }

  async defaultBranch(): Promise<string> {
    const { data } = await this.octokit.rest.repos.get(this.r);
    if (!data.default_branch) throw new Error(messages.missingDefaultBranch);
    return data.default_branch;
  }

  async openPullRequests(): Promise<PullRequestState[]> {
    const pulls: PullRequestState[] = [];
    let after: string | null = null;
    // REST's list endpoint omits mergeability. GraphQL gives us a whole page in one read.
    do {
      const data: PullRequestPage = await this.octokit.graphql<PullRequestPage>(
        `query($owner: String!, $repo: String!, $after: String) {
          repository(owner: $owner, name: $repo) {
            url
            pullRequests(states: [OPEN], first: 50, after: $after, orderBy: {field: CREATED_AT, direction: ASC}) {
              nodes {
                number baseRefName isDraft mergeable
                author { __typename }
                labels(first: 100) { nodes { name } pageInfo { hasNextPage } }
              }
              pageInfo { hasNextPage endCursor }
            }
          }
        }`,
        { ...this.r, after },
      );
      for (const { author, labels, ...pr } of data.repository.pullRequests.nodes) {
        pulls.push({
          ...pr,
          repositoryUrl: data.repository.url,
          authorIsBot: author?.__typename === "Bot",
          labels: labels.pageInfo.hasNextPage ? (await this.issue(pr.number)).labels : labels.nodes.map((l) => l.name),
        });
      }
      const page: PullRequestPage["repository"]["pullRequests"]["pageInfo"] = data.repository.pullRequests.pageInfo;
      if (!page.hasNextPage) break;
      if (!page.endCursor || page.endCursor === after) throw new Error(messages.missingPullCursor);
      after = page.endCursor;
    } while (after);
    return pulls;
  }

  /** File text at `ref`, or null if it does not exist. */
  async readFile(path: string, ref: string): Promise<string | null> {
    try {
      const { data } = await this.octokit.rest.repos.getContent({ ...this.r, path, ref });
      if (Array.isArray(data) || data.type !== "file" || !("content" in data)) {
        throw new Error(`${path} on ${ref} is not a file`);
      }
      return Buffer.from(data.content, "base64").toString("utf8");
    } catch (e: any) {
      if (e?.status === 404) return null;
      throw e;
    }
  }

  async issue(issue: number): Promise<IssueState> {
    const { data } = await this.octokit.rest.issues.get({ ...this.r, issue_number: issue });
    return {
      state: data.state === "closed" ? "closed" : "open",
      isPullRequest: Boolean(data.pull_request),
      assignees: (data.assignees ?? []).map((a) => a.login),
      labels: data.labels.map((l) => (typeof l === "string" ? l : (l.name ?? ""))),
    };
  }

  async changedFiles(pr: number): Promise<string[]> {
    const files = await this.octokit.paginate(this.octokit.rest.pulls.listFiles, {
      ...this.r,
      pull_number: pr,
      per_page: 100,
    });
    return [
      ...new Set(
        files.flatMap((file) => (file.previous_filename ? [file.filename, file.previous_filename] : [file.filename])),
      ),
    ];
  }

  async fileChanges(pr: number): Promise<{ path: string; lines: number }[]> {
    const files = await this.octokit.paginate(this.octokit.rest.pulls.listFiles, {
      ...this.r,
      pull_number: pr,
      per_page: 100,
    });
    return files.map((file) => ({ path: file.filename, lines: file.changes }));
  }

  async openIssuesAssignedTo(login: string): Promise<number[]> {
    const items = await this.octokit.paginate(this.octokit.rest.issues.listForRepo, {
      ...this.r,
      assignee: login,
      state: "open",
      per_page: 100,
    });
    return items.filter((i) => !i.pull_request).map((i) => i.number);
  }

  async openAssignedIssues(): Promise<AssignedIssue[]> {
    const items = await this.octokit.paginate(this.octokit.rest.issues.listForRepo, {
      ...this.r,
      state: "open",
      per_page: 100,
    });
    return items
      .filter((i) => !i.pull_request && (i.assignees?.length ?? 0) > 0)
      .map((i) => ({
        number: i.number,
        assignees: (i.assignees ?? []).map((a) => a.login),
      }));
  }

  async issueTimeline(issue: number): Promise<TimelineEvent[]> {
    const raw = await this.octokit.paginate(this.octokit.rest.issues.listEventsForTimeline, {
      ...this.r,
      issue_number: issue,
      per_page: 100,
    });
    const events: TimelineEvent[] = [];
    for (const item of raw as Array<Record<string, any>>) {
      if (item.event === "assigned" && item.assignee?.login && typeof item.created_at === "string") {
        events.push({
          kind: "assigned",
          assignee: String(item.assignee.login),
          actorIsBot: item.actor?.type === "Bot",
          createdAt: item.created_at,
        });
      } else if (item.event === "commented" && typeof item.created_at === "string") {
        const user = item.user ?? item.actor;
        events.push({
          kind: "commented",
          author: String(user?.login ?? ""),
          authorIsBot: user?.type === "Bot",
          body: String(item.body ?? ""),
          createdAt: item.created_at,
        });
      }
    }
    return events;
  }

  async mergedPullRequestsBy(login: string): Promise<number[]> {
    // Two results are enough to know whether there was an earlier one.
    const { data } = await this.octokit.rest.search.issuesAndPullRequests({
      q: `repo:${this.owner}/${this.repo} is:pr is:merged author:${login}`,
      per_page: 2,
    });
    return data.items.map((i) => i.number);
  }

  async pullRequestCommits(pr: number): Promise<PullRequestCommit[]> {
    const commits = await this.octokit.paginate(this.octokit.rest.pulls.listCommits, {
      ...this.r,
      pull_number: pr,
      per_page: 100,
    });
    return commits.map((c) => ({ sha: c.sha, message: c.commit.message, isMerge: c.parents.length > 1 }));
  }

  async openPullRequestsBy(login: string): Promise<number[]> {
    const pulls = await this.octokit.paginate(this.octokit.rest.pulls.list, {
      ...this.r,
      state: "open",
      per_page: 100,
    });
    const author = login.toLowerCase();
    return pulls.filter((p) => p.user?.login.toLowerCase() === author).map((p) => p.number);
  }

  async linkedIssues(pr: number): Promise<number[]> {
    // GraphQL knows every closing reference GitHub recognises, including sidebar links.
    const data: any = await this.octokit.graphql(
      `query($owner: String!, $repo: String!, $pr: Int!) {
        repository(owner: $owner, name: $repo) {
          pullRequest(number: $pr) {
            closingIssuesReferences(first: 25) { nodes { number repository { nameWithOwner } } }
          }
        }
      }`,
      { owner: this.owner, repo: this.repo, pr },
    );
    const nodes: any[] = data.repository?.pullRequest?.closingIssuesReferences?.nodes ?? [];
    const here = `${this.owner}/${this.repo}`.toLowerCase();
    return nodes.filter((n) => n.repository.nameWithOwner.toLowerCase() === here).map((n) => n.number);
  }

  async openPullRequestsClosing(issue: number): Promise<PullRequestRef[]> {
    const data: any = await this.octokit.graphql(
      `query($owner: String!, $repo: String!, $issue: Int!) {
        repository(owner: $owner, name: $repo) {
          issue(number: $issue) {
            closedByPullRequestsReferences(first: 25, includeClosedPrs: false) {
              nodes { number author { login } repository { nameWithOwner } }
            }
          }
        }
      }`,
      { owner: this.owner, repo: this.repo, issue },
    );
    const nodes: any[] = data.repository?.issue?.closedByPullRequestsReferences?.nodes ?? [];
    const here = `${this.owner}/${this.repo}`.toLowerCase();
    return nodes
      .filter((n) => n.repository.nameWithOwner.toLowerCase() === here)
      .map((n) => ({ number: n.number, author: n.author?.login ?? "ghost" })); // null once the account is deleted
  }

  async findBotComment(issue: number, marker: string): Promise<number | null> {
    const comments = await this.octokit.paginate(this.octokit.rest.issues.listComments, {
      ...this.r,
      issue_number: issue,
      per_page: 100,
    });
    // Only a bot's comment: anyone could paste the marker into their own comment.
    const found = comments.find((c) => c.user?.type === "Bot" && c.body?.includes(marker));
    return found ? found.id : null;
  }

  async findOpenPullRequestByHead(
    headOwner: string,
    headBranch: string,
    headSha: string,
  ): Promise<Record<string, any> | null> {
    const { data: pulls } = await this.octokit.rest.pulls.list({
      ...this.r,
      state: "open",
      head: `${headOwner}:${headBranch}`,
      per_page: 10,
    });
    const match = pulls.find((p) => p.head.sha === headSha);
    if (!match) return null;
    // pulls.list omits additions/deletions; fetch the full PR so line counts stay accurate.
    const { data: full } = await this.octokit.rest.pulls.get({ ...this.r, pull_number: match.number });
    return full.head.sha === headSha ? (full as unknown as Record<string, any>) : null;
  }

  async pullRequestReviews(pr: number): Promise<PullRequestReview[]> {
    const reviews = await this.octokit.paginate(this.octokit.rest.pulls.listReviews, {
      ...this.r,
      pull_number: pr,
      per_page: 100,
    });
    return reviews.map((r) => ({
      author: r.user?.login ?? "ghost",
      authorIsBot: r.user?.type === "Bot",
      authorAssociation: r.author_association ?? "NONE",
      state: r.state || "UNKNOWN",
      commitId: r.commit_id ?? null,
      submittedAt: r.submitted_at ?? null,
    }));
  }

  async commitChecks(ref: string): Promise<CommitChecks> {
    const maxPages = 5;
    const checkRuns: CommitCheckRun[] = [];
    let checksTotal = 0;

    for (let page = 1; page <= maxPages; page++) {
      const { data } = await this.octokit.rest.checks.listForRef({
        ...this.r,
        ref,
        per_page: 100,
        page,
      });
      checksTotal = data.total_count;
      for (const run of data.check_runs) {
        checkRuns.push({
          name: run.name,
          status: run.status || "queued",
          conclusion: run.conclusion ?? null,
        });
      }
      if (checkRuns.length >= checksTotal || data.check_runs.length === 0) break;
    }

    const { data: combined } = await this.octokit.rest.repos.getCombinedStatusForRef({
      ...this.r,
      ref,
      per_page: 100,
    });
    const statuses: CommitStatusCheck[] = combined.statuses.map((s) => ({
      context: s.context,
      state: s.state || "pending",
    }));

    const truncated = checkRuns.length < checksTotal || statuses.length < combined.total_count;
    const hasPending =
      checkRuns.some((r) => r.status !== "completed" || r.conclusion === null) ||
      statuses.some((s) => s.state === "pending");

    return {
      checkRuns,
      statuses,
      totalCount: checkRuns.length + statuses.length,
      hasPending,
      truncated,
    };
  }

  async comment(issue: number, body: string): Promise<void> {
    await this.octokit.rest.issues.createComment({ ...this.r, issue_number: issue, body });
  }

  async updateComment(id: number, body: string): Promise<void> {
    await this.octokit.rest.issues.updateComment({ ...this.r, comment_id: id, body });
  }

  async setStatus(sha: string, state: "success" | "failure", description: string, context: string): Promise<void> {
    await this.octokit.rest.repos.createCommitStatus({
      ...this.r,
      sha,
      state,
      context,
      description: description.slice(0, 140), // GitHub's limit
    });
  }

  async addLabel(issue: number, label: string): Promise<void> {
    await this.octokit.rest.issues.addLabels({ ...this.r, issue_number: issue, labels: [label] });
  }

  async removeLabel(issue: number, label: string): Promise<void> {
    try {
      await this.octokit.rest.issues.removeLabel({ ...this.r, issue_number: issue, name: label });
    } catch (e: any) {
      if (e?.status !== 404) throw e; // someone already removed it
    }
  }

  async assign(issue: number, login: string): Promise<string[]> {
    const { data } = await this.octokit.rest.issues.addAssignees({
      ...this.r,
      issue_number: issue,
      assignees: [login],
    });
    return (data.assignees ?? []).map((a) => a.login);
  }

  async unassign(issue: number, login: string): Promise<void> {
    await this.octokit.rest.issues.removeAssignees({ ...this.r, issue_number: issue, assignees: [login] });
  }

  async requestReviewers(pr: number, reviewers: string[]): Promise<void> {
    await this.octokit.rest.pulls.requestReviewers({ ...this.r, pull_number: pr, reviewers });
  }
}
