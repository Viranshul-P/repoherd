# Set up RepoHerd for Social Winter of Code

Contributors claim an issue by commenting `/take` and give it back with `/release`.
This setup lets each person hold two open issues and reserves issues labelled `maintainers-only` for your team.
RepoHerd also checks that each pull request links to an issue it closes, for example with `Closes #42` in the description.

## Create the labels

Run these commands from your project checkout with the [GitHub CLI](https://cli.github.com/). Skip labels you already have.

```bash
gh label create SWoC27 --color 2563eb
gh label create Easy --color 15803d
gh label create Medium --color f59e0b
gh label create Hard --color b91c1c
gh label create maintainers-only --color 64748b
```

GitHub treats label names as case insensitive. If a lowercase label already exists, rename it with `gh label edit easy --name Easy`. Do the same for Medium and Hard.

For credit, every merged pull request needs `SWoC27` and exactly one difficulty label spelled `Easy`, `Medium` or `Hard`. Add the same labels to the issue so contributors can choose work and claim it. Use `maintainers-only` on work you want to reserve.

## Install the workflow

Save this as `.github/workflows/repoherd.yml` on the default branch.

```yaml
name: repoherd
on:
  issue_comment:
    types: [created]
  pull_request_target:
    types: [opened, edited, synchronize, reopened, ready_for_review]

permissions:
  contents: read
  issues: write
  pull-requests: write
  statuses: write

concurrency:
  group: repoherd-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: false

jobs:
  repoherd:
    runs-on: ubuntu-latest
    steps:
      - uses: Viranshul-P/repoherd@v0
```

For public repositories, follow [Allow pull request checks](../setup.md#allow-pull-request-checks).
Keep the workflow free of steps that check out or run code from a pull request.

## Try it for a day

Leave the settings file out for the first day so RepoHerd runs in shadow mode.
If you already have `.github/repoherd.yml`, set `mode: shadow` there.
Check the workflow summaries in Actions to see who would be assigned and which PRs would need a closing link.

When you're ready, save these settings in `.github/repoherd.yml` on the default branch.

```yaml
mode: active
claims:
  required_labels: [SWoC27]
  max_per_user: 2
  blocked_labels: [maintainers-only]
checks:
  linked_issue:
    enabled: true
```

## Require a linked issue before merging

Once a ready-for-review PR has reported `repoherd/checks`, add that status to the required checks in your target branch's protection rule or ruleset.
Skipped maintainer and bot PRs receive a passing status. Only drafts receive no status.

See the [README](../../README.md) for other ways to use RepoHerd.
