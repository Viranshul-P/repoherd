// Every user-facing string lives here, so wording stays consistent and can be translated later.

const list = (nums: number[]) => nums.map((n) => `#${n}`).join(", ");

export const messages = {
  help: () => "Use `/take` to claim this issue or `/release` to give it back. Put one command on its own line.",
  assigned: (user: string) =>
    `@${user}, this issue is now assigned to you. Comment \`/release\` if you can't continue, that's completely fine.`,
  released: (user: string) =>
    `@${user}, you've been unassigned. Thanks for letting us know! Someone else can now comment \`/take\`.`,
  alreadyYours: (user: string) => `@${user}, this issue is already assigned to you.`,
  takenBy: (user: string, assignees: string[], owner: string, repo: string) =>
    `@${user}, this issue is already assigned to ${assignees.map((a) => `@${a}`).join(", ")}. ` +
    `[Pick another open issue](https://github.com/${owner}/${repo}/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee).`,
  closed: (user: string) => `@${user}, this issue is closed, so it can't be taken.`,
  isPullRequest: (user: string) => `@${user}, these commands work on issues, not pull requests.`,
  blocked: (user: string, labels: string[]) =>
    `@${user}, issues labelled ${labels.map((l) => `\`${l}\``).join(", ")} can't be claimed with \`/take\`.`,
  requiredLabels: (user: string, labels: string[]) =>
    `@${user}, please pick an open issue with at least one of these labels: ${labels.map((l) => `\`${l}\``).join(", ")}.`,
  limit: (user: string, max: number, held: number[]) =>
    `@${user}, you already have ${held.length} open assigned issue${held.length === 1 ? "" : "s"} here (${list(held)}), and the limit is ${max}. ` +
    `Finish one, or comment \`/release\` on it, then try again.`,
  notAssigned: (user: string) => `@${user}, this issue isn't assigned to you, so there's nothing to release.`,
  bothCommands: (user: string) => `@${user}, that comment has both \`/take\` and \`/release\`. Please post just one.`,
  severalReleases: (user: string) =>
    `@${user}, that comment has more than one \`/release\`. Please post one per comment.`,
  releaseOthersRefused: (user: string) =>
    `@${user}, only maintainers can release someone else's claim. To give back your own, comment \`/release\` without a name.`,
  // In backticks: this person has nothing to do with the issue, so don't notify them.
  targetNotAssigned: (user: string, target: string) =>
    `@${user}, this issue isn't assigned to \`${target}\`, so there's nothing to release.`,
  releasedByMaintainer: (maintainer: string, user: string) =>
    `@${user}, @${maintainer} has unassigned you from this issue so someone else can comment \`/take\`. ` +
    `Still working on it? Just say so here.`,
  commandNotAlone: (user: string, command: string) =>
    `@${user}, \`/${command}\` only works when it is alone on its line.`,

  // Pull request checks
  checksHeading: "### RepoHerd checks",
  checksAllPassed: (user: string) =>
    `@${user}, everything looks good. A maintainer will review your pull request soon. Thank you!`,
  checksSomeFailed: (user: string) =>
    `@${user}, thanks for the pull request! Please fix the items marked ❌ below. ` +
    `This comment updates itself when you push or edit the description.`,
  checksStatusPassed: "All RepoHerd checks passed",
  checksStatusSkippedBot: "Not checked: opened by a bot",
  checksStatusSkippedMaintainer: "Not checked: opened by a maintainer",
  checksStatusFailed: (failed: string[]) => `Failing: ${failed.join(", ")}`,
  titleLengthOk: () => "Title looks good.",
  titleTooShort: (min: number) =>
    `Please describe the change in a title of at least ${min} character${min === 1 ? "" : "s"}.`,
  linkedIssueFound: (issues: number[]) => `Closes ${list(issues)}.`,
  linkedIssueMissing: () =>
    "No linked issue. Add `Closes #123` (with the real issue number) to the pull request description.",
};
