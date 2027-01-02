// Every user-facing string lives here, so wording stays consistent and can be translated later.

/** Text from a pull request as inline code that can't break out of the summary table. */
const code = (text: string) => `\`${text.replace(/[`|\s]+/g, " ")}\``;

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
  help: () => "Use `/take` to claim this issue or `/release` to give it back. Put one command on its own line.",
  assigned: (user: string, welcomeMessage?: string) =>
    `@${user}, this issue is now assigned to you. Comment \`/release\` if you can't continue, that's completely fine.` +
    (welcomeMessage ? `\n\n${welcomeMessage}` : ""),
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
  staleReminder: (user: string, remindDays: number, releaseDays: number) => {
    const base =
      `@${user}, checking in — there hasn't been an update or linked pull request on this issue in ${remindDays} day${remindDays === 1 ? "" : "s"}. ` +
      `Are you still working on it? Reply here to keep it, or comment \`/release\` if you can't continue.`;
    if (releaseDays === 0) return base;
    const grace = releaseDays - remindDays;
    return `${base} Without an update, it will be released automatically in ${grace} day${grace === 1 ? "" : "s"}.`;
  },
  staleReleased: (user: string, releaseDays: number) =>
    `@${user}, since there hasn't been an update after the reminder (${releaseDays} day${releaseDays === 1 ? "" : "s"} total), ` +
    `you've been unassigned so someone else can comment \`/take\`. Still working on it? Feel free to re-claim anytime.`,

  thanksFirstMerge: (user: string) =>
    `@${user}, your first pull request here is merged. Thank you, and welcome! We hope to see you again.`,

  needsInfo: () =>
    "Thanks for opening this issue! There isn't much to go on yet. Could you edit the description to say " +
    "what happened, what you expected, and how to reproduce it? The `needs-info` label comes off once you do.",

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
  checksStatusSkippedLabel: "Not checked: skipped by a maintainer",
  checksSkippedLabel: "A maintainer skipped the RepoHerd checks using the configured label.",
  checksStatusFailed: (failed: string[]) => `Failing: ${failed.join(", ")}`,
  conventionalTitleOk: () => "The title follows Conventional Commits.",
  conventionalTitleInvalid: (prefix: string, subject: string) => {
    const example = `${prefix}: ${subject || "describe the change"}`;
    return `Use a Conventional Commits title with a type and a subject. For example, ${code(example)}`;
  },
  allSignedOff: () => "All non-merge commits are signed off.",
  missingSignOff: (ids: string[]) =>
    `Missing sign-off on ${ids.join(", ")}. Use \`git rebase --signoff\` to add a \`Signed-off-by: Name <email>\` line to each commit.`,
  openPrCount: (count: number, max: number) => `Open pull requests: ${count} of ${max} allowed.`,
  tooManyOpenPrs: (numbers: number[], max: number) =>
    `Your open pull requests (${list(numbers)}) exceed the limit of ${max}. Please finish one first.`,
  titleLengthOk: () => "Title looks good.",
  workInProgress:
    "This pull request is marked as work in progress. Remove it from the title when it is ready for review, or change the pull request to a draft while you finish it.",
  titleTooShort: (min: number) =>
    `Please describe the change in a title of at least ${min} character${min === 1 ? "" : "s"}.`,
  linkedIssueFound: (issues: number[]) => `Closes ${list(issues)}.`,
  linkedIssueMissing: () =>
    "No linked issue. Add `Closes #123` (with the real issue number) to the pull request description.",
  sourceBranchOk: () => "Source branch looks good.",
  sourceBranchBlocked: (branch: string) =>
    `Please don't open pull requests from your fork's \`${branch}\` branch. ` +
    "Move your changes to a new branch (`git checkout -b my-change`), push it, and open a new pull request.",
  duplicatePrNone: () => "No other open pull request closes the same issue.",
  duplicatePrFound: (others: { number: number; author: string }[]) =>
    `Already being worked on in ${others.map((o) => `#${o.number} by @${o.author}`).join(", ")}. ` +
    `Talk to each other in the linked issue and agree on one pull request, then close the other.`,
  authorAssignedNoIssues: () => "No linked issues to check.",
  authorAssignedOk: (issues: number[]) => `The author is assigned to ${list(issues)}.`,
  authorAssignedMissing: (issues: number[]) =>
    `The author is not assigned to ${list(issues)}. Comment \`/take\` on each issue first, or ask the current assignee.`,
  templateFilledOk: () => "All required pull request template sections are filled.",
  templateSectionsMissing: (sections: string[]) =>
    `Add content to these missing or empty sections in the pull request description: ${sections.map((section) => `\`${section}\``).join(", ")}.`,
  maxChangedLinesOk: (changed: number, max: number) => `${changed} changed lines (limit: ${max}).`,
  maxChangedLinesTooMany: (changed: number, max: number) =>
    `This pull request changes ${changed} lines, over the limit of ${max}. Please split it into smaller pull requests.`,
  targetBranchOk: (branch: string) => `Targets \`${branch}\`.`,
  targetBranchWrong: (allowed: string[]) =>
    `Target branch must be ${allowed.map((b) => `\`${b}\``).join(", ")}. Click Edit next to the title, then choose the base branch.`,
  restrictedPathsExempt: () => "This check only applies to first-time contributors.",
  restrictedPathsOk: () => "No restricted files changed.",
  incompletePaths: () =>
    "Could not verify the complete list of changed files. Ask a maintainer to review this pull request.",
  restrictedPathsFound: (files: string[]) => {
    const shown = files.slice(0, 5).map(code).join(", ");
    const remaining = files.length > 5 ? ` and ${files.length - 5} more` : "";
    return `Restricted files changed: ${shown}${remaining}. Remove those changes or ask a maintainer for help.`;
  },
  blockedFilesOk: () => "No blocked files changed.",
  blockedFilesFound: (files: string[]) => {
    const shown = files.slice(0, 5).map(code).join(", ");
    const remaining = files.length > 5 ? ` and ${files.length - 5} more` : "";
    return `Blocked files changed: ${shown}${remaining}. To undo a change, run \`git checkout <base branch> -- <file>\`, or delete the file if it is new. Then commit and push.`;
  },
  configNotChanged: () => "Config not changed.",
  configValid: () => "New config is valid.",
  configInvalid: (reason: string) => `Invalid config: ${code(reason)}`,
};
