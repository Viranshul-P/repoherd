import { describe, expect, it, vi } from "vitest";
import { OctokitGitHub } from "../src/github.js";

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
