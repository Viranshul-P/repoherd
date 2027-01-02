import { describe, expect, it, vi } from "vitest";
import { OctokitGitHub } from "../src/github.js";

function github(client: object) {
  return new OctokitGitHub(client as ConstructorParameters<typeof OctokitGitHub>[0], "o", "r");
}

describe("OctokitGitHub", () => {
  it("reads the default branch from the repository and rejects missing metadata", async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ data: { default_branch: "master" } })
      .mockResolvedValueOnce({ data: {} });
    const reader = github({ rest: { repos: { get } } });
    expect(await reader.defaultBranch()).toBe("master");
    expect(get).toHaveBeenCalledWith({ owner: "o", repo: "r" });
    await expect(reader.defaultBranch()).rejects.toThrow(/default branch/);
  });

  const pull = {
    number: 7,
    isDraft: false,
    baseRefName: "stable",
    mergeable: "CONFLICTING",
    author: { __typename: "User" },
    labels: { nodes: [{ name: "bug" }], pageInfo: { hasNextPage: false } },
  };
  const page = (nodes: object[], endCursor: string | null = null) => ({
    repository: {
      url: "https://github.com/o/r",
      pullRequests: { nodes, pageInfo: { hasNextPage: endCursor !== null, endCursor } },
    },
  });

  it("reads all open PR pages with mergeability, without fetching each PR separately", async () => {
    const graphql = vi
      .fn()
      .mockResolvedValueOnce(page([pull, { ...pull, number: 8, isDraft: true, author: { __typename: "Bot" } }], "next"))
      .mockResolvedValueOnce(page([{ ...pull, number: 9, author: null, mergeable: "UNKNOWN" }]));
    const pulls = await github({ graphql }).openPullRequests();
    expect(graphql).toHaveBeenCalledTimes(2);
    expect(graphql).toHaveBeenNthCalledWith(1, expect.stringMatching(/states: \[OPEN\][\s\S]*mergeable/), {
      owner: "o",
      repo: "r",
      after: null,
    });
    expect(graphql).toHaveBeenNthCalledWith(2, expect.any(String), { owner: "o", repo: "r", after: "next" });
    expect(pulls).toMatchObject([
      {
        number: 7,
        baseRefName: "stable",
        repositoryUrl: "https://github.com/o/r",
        authorIsBot: false,
        labels: ["bug"],
        mergeable: "CONFLICTING",
      },
      { number: 8, isDraft: true, authorIsBot: true },
      { number: 9, mergeable: "UNKNOWN" },
    ]);
  });

  it("checks the full label list when GraphQL truncates it", async () => {
    const graphql = vi
      .fn()
      .mockResolvedValue(page([{ ...pull, labels: { nodes: [], pageInfo: { hasNextPage: true } } }]));
    const get = vi.fn().mockResolvedValue({ data: { labels: [{ name: "needs-rebase" }] } });
    expect(await github({ graphql, rest: { issues: { get } } }).openPullRequests()).toMatchObject([
      { labels: ["needs-rebase"] },
    ]);
    expect(get).toHaveBeenCalledWith({ owner: "o", repo: "r", issue_number: 7 });
  });

  it("aborts the scan if a page fails or the cursor stops advancing", async () => {
    const graphql = vi
      .fn()
      .mockResolvedValueOnce(page([pull], "next"))
      .mockRejectedValueOnce(new Error("read failed"));
    await expect(github({ graphql }).openPullRequests()).rejects.toThrow("read failed");
    graphql.mockResolvedValue(page([pull], "same"));
    await expect(github({ graphql }).openPullRequests()).rejects.toThrow(/cursor/);
  });
});

describe("changedFiles", () => {
  it("includes previous paths of renamed files", async () => {
    const listFiles = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      { filename: "README.md", status: "modified" },
      {
        filename: "src/index.js",
        previous_filename: "dist/index.js",
        status: "renamed",
      },
    ]);

    const octokit = {
      paginate,
      rest: { pulls: { listFiles } },
    } as unknown as ConstructorParameters<typeof OctokitGitHub>[0];

    const reader = new OctokitGitHub(octokit, "owner", "repo");

    expect(await reader.changedFiles(42)).toEqual(["README.md", "src/index.js", "dist/index.js"]);

    expect(paginate).toHaveBeenCalledWith(listFiles, {
      owner: "owner",
      repo: "repo",
      pull_number: 42,
      per_page: 100,
    });
  });
});

describe("findOpenPullRequestByHead", () => {
  it("returns the full PR only when owner:branch and head_sha match", async () => {
    const list = vi.fn().mockResolvedValue({ data: [{ number: 118, head: { sha: "sha-good" } }] });
    const get = vi.fn().mockResolvedValue({
      data: { number: 118, head: { sha: "sha-good", ref: "feat/docs" }, additions: 10, deletions: 2 },
    });
    const reader = github({ rest: { pulls: { list, get } } });

    const found = await reader.findOpenPullRequestByHead("anubrat1606", "feat/docs", "sha-good");
    expect(found).toMatchObject({ number: 118, additions: 10, deletions: 2 });
    expect(list).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      state: "open",
      head: "anubrat1606:feat/docs",
      per_page: 10,
    });
    expect(get).toHaveBeenCalledWith({ owner: "o", repo: "r", pull_number: 118 });
  });

  it("returns null on SHA mismatch or when no open PR matches", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ number: 118, head: { sha: "sha-newer" } }] })
      .mockResolvedValueOnce({ data: [] });
    const get = vi.fn();
    const reader = github({ rest: { pulls: { list, get } } });

    expect(await reader.findOpenPullRequestByHead("anubrat1606", "feat/docs", "sha-old")).toBeNull();
    expect(await reader.findOpenPullRequestByHead("ghost", "gone", "sha-old")).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("returns null if the PR head moved before pulls.get returned", async () => {
    const list = vi.fn().mockResolvedValue({ data: [{ number: 118, head: { sha: "sha-1" } }] });
    const get = vi.fn().mockResolvedValue({ data: { number: 118, head: { sha: "sha-2" } } });
    const reader = github({ rest: { pulls: { list, get } } });

    expect(await reader.findOpenPullRequestByHead("anubrat1606", "feat/docs", "sha-1")).toBeNull();
  });
});

describe("pullRequestReviews", () => {
  it("maps paginated reviews and preserves missing commitId or submittedAt as null", async () => {
    const listReviews = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      {
        user: { login: "alice", type: "User" },
        author_association: "MEMBER",
        state: "APPROVED",
        commit_id: "sha-1",
        submitted_at: "2027-01-02T10:00:00Z",
      },
      {
        user: null,
        author_association: undefined,
        state: "",
        commit_id: undefined,
        submitted_at: undefined,
      },
    ]);
    const reader = github({ paginate, rest: { pulls: { listReviews } } });

    expect(await reader.pullRequestReviews(42)).toEqual([
      {
        author: "alice",
        authorIsBot: false,
        authorAssociation: "MEMBER",
        state: "APPROVED",
        commitId: "sha-1",
        submittedAt: "2027-01-02T10:00:00Z",
      },
      {
        author: "ghost",
        authorIsBot: false,
        authorAssociation: "NONE",
        state: "UNKNOWN",
        commitId: null,
        submittedAt: null,
      },
    ]);
    expect(paginate).toHaveBeenCalledWith(listReviews, {
      owner: "o",
      repo: "r",
      pull_number: 42,
      per_page: 100,
    });
  });
});

describe("commitChecks", () => {
  it("reports missing checks cleanly when no check runs or statuses exist", async () => {
    const listForRef = vi.fn().mockResolvedValue({ data: { total_count: 0, check_runs: [] } });
    const getCombinedStatusForRef = vi.fn().mockResolvedValue({ data: { total_count: 0, statuses: [] } });
    const reader = github({ rest: { checks: { listForRef }, repos: { getCombinedStatusForRef } } });

    expect(await reader.commitChecks("sha-empty")).toEqual({
      checkRuns: [],
      statuses: [],
      totalCount: 0,
      hasPending: false,
      truncated: false,
    });
  });

  it("surfaces pending check runs (in_progress or null conclusion) and pending statuses", async () => {
    const listForRef = vi.fn().mockResolvedValue({
      data: {
        total_count: 2,
        check_runs: [
          { name: "test", status: "completed", conclusion: "success" },
          { name: "lint", status: "in_progress", conclusion: null },
        ],
      },
    });
    const getCombinedStatusForRef = vi.fn().mockResolvedValue({
      data: {
        total_count: 1,
        statuses: [{ context: "ci/build", state: "pending" }],
      },
    });
    const reader = github({ rest: { checks: { listForRef }, repos: { getCombinedStatusForRef } } });

    const res = await reader.commitChecks("sha-pending");
    expect(res.totalCount).toBe(3);
    expect(res.hasPending).toBe(true);
    expect(res.truncated).toBe(false);
    expect(res.checkRuns[1]).toEqual({ name: "lint", status: "in_progress", conclusion: null });
    expect(res.statuses[0]).toEqual({ context: "ci/build", state: "pending" });
  });

  it("marks truncated when check runs or commit statuses are cut off by total_count", async () => {
    const listForRef = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          total_count: 150,
          check_runs: [{ name: "ci", status: "completed", conclusion: "success" }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          total_count: 150,
          check_runs: [],
        },
      });
    const getCombinedStatusForRef = vi.fn().mockResolvedValue({
      data: {
        total_count: 2,
        statuses: [{ context: "ci/external", state: "success" }],
      },
    });
    const reader = github({ rest: { checks: { listForRef }, repos: { getCombinedStatusForRef } } });

    const res = await reader.commitChecks("sha-cutoff");
    expect(res.truncated).toBe(true);
    expect(res.hasPending).toBe(false);
    expect(res.totalCount).toBe(2);
  });
});
