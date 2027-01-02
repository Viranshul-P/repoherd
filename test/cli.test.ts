import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse } from "yaml";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { PRESET_NAMES } from "../src/presets/index.js";

// These tests start many processes, which is slow on Windows runners.
vi.setConfig({ testTimeout: 30_000 });

const cli = resolve("bin/repoherd.mjs");
const tmp = mkdtempSync(join(tmpdir(), "repoherd-"));
const remote = join(tmp, "remote");
const local = join(tmp, "local");

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, stdio: "pipe" });
const runIn = (cwd: string, ...args: string[]) =>
  spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
const run = (...args: string[]) => runIn(local, ...args);

// A real local "GitHub" with pull request 7, and a maintainer whose repository has a post-checkout hook.
beforeAll(() => {
  mkdirSync(remote);
  git(remote, "init", "-b", "main");
  writeFileSync(join(remote, "file.txt"), "main");
  git(remote, "add", ".");
  git(remote, "commit", "-m", "main");
  git(remote, "checkout", "--detach");
  writeFileSync(join(remote, "file.txt"), "from the PR");
  git(remote, "add", ".");
  git(remote, "commit", "-m", "pr");
  git(remote, "update-ref", "refs/pull/7/head", "HEAD");
  git(remote, "checkout", "--force", "main");
  git(tmp, "clone", remote, "local");
  git(local, "remote", "set-url", "origin", "https://github.com/owner/repo.git");
  git(local, "config", `url.file://${remote}.insteadOf`, "https://github.com/owner/repo.git");
  writeFileSync(join(local, ".git/hooks/post-checkout"), "#!/bin/sh\ntouch hook-ran\n", { mode: 0o755 });
});
afterEach(() => {
  const folder = `${local}-pr-7`;
  if (existsSync(folder)) git(local, "worktree", "remove", "--force", folder);
  git(local, "config", "--replace-all", "remote.origin.url", "https://github.com/owner/repo.git");
  git(local, "config", "--replace-all", `url.file://${remote}.insteadOf`, "https://github.com/owner/repo.git");
  const otherFolder = `${local}-pr-8`;
  if (existsSync(otherFolder)) rmSync(otherFolder, { recursive: true, force: true });
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("repoherd review", () => {
  it("opens the pull request in its own folder, runs no hooks and leaves your work alone", () => {
    writeFileSync(join(local, "file.txt"), "my unsaved work");
    const result = run("review", "7");
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(readFileSync(`${local}-pr-7/file.txt`, "utf8")).toBe("from the PR");
    expect(readFileSync(join(local, "file.txt"), "utf8")).toBe("my unsaved work");
    expect(existsSync(`${local}-pr-7/hook-ran`)).toBe(false);
    expect(result.stdout).toContain("When you're done: repoherd clean 7");
  });

  it("accepts a pull request number with a leading hash", () => {
    const result = run("review", "#7");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pull request #7 is ready");
  });

  it("accepts a pull request URL for this repository, including a files suffix", () => {
    const result = run("review", "https://github.com/OWNER/REPO/pull/7/files");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pull request #7 is ready");
  });

  it("accepts GitHub remotes with a username", () => {
    git(local, "config", "--replace-all", "remote.origin.url", "https://name@github.com/owner/repo.git");
    git(
      local,
      "config",
      "--replace-all",
      "url.file://" + remote + ".insteadOf",
      "https://name@github.com/owner/repo.git",
    );
    const result = run("review", "https://github.com/owner/repo/pull/7");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pull request #7 is ready");
  });

  it("never includes remote credentials in a repository mismatch error", () => {
    git(local, "config", "--replace-all", "remote.origin.url", "https://name:secret-token@github.com/owner/repo.git");
    git(
      local,
      "config",
      "--replace-all",
      "url.file://" + remote + ".insteadOf",
      "https://name:secret-token@github.com/owner/repo.git",
    );
    const result = run("review", "https://github.com/another/repo/pull/7");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('remote "origin" is owner/repo');
    expect(result.stderr).not.toContain("secret-token");
    expect(result.stderr).not.toContain("name:secret-token");
  });

  it("keeps numeric pull requests compatible with a relative path remote", () => {
    git(local, "config", "--replace-all", "remote.origin.url", "../remote");
    const result = run("review", "7");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pull request #7 is ready");
  });

  it("matches GitHub pull request URLs against an SSH remote", () => {
    git(local, "remote", "set-url", "origin", "git@github.com:owner/repo.git");
    git(local, "config", `url.file://${remote}.insteadOf`, "git@github.com:owner/repo.git");
    const result = run("review", "https://github.com/owner/repo/pull/7");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Pull request #7 is ready");
  });

  it("refuses a pull request URL for another repository before fetching", () => {
    const result = run("review", "https://github.com/another/repo/pull/7");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pull request belongs to another/repo");
    expect(existsSync(`${local}-pr-7`)).toBe(false);
  });

  it("refuses when the folder already exists", () => {
    mkdirSync(`${local}-pr-8`);
    const result = run("review", "8");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("already exists");
  });

  it("explains a pull request that does not exist", () => {
    const result = run("review", "999");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("refs/pull/999/head");
    expect(existsSync(`${local}-pr-999`)).toBe(false);
  });

  it("shows the usage for anything it doesn't understand", () => {
    for (const args of [
      [],
      ["unknown"],
      ["review"],
      ["review", "0"],
      ["review", "--force"],
      ["clean"],
      ["clean", "0"],
      ["clean", "#0"],
      ["clean", "https://github.com/owner/repo/issues/7"],
      ["clean", "https://example.com/owner/repo/pull/7"],
      ["clean", "../../7"],
      ["clean", "7", "x"],
      ["init", "swoc", "extra"],
      ["review", "7", "origin", "x"],
      ["review", "12abc"],
      ["review", "https://github.com/owner/repo/issues/7"],
      ["--help", "extra"],
      ["--version", "extra"],
    ]) {
      const result = run(...args);
      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Usage:");
    }
  });
});

describe("repoherd help and version", () => {
  it.each(["--help", "-h", "help"])("prints usage to stdout and exits 0 for %s", (flag) => {
    const result = run(flag);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Usage:");
    expect(result.stdout).toContain("repoherd clean <number | #number | GitHub pull request URL>");
  });

  it("prints the package.json version to stdout and exits 0 for --version", () => {
    const { version } = JSON.parse(readFileSync(resolve("package.json"), "utf8"));
    const result = run("--version");
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe(version);
  });
});

describe("repoherd init", () => {
  const workflow = ".github/workflows/repoherd.yml";
  const config = ".github/repoherd.yml";
  const newRepo = (name: string) => {
    const dir = join(tmp, name);
    mkdirSync(join(dir, "sub"), { recursive: true });
    git(dir, "init");
    return dir;
  };

  it("keeps the CLI preset names in sync with the application", () => {
    const result = run("help");
    expect(result.status).toBe(0);
    const cliSource = readFileSync(cli, "utf8");
    const match = cliSource.match(/const PRESET_NAMES = (\[[^\]]+\])/);
    if (!match?.[1]) throw new Error("CLI preset names not found");
    expect(JSON.parse(match[1])).toEqual(PRESET_NAMES);
  });

  it("writes the README's workflow and a shadow mode config, even from a subfolder", () => {
    const dir = newRepo("fresh");
    expect(runIn(join(dir, "sub"), "init").status).toBe(0);
    const text = readFileSync(join(dir, workflow), "utf8");
    expect(readFileSync("README.md", "utf8")).toContain("```yaml\n" + text + "```");
    expect(parse(text).jobs.repoherd.steps[0].uses).toBe("Viranshul-P/repoherd@v0");
    const configText = readFileSync(join(dir, config), "utf8");
    expect(configText.split("\n")[0]).toBe(
      "# yaml-language-server: $schema=https://raw.githubusercontent.com/Viranshul-P/repoherd/main/schema.json",
    );
    expect(parseConfig(configText)).toEqual(parseConfig(null));
  });

  it("writes a named preset while keeping mode shadow", () => {
    const dir = newRepo("swoc");
    expect(runIn(dir, "init", "swoc").status).toBe(0);
    const configText = readFileSync(join(dir, config), "utf8");
    expect(configText).toContain("program: swoc");
    expect(configText).toContain("mode: shadow");
    expect(parseConfig(configText).program).toBe("swoc");
    expect(parseConfig(configText).mode).toBe("shadow");
  });

  it("refuses an unknown preset before changing anything", () => {
    const dir = newRepo("unknown-preset");
    const result = runIn(dir, "init", "unknown");
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('unknown preset "unknown"');
    expect(result.stderr).toContain("swoc");
    expect(existsSync(join(dir, ".github"))).toBe(false);
  });

  it("refuses an empty preset before changing anything", () => {
    const dir = newRepo("empty-preset");
    const result = runIn(dir, "init", "");
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('unknown preset ""');
    expect(result.stderr).toContain("swoc");
    expect(existsSync(join(dir, ".github"))).toBe(false);
  });

  it("never changes a file that is already there", () => {
    const dir = newRepo("existing");
    mkdirSync(join(dir, ".github/workflows"), { recursive: true });
    const workflowSentinel = "name: keep-my-workflow\n";
    const configSentinel = "mode: active\n";
    writeFileSync(join(dir, workflow), workflowSentinel);
    writeFileSync(join(dir, config), configSentinel);
    const result = runIn(dir, "init", "swoc");
    expect(result.stdout).toContain(`Kept your existing ${workflow}`);
    expect(result.stdout).toContain(`Kept your existing ${config}`);
    expect(readFileSync(join(dir, workflow), "utf8")).toBe(workflowSentinel);
    expect(readFileSync(join(dir, config), "utf8")).toBe(configSentinel);
  });

  it("refuses outside a git repository", () => {
    const dir = join(tmp, "no-git");
    mkdirSync(dir);
    const result = runIn(dir, "init");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("not a git repository");
    expect(existsSync(join(dir, ".github"))).toBe(false);
  });
});

describe("repoherd clean", () => {
  it.each(["7", "#7", "https://github.com/OWNER/REPO/pull/7/files"])(
    "removes the pull request folder using %s",
    (input) => {
      const folder = `${local}-pr-7`;
      if (!existsSync(folder)) {
        expect(run("review", "7").status).toBe(0);
      }
      const result = run("clean", input);
      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(result.stdout).toMatch(/^Removed .*local-pr-7$/m);
      expect(existsSync(folder)).toBe(false);
    },
  );

  it("refuses a different repository URL and preserves the existing folder without leaking credentials", () => {
    expect(run("review", "7").status).toBe(0);
    const folder = `${local}-pr-7`;
    git(local, "config", "--replace-all", "remote.origin.url", "https://name:secret-token@github.com/owner/repo.git");
    const result = run("clean", "https://github.com/another/repo/pull/7");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('pull request belongs to another/repo, but remote "origin" is owner/repo');
    expect(result.stderr).not.toContain("secret-token");
    expect(readFileSync(join(folder, "file.txt"), "utf8")).toBe("from the PR");
  });

  it("explains when there is nothing to remove", () => {
    const result = run("clean", "999");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("No folder to remove");
    expect(existsSync(`${local}-pr-999`)).toBe(false);
  });

  it.each(["7", "#7", "https://github.com/owner/repo/pull/7"])(
    "refuses to remove unsaved changes using %s",
    (input) => {
      expect(run("review", "7").status).toBe(0);
      const folder = `${local}-pr-7`;
      writeFileSync(join(folder, "file.txt"), "unsaved change");

      const result = run("clean", input);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("modified or untracked files");
      expect(existsSync(folder)).toBe(true);
    },
  );
});
