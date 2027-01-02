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

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

describe("readFile", () => {
  const read = (getContent: object) => github({ rest: { repos: { getContent } } }).readFile("docs/a.md", "main");

  it("returns the decoded text of the file at that ref", async () => {
    const content = Buffer.from("caf\u00e9\n").toString("base64");
    const getContent = vi.fn().mockResolvedValue({ data: { type: "file", content } });
    expect(await read(getContent)).toBe("caf\u00e9\n");
    expect(getContent).toHaveBeenCalledWith({ owner: "o", repo: "r", path: "docs/a.md", ref: "main" });
  });

  it("returns null when the file does not exist", async () => {
    expect(await read(vi.fn().mockRejectedValue(httpError(404)))).toBeNull();
  });

  it("throws for a folder", async () => {
    await expect(read(vi.fn().mockResolvedValue({ data: [] }))).rejects.toThrow("docs/a.md on main is not a file");
  });

  it("throws for errors other than a 404", async () => {
    await expect(read(vi.fn().mockRejectedValue(httpError(500)))).rejects.toThrow("HTTP 500");
  });
});

describe("issues", () => {
  it("leaves out pull requests when listing a person's open issues", async () => {
    const listForRepo = vi.fn();
    const paginate = vi.fn().mockResolvedValue([{ number: 1 }, { number: 2, pull_request: {} }, { number: 3 }]);
    const reader = github({ paginate, rest: { issues: { listForRepo } } });
    expect(await reader.openIssuesAssignedTo("ana")).toEqual([1, 3]);
    expect(paginate).toHaveBeenCalledWith(listForRepo, {
      owner: "o",
      repo: "r",
      assignee: "ana",
      state: "open",
      per_page: 100,
    });
  });

  it("leaves out pull requests and unassigned issues when listing assigned issues", async () => {
    const assignees = [{ login: "ana" }, { login: "ben" }];
    const listForRepo = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      { number: 1, assignees },
      { number: 2, assignees, pull_request: {} },
      { number: 3, assignees: [] },
      { number: 4, assignees: null },
    ]);
    const reader = github({ paginate, rest: { issues: { listForRepo } } });
    expect(await reader.openAssignedIssues()).toEqual([{ number: 1, assignees: ["ana", "ben"] }]);
    expect(paginate).toHaveBeenCalledWith(listForRepo, { owner: "o", repo: "r", state: "open", per_page: 100 });
  });

  it("keeps only assignments and comments from the timeline, and tells bots from people", async () => {
    const bot = { login: "helper[bot]", type: "Bot" };
    const ana = { login: "ana", type: "User" };
    const created_at = "2027-01-01T00:00:00Z";
    const listEventsForTimeline = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      { event: "labeled", actor: bot, created_at },
      { event: "assigned", actor: bot, assignee: ana, created_at },
      { event: "assigned", actor: bot, assignee: null, created_at },
      { event: "unassigned", actor: bot, assignee: ana, created_at },
      { event: "commented", user: ana, body: "On it", created_at },
      { event: "commented", user: bot, body: "Reminder", created_at },
    ]);
    const reader = github({ paginate, rest: { issues: { listEventsForTimeline } } });
    expect(await reader.issueTimeline(5)).toEqual([
      { kind: "assigned", assignee: "ana", actorIsBot: true, createdAt: created_at },
      { kind: "commented", author: "ana", authorIsBot: false, body: "On it", createdAt: created_at },
      { kind: "commented", author: "helper[bot]", authorIsBot: true, body: "Reminder", createdAt: created_at },
    ]);
    expect(paginate).toHaveBeenCalledWith(listEventsForTimeline, {
      owner: "o",
      repo: "r",
      issue_number: 5,
      per_page: 100,
    });
  });
});

describe("links between issues and pull requests", () => {
  it("leaves out linked issues from other repositories and ignores case in names", async () => {
    const nodes = [
      { number: 1, repository: { nameWithOwner: "o/r" } },
      { number: 2, repository: { nameWithOwner: "O/R" } },
      { number: 3, repository: { nameWithOwner: "o/other" } },
      { number: 4, repository: { nameWithOwner: "someone/r" } },
    ];
    const graphql = vi.fn().mockResolvedValue({ repository: { pullRequest: { closingIssuesReferences: { nodes } } } });
    expect(await github({ graphql }).linkedIssues(9)).toEqual([1, 2]);
    expect(graphql).toHaveBeenCalledWith(expect.any(String), { owner: "o", repo: "r", pr: 9 });
  });

  it("leaves out closing pull requests from other repositories and names deleted authors ghost", async () => {
    const nodes = [
      { number: 1, author: { login: "ana" }, repository: { nameWithOwner: "O/r" } },
      { number: 2, author: null, repository: { nameWithOwner: "o/r" } },
      { number: 3, author: { login: "ben" }, repository: { nameWithOwner: "ben/r" } },
    ];
    const graphql = vi.fn().mockResolvedValue({ repository: { issue: { closedByPullRequestsReferences: { nodes } } } });
    expect(await github({ graphql }).openPullRequestsClosing(5)).toEqual([
      { number: 1, author: "ana" },
      { number: 2, author: "ghost" },
    ]);
    expect(graphql).toHaveBeenCalledWith(expect.stringContaining("includeClosedPrs: false"), {
      owner: "o",
      repo: "r",
      issue: 5,
    });
  });
});

describe("pull requests", () => {
  it("finds a person's open pull requests without caring about case", async () => {
    const list = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      { number: 1, user: { login: "Ana" } },
      { number: 2, user: { login: "ben" } },
      { number: 3, user: null },
    ]);
    expect(await github({ paginate, rest: { pulls: { list } } }).openPullRequestsBy("aNA")).toEqual([1]);
    expect(paginate).toHaveBeenCalledWith(list, { owner: "o", repo: "r", state: "open", per_page: 100 });
  });

  it("searches this repository for a person's merged pull requests", async () => {
    const issuesAndPullRequests = vi.fn().mockResolvedValue({ data: { items: [{ number: 4 }, { number: 6 }] } });
    expect(await github({ rest: { search: { issuesAndPullRequests } } }).mergedPullRequestsBy("ana")).toEqual([4, 6]);
    expect(issuesAndPullRequests).toHaveBeenCalledWith({ q: "repo:o/r is:pr is:merged author:ana", per_page: 2 });
  });

  it("marks commits with more than one parent as merges", async () => {
    const listCommits = vi.fn();
    const paginate = vi.fn().mockResolvedValue([
      { sha: "a", commit: { message: "feat: one" }, parents: [{}] },
      { sha: "b", commit: { message: "Merge main" }, parents: [{}, {}] },
    ]);
    expect(await github({ paginate, rest: { pulls: { listCommits } } }).pullRequestCommits(9)).toEqual([
      { sha: "a", message: "feat: one", isMerge: false },
      { sha: "b", message: "Merge main", isMerge: true },
    ]);
    expect(paginate).toHaveBeenCalledWith(listCommits, { owner: "o", repo: "r", pull_number: 9, per_page: 100 });
  });

  it("counts the changed lines of each file", async () => {
    const listFiles = vi.fn();
    const paginate = vi.fn().mockResolvedValue([{ filename: "a.ts", additions: 2, deletions: 3, changes: 5 }]);
    const reader = github({ paginate, rest: { pulls: { listFiles } } });
    expect(await reader.fileChanges(9)).toEqual([{ path: "a.ts", lines: 5 }]);
    expect(paginate).toHaveBeenCalledWith(listFiles, { owner: "o", repo: "r", pull_number: 9, per_page: 100 });
  });
});

describe("findBotComment", () => {
  const marker = "<!-- repoherd -->";
  const pasted = { id: 1, user: { type: "User" }, body: `I pasted ${marker}` };
  const otherBot = { id: 2, user: { type: "Bot" }, body: "No marker here" };

  it("returns the bot's comment, not one from a person who pasted the marker", async () => {
    const listComments = vi.fn();
    const own = { id: 3, user: { type: "Bot" }, body: `Checks passed ${marker}` };
    const paginate = vi.fn().mockResolvedValue([pasted, otherBot, own]);
    expect(await github({ paginate, rest: { issues: { listComments } } }).findBotComment(5, marker)).toBe(3);
    expect(paginate).toHaveBeenCalledWith(listComments, { owner: "o", repo: "r", issue_number: 5, per_page: 100 });
  });

  it("returns null when no bot comment has the marker", async () => {
    const paginate = vi.fn().mockResolvedValue([pasted, otherBot]);
    expect(await github({ paginate, rest: { issues: {} } }).findBotComment(5, marker)).toBeNull();
  });
});

describe("removeLabel", () => {
  const remove = (removeLabel: object) => github({ rest: { issues: { removeLabel } } }).removeLabel(5, "bug");

  it("ignores a label that is already gone", async () => {
    const removeLabel = vi.fn().mockRejectedValue(httpError(404));
    await expect(remove(removeLabel)).resolves.toBeUndefined();
    expect(removeLabel).toHaveBeenCalledWith({ owner: "o", repo: "r", issue_number: 5, name: "bug" });
  });

  it("throws for errors other than a 404", async () => {
    await expect(remove(vi.fn().mockRejectedValue(httpError(403)))).rejects.toThrow("HTTP 403");
  });
});

describe("setStatus", () => {
  it("shortens the description to GitHub's limit of 140 characters", async () => {
    const createCommitStatus = vi.fn();
    const writer = github({ rest: { repos: { createCommitStatus } } });
    await writer.setStatus("abc", "failure", "a".repeat(140) + "b", "repoherd");
    expect(createCommitStatus).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      sha: "abc",
      state: "failure",
      context: "repoherd",
      description: "a".repeat(140),
    });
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

    await expect(reader.changedFiles(42, 2)).resolves.toHaveLength(3);
    await expect(reader.changedFiles(42, 3)).rejects.toThrow("complete list");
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
