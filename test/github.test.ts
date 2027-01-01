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
