# Roadmap

## Our goal

**Any maintainer should be able to put the repetitive work of their repository on autopilot, by their own rules.**

You keep the decisions. RepoHerd does the chores.

## The jobs

Each job grows step by step. Pick any open issue, in any order.

### 1. Issues

Who is working on what?

- ✅ Claim with `/take`, give back with `/release`, limit per person, other words for both, `/help`, hints, welcome message, required labels
- ✅ Maintainers can release someone else's claim with `/release @user`
- ✅ Ask for details on empty issues, remind people about stale claims and free them

### 2. Pull request checks

Does the pull request follow the project's rules?

- ✅ One summary comment and one status
- ✅ Checks for: linked issue, title length, assigned author, filled template, duplicates, open pull requests per person, size, sign-off, blocked files, source and target branch, conventional title, work in progress, valid config, protected paths for newcomers
- ✅ A second setup that needs no change to your Actions policy
- 🟢 Easy: description length ([#3](https://github.com/Viranshul-P/repoherd/issues/3))
- 🟡 Medium: overrule a red check with a label ([#152](https://github.com/Viranshul-P/repoherd/issues/152))

### 3. Reviews

Help the maintainer review faster.

- ✅ Size labels with your own limits and ignored files, labels by changed files and by kind of change, and asking reviewers in turn
- ✅ Opening a pull request in its own worktree, by number or link, and cleaning it up
- 🟢 Easy: one path rule everywhere ([#147](https://github.com/Viranshul-P/repoherd/issues/147)), a guide for adding an AI reviewer safely in your own workflow ([#145](https://github.com/Viranshul-P/repoherd/issues/145))

### 4. Branches

Keep pull requests ready to merge.

- ✅ Spot conflicts and explain the rebase
- 🔴 Hard: update a branch with `/update` ([#43](https://github.com/Viranshul-P/repoherd/issues/43))

### 5. Tests

Make failed tests less painful.

- 🔴 Hard: explain what failed ([#44](https://github.com/Viranshul-P/repoherd/issues/44)), re-run flaky tests with `/retest` ([#45](https://github.com/Viranshul-P/repoherd/issues/45))

### 6. Merging

Merge what is safe, and leave the rest to a human.

- ✅ Thank first-time contributors
- 🔴 Hard: show what could be merged by your own rules, without merging anything ([#46](https://github.com/Viranshul-P/repoherd/issues/46))

### 7. Housekeeping

Keep the repository tidy.

- 🔴 Hard: remind quiet pull requests ([#48](https://github.com/Viranshul-P/repoherd/issues/48)), weekly summary ([#49](https://github.com/Viranshul-P/repoherd/issues/49))

### Also: setup and contribution programs

- ✅ One-command install with `repoherd init`, autocomplete in editors, example configs
- ✅ Tests on Linux, Windows and macOS
- Easier setup: docs site ([#16](https://github.com/Viranshul-P/repoherd/issues/16)), settings for your program in one command ([#150](https://github.com/Viranshul-P/repoherd/issues/150))
- ✅ One failing feature doesn't stop the others
- Safer changes: test the finished program from start to finish ([#146](https://github.com/Viranshul-P/repoherd/issues/146))
- Programs such as Social Winter of Code: ✅ ready-made settings for SWoC, copy labels on merge ([#22](https://github.com/Viranshul-P/repoherd/issues/22)), setup guide ([#7](https://github.com/Viranshul-P/repoherd/issues/7))

## What comes first

1. **Now:** more checks, more issue commands, easier setup.
2. **Next:** branches and tests.
3. **Later:** merging by rules, a dashboard for all your repositories.

This is a plan, not a promise. If you want to build something from "Later" today, tell us.

## Bring your own goal

Is there a chore you're tired of? You don't have to wait for it to appear here.

1. Post it in [Ideas](https://github.com/Viranshul-P/repoherd/discussions/categories/ideas): what do you do by hand today, and what should happen instead?
2. We agree on the smallest useful version.
3. It becomes an issue, and you get the first chance to build it.

## Rules we won't break

1. Nothing changes until the maintainer turns it on.
2. Rules come only from the default branch.
3. Code from a pull request never runs with write access.
4. Text in issues and pull requests is never treated as an order.
5. A human always has the last word.
6. Everything works without AI.
