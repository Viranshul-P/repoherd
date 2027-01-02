import * as core from "@actions/core";
import * as github from "@actions/github";
import { execute } from "./actions.js";
import { loadConfig } from "./config.js";
import { mapPullRequest, toEvent } from "./context.js";
import { runChecks } from "./features/checks.js";
import { runClaims } from "./features/claims.js";
import { runNeedsInfo } from "./features/needs-info.js";
import { runConflicts } from "./features/conflicts.js";
import { runKindLabels } from "./features/kind-labels.js";
import { runPrSize } from "./features/pr-size.js";
import { runThanks } from "./features/thanks.js";
import { runReviewers } from "./features/reviewers.js";
import { runPathLabels } from "./features/path-labels.js";
import { runStaleClaims } from "./features/stale-claims.js";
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

  const actions = [
    ...(await runClaims(event, config, gh)),
    ...(await runChecks(event, config, gh, configPath)),
    ...(await runPrSize(event, config, gh)),
    ...(await runNeedsInfo(event, config, gh)),
    ...(await runThanks(event, config, gh)),
    ...(await runKindLabels(event, config, gh)),
    ...(await runPathLabels(event, config, gh)),
    ...(await runConflicts(event, config, gh)),
    ...(await runStaleClaims(event, config, gh)),
    // Last: GitHub errors if a requested reviewer lacks repo access, and execute stops at the first failure.
    ...(await runReviewers(event, config, gh)),
  ];

  await execute(actions, config.mode, gh, async (lines) => {
    lines.forEach((l) => core.info(l));
    await core.summary
      .addHeading(config.mode === "shadow" ? "RepoHerd (shadow mode: nothing was changed)" : "RepoHerd")
      .addList(lines)
      .write();
  });
}

main().catch((e) => core.setFailed(e instanceof Error ? e.message : String(e)));
