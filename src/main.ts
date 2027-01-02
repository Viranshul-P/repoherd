import * as core from "@actions/core";
import * as github from "@actions/github";
import { loadConfig } from "./config.js";
import { mapPullRequest, toEvent } from "./context.js";
import { runChecks } from "./features/checks.js";
import { runClaims } from "./features/claims.js";
import { runNeedsInfo } from "./features/needs-info.js";
import { runKindLabels } from "./features/kind-labels.js";
import { runConflicts } from "./features/conflicts.js";
import { runPrSize } from "./features/pr-size.js";
import { runThanks } from "./features/thanks.js";
import { runReviewers } from "./features/reviewers.js";
import { runPathLabels } from "./features/path-labels.js";
import { runStaleClaims } from "./features/stale-claims.js";
import { reportFeatureRun, runFeatures } from "./feature-runner.js";
import { OctokitGitHub } from "./github.js";

async function main(): Promise<void> {
  const token = core.getInput("github-token", { required: true });
  const configPath = core.getInput("config-path") || ".github/repoherd.yml";

  const rawEvent = toEvent(github.context);
  if (rawEvent.kind === "unsupported") {
    core.info(`repoherd: nothing to do for ${rawEvent.name}.`);
    return;
  }

  const gh = new OctokitGitHub(github.getOctokit(token), rawEvent.owner, rawEvent.repo);
  let event = rawEvent;
  if (rawEvent.kind === "workflow_run") {
    const pr = await gh.findOpenPullRequestByHead(rawEvent.headOwner, rawEvent.headBranch, rawEvent.headSha);
    if (!pr) {
      core.info(
        `repoherd: no open pull request matching ${rawEvent.headOwner}:${rawEvent.headBranch} at ${rawEvent.headSha}.`,
      );
      return;
    }
    event = mapPullRequest(
      { owner: rawEvent.owner, repo: rawEvent.repo, defaultBranch: rawEvent.defaultBranch },
      "synchronize",
      pr,
    );
  }
  const config = await loadConfig(event, configPath, gh);
  core.info(`repoherd: mode=${config.mode}, event=${event.kind}`);
  if (config.mode === "off") return;

  const result = await runFeatures(
    [
      { name: "claims", plan: () => runClaims(event, config, gh) },
      { name: "checks", plan: () => runChecks(event, config, gh, configPath) },
      { name: "pr-size", plan: () => runPrSize(event, config, gh) },
      { name: "needs-info", plan: () => runNeedsInfo(event, config, gh) },
      { name: "thanks", plan: () => runThanks(event, config, gh) },
      { name: "kind-labels", plan: () => runKindLabels(event, config, gh) },
      { name: "path-labels", plan: () => runPathLabels(event, config, gh) },
      { name: "conflicts", plan: () => runConflicts(event, config, gh) },
      { name: "stale-claims", plan: () => runStaleClaims(event, config, gh) },
      // Last: GitHub can reject reviewers who lack repository access.
      { name: "reviewers", plan: () => runReviewers(event, config, gh) },
    ],
    config.mode,
    gh,
  );
  await reportFeatureRun(
    result,
    async (lines) => {
      lines.forEach((line) => core.info(line));
      await core.summary
        .addHeading(config.mode === "shadow" ? "RepoHerd (shadow mode: nothing was changed)" : "RepoHerd")
        .addList(lines)
        .write();
    },
    core.setFailed,
  );
}

main().catch((e) => core.setFailed(e instanceof Error ? e.message : String(e)));
