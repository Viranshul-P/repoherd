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
- 🟡 Medium: ask for details on empty issues ([#39](https://github.com/Viranshul-P/repoherd/issues/39))
- 🔴 Hard: remind and release stale claims ([#23](https://github.com/Viranshul-P/repoherd/issues/23))

### 2. Pull request checks

Does the pull request follow the project's rules?

- ✅ One summary comment and one status
- ✅ Checks for: linked issue, title length, assigned author, filled template, duplicates, open pull requests per person, size, sign-off, blocked files, source and target branch
- 🟢 Easy: description length ([#3](https://github.com/Viranshul-P/repoherd/issues/3)), conventional title ([#4](https://github.com/Viranshul-P/repoherd/issues/4)), work in progress ([#93](https://github.com/Viranshul-P/repoherd/issues/93))
- 🟡 Medium: valid config ([#15](https://github.com/Viranshul-P/repoherd/issues/15))
- 🔴 Hard: protected paths for newcomers ([#19](https://github.com/Viranshul-P/repoherd/issues/19)), easier setup ([#27](https://github.com/Viranshul-P/repoherd/issues/27))

### 3. Reviews

Help the maintainer review faster.

- ✅ Size labels with your own limits, labels by changed files, and asking reviewers in turn
- ✅ Opening a pull request in its own worktree, by number or link, and cleaning it up
- 🟢 Easy: clean up review folders by link ([#123](https://github.com/Viranshul-P/repoherd/issues/123))
- 🟡 Medium: leave files out of the size ([#99](https://github.com/Viranshul-P/repoherd/issues/99)), label by kind of change ([#126](https://github.com/Viranshul-P/repoherd/issues/126))
- 🔴 Hard: plug in an AI reviewer, always optional ([#47](https://github.com/Viranshul-P/repoherd/issues/47))

### 4. Branches

Keep pull requests ready to merge.

- ✅ Spot conflicts and explain the rebase
- 🔴 Hard: update a branch with `/update` ([#43](https://github.com/Viranshul-P/repoherd/issues/43))

### 5. Tests

Make failed tests less painful.

- 🔴 Hard: explain what failed ([#44](https://github.com/Viranshul-P/repoherd/issues/44)), re-run flaky tests with `/retest` ([#45](https://github.com/Viranshul-P/repoherd/issues/45))

### 6. Merging

Merge what is safe, and leave the rest to a human.

- 🟡 Medium: thank first-time contributors ([#37](https://github.com/Viranshul-P/repoherd/issues/37))
- 🔴 Hard: design merging by your own rules ([#46](https://github.com/Viranshul-P/repoherd/issues/46))

### 7. Housekeeping

Keep the repository tidy.

- 🔴 Hard: remind quiet pull requests ([#48](https://github.com/Viranshul-P/repoherd/issues/48)), weekly summary ([#49](https://github.com/Viranshul-P/repoherd/issues/49))

### Also: setup and contribution programs

- ✅ One-command install with `repoherd init`, autocomplete in editors, example configs
- ✅ Tests on Linux, Windows and macOS
- Easier setup: docs site ([#16](https://github.com/Viranshul-P/repoherd/issues/16)), autocomplete in new config files ([#124](https://github.com/Viranshul-P/repoherd/issues/124)), more example configs ([#125](https://github.com/Viranshul-P/repoherd/issues/125)), every check explained for contributors ([#122](https://github.com/Viranshul-P/repoherd/issues/122))
- Safer changes: tests for the GitHub client ([#66](https://github.com/Viranshul-P/repoherd/issues/66)), one failing feature doesn't stop the others ([#127](https://github.com/Viranshul-P/repoherd/issues/127))
- Programs such as Social Winter of Code: ready-made settings ([#21](https://github.com/Viranshul-P/repoherd/issues/21)), copy labels on merge ([#22](https://github.com/Viranshul-P/repoherd/issues/22)), setup guide ([#7](https://github.com/Viranshul-P/repoherd/issues/7))

## What comes first

1. **Now:** more checks, more issue commands, easier setup.
2. **Next:** branches and tests.
3. **Later:** merging by rules, AI reviewers, a dashboard for all your repositories.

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
