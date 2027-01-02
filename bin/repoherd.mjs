#!/usr/bin/env node
// RepoHerd on your own machine. Plain JavaScript with no dependencies, so npx can run it directly.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const USAGE = `Usage:

  repoherd init [swoc]
      Adds RepoHerd to the repository you are in: a workflow file and a config file.
      Optionally choose a contribution-program preset.
      Existing files are never changed.

  repoherd review <number | #number | GitHub pull request URL> [remote]
      Opens a pull request in its own folder (a git worktree), next to your repository.
      Your current branch and unsaved work stay untouched. The URL must match the selected remote. The default remote is "origin".

  repoherd clean <number | #number | GitHub pull request URL>
      Removes the folder created by "repoherd review" using git worktree remove.
      Refuses if there are unsaved changes. The URL must match the "origin" remote.

  repoherd --help | -h | help
      Shows this help message.

  repoherd --version
      Prints the RepoHerd version.`;

// The README shows the same workflow; a test keeps the two equal.
const WORKFLOW = `name: repoherd
on:
  issues:
    types: [opened, edited]
  issue_comment:
    types: [created]
  pull_request_target:
    types: [opened, edited, synchronize, reopened, ready_for_review, closed]

permissions:
  contents: read
  issues: write
  pull-requests: write
  statuses: write

concurrency:
  group: repoherd-\${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: false

jobs:
  repoherd:
    runs-on: ubuntu-latest
    steps:
      - uses: Viranshul-P/repoherd@v0
`;

const CONFIG = `# yaml-language-server: $schema=https://raw.githubusercontent.com/Viranshul-P/repoherd/main/schema.json
# RepoHerd settings. All options: https://github.com/Viranshul-P/repoherd/blob/main/docs/configuration.md

# shadow: only report what RepoHerd would do. Change it to "active" when you're happy with the reports.
mode: shadow
`;

const PRESET_NAMES = ["swoc"];

// Hooks are off: your own post-checkout hook (say, one that runs "npm install") would run the pull request's code.
const git = (...args) =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

function init(preset) {
  if (preset !== undefined && !PRESET_NAMES.includes(preset)) {
    throw new Error(`unknown preset "${preset}". Supported presets: ${PRESET_NAMES.join(", ")}`);
  }
  const root = git("rev-parse", "--show-toplevel");
  const config = preset ? CONFIG.replace("mode: shadow\n", `program: ${preset}\nmode: shadow\n`) : CONFIG;
  for (const [path, text] of [
    [".github/workflows/repoherd.yml", WORKFLOW],
    [".github/repoherd.yml", config],
  ]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    try {
      writeFileSync(join(root, path), text, { flag: "wx" }); // wx: fail if the file exists
      console.log(`Created ${path}`);
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      console.log(`Kept your existing ${path}`);
    }
  }
  console.log(`
Next steps:
  1. Commit both files to your default branch and push.
  2. Public repository? Allow pull request checks (one setting):
     https://github.com/Viranshul-P/repoherd/blob/main/docs/setup.md#allow-pull-request-checks
  3. Comment /take on an issue, then open the workflow run to see what RepoHerd would do.
  4. Happy with it? Set "mode: active" in .github/repoherd.yml.`);
}

function githubRepository(value) {
  const ssh = value.match(/^(?:git@github\.com:|ssh:\/\/(?:git@)?github\.com\/)([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
  if (ssh) return (ssh[1] + "/" + ssh[2]).toLowerCase();

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.hostname.toLowerCase() !== "github.com" || !["https:", "http:", "ssh:"].includes(url.protocol) || url.port) {
    return null;
  }
  const match = url.pathname.match(/^\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  return match ? (match[1] + "/" + match[2]).toLowerCase() : null;
}

function parsePullRequest(value) {
  if (/^[1-9]\d*$/.test(value) || /^#[1-9]\d*$/.test(value)) {
    return { number: value.replace(/^#/, "") };
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("expected a pull request number, #number, or GitHub pull request URL");
  }
  const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/([1-9]\d*)(?:\/.*)?$/);
  if (
    url.protocol !== "https:" ||
    url.hostname.toLowerCase() !== "github.com" ||
    url.username ||
    url.password ||
    url.port ||
    !match
  ) {
    throw new Error("expected a pull request number, #number, or GitHub pull request URL");
  }
  return {
    number: match[3],
    repository: (match[1] + "/" + match[2]).toLowerCase(),
    repositoryLabel: match[1] + "/" + match[2],
  };
}

function pullRequestNumber(input, remote) {
  const { number: pr, repository, repositoryLabel } = parsePullRequest(input);
  if (repository) {
    // Never include the remote URL in an error: HTTPS remotes may contain credentials.
    const address = git("config", "--get", "remote." + remote + ".url");
    const actual = githubRepository(address);
    if (actual !== repository) {
      throw new Error(
        "pull request belongs to " +
          repositoryLabel +
          ', but remote "' +
          remote +
          '" is ' +
          (actual ?? "not on GitHub"),
      );
    }
  }
  return pr;
}

function review(input, remote) {
  const pr = pullRequestNumber(input, remote);
  const folder = `${git("rev-parse", "--show-toplevel")}-pr-${pr}`;
  if (existsSync(folder)) {
    throw new Error(`${folder} already exists. Remove it first: git worktree remove "${folder}"`);
  }
  git("fetch", "--", remote, `refs/pull/${pr}/head`);
  git("worktree", "add", "--detach", folder, "FETCH_HEAD");
  console.log(`Pull request #${pr} is ready in:
  ${folder}

None of its code has been run. Read the changes before you install or test anything.
When you're done: repoherd clean ${pr}`);
}

function clean(input) {
  const pr = pullRequestNumber(input, "origin");
  const folder = `${git("rev-parse", "--show-toplevel")}-pr-${pr}`;
  if (!existsSync(folder)) {
    throw new Error(`No folder to remove at ${folder}`);
  }
  git("worktree", "remove", folder);
  console.log(`Removed ${folder}`);
}

const [command, ...args] = process.argv.slice(2);
const isHelp = (command === "--help" || command === "-h" || command === "help") && args.length === 0;
const isVersion = command === "--version" && args.length === 0;
const isInit = command === "init" && args.length <= 1;
const prInput = args[0] ?? "";
const isPrInput =
  /^[1-9]\d*$/.test(prInput) ||
  /^#[1-9]\d*$/.test(prInput) ||
  /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/[1-9]\d*(?:\/.*)?(?:\?.*)?(?:#.*)?$/i.test(prInput);
const isReview = command === "review" && isPrInput && args.length <= 2;
const isClean = command === "clean" && isPrInput && args.length === 1;
if (isHelp) {
  console.log(USAGE);
  process.exit(0);
}
if (isVersion) {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  console.log(pkg.version);
  process.exit(0);
}
if (!isInit && !isReview && !isClean) {
  console.error(USAGE);
  process.exit(1);
}
try {
  if (isInit) init(args[0]);
  else if (isReview) review(args[0], args[1] ?? "origin");
  else clean(args[0]);
} catch (e) {
  console.error(`repoherd: ${e.stderr?.trim() || e.message}`);
  process.exit(1);
}
