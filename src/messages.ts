// Every user-facing string lives here, so wording stays consistent and can be translated later.

const list = (nums: number[]) => nums.map((n) => `#${n}`).join(", ");

// A branch name can contain shell metacharacters, including single quotes.
const shellQuote = (value: string) => `'${value.replaceAll("'", "'\"'\"'")}'`;

export const messages = {
  missingDefaultBranch: "GitHub did not return the repository's default branch.",
  missingPullCursor: "GitHub did not return a new cursor for the next page of pull requests.",
  conflict: (repositoryUrl: string, baseRefName: string) =>
    [
      "This pull request has merge conflicts. Please rebase your branch on the latest base branch.",
      "",
      "With your pull request branch checked out and your changes committed, run in Bash:",
      "",
      "```bash",
      `git fetch ${shellQuote(repositoryUrl)} ${shellQuote("refs/heads/" + baseRefName)} && git rebase FETCH_HEAD`,
      "```",
      "",
      "If Git stops, resolve the conflicts, stage the resolved files with `git add`, and run `git rebase --continue` until the rebase finishes.",
      "",
      "Once it succeeds, push to your fork (assuming `origin` points to it):",
      "",
      "```bash",
      "git push --force-with-lease origin HEAD",
      "```",
    ].join("\n"),
  assigned: (user: string) =>
    `@${user}, this issue is now assigned to you. Comment \`/release\` if you can't continue, that's completely fine.`,
  released: (user: string) =>
    `@${user}, you've been unassigned. Thanks for letting us know! Someone else can now comment \`/take\`.`,
  alreadyYours: (user: string) => `@${user}, this issue is already assigned to you.`,
  takenBy: (user: string, assignees: string[]) =>
    `@${user}, this issue is already assigned to ${assignees.map((a) => `@${a}`).join(", ")}. Please pick another open issue.`,
  closed: (user: string) => `@${user}, this issue is closed, so it can't be taken.`,
  isPullRequest: (user: string) => `@${user}, \`/take\` works on issues, not pull requests.`,
  blocked: (user: string, labels: string[]) =>
    `@${user}, issues labelled ${labels.map((l) => `\`${l}\``).join(", ")} can't be claimed with \`/take\`.`,
  limit: (user: string, max: number, held: number[]) =>
    `@${user}, you already have ${held.length} open assigned issue${held.length === 1 ? "" : "s"} here (${list(held)}), and the limit is ${max}. ` +
    `Finish one, or comment \`/release\` on it, then try again.`,
  notAssigned: (user: string) => `@${user}, this issue isn't assigned to you, so there's nothing to release.`,
  bothCommands: (user: string) => `@${user}, that comment has both \`/take\` and \`/release\`. Please post just one.`,

  // Pull request checks
  checksHeading: "### RepoHerd checks",
  checksAllPassed: (user: string) =>
    `@${user}, everything looks good. A maintainer will review your pull request soon. Thank you!`,
  checksSomeFailed: (user: string) =>
    `@${user}, thanks for the pull request! Please fix the items marked ❌ below. ` +
    `This comment updates itself when you push or edit the description.`,
  checksStatusPassed: "All RepoHerd checks passed",
  checksStatusFailed: (failed: string[]) => `Failing: ${failed.join(", ")}`,
  linkedIssueFound: (issues: number[]) => `Closes ${list(issues)}.`,
  linkedIssueMissing: () =>
    "No linked issue. Add `Closes #123` (with the real issue number) to the pull request description.",
};
