# Setup details

The [README](../README.md#install) has the short version. This page explains the one step that needs a GitHub setting.

## Allow pull request checks

RepoHerd checks pull requests using an event called `pull_request_target`. Since December 2026, GitHub blocks that event on public repositories unless you allow it. Without this step, pull request runs fail with "Startup failure".

**Why does GitHub block it?** The event has write access, so it is dangerous in a workflow that runs code from the pull request. RepoHerd never does that. Please don't add a checkout of the pull request to its workflow.

Allow it for RepoHerd's file only, so your other workflows stay protected. Choose one way:

### In the browser

1. Open **Settings → Actions → Policies → New policy**.
2. Set enforcement to **Active**.
3. Target the workflow `.github/workflows/repoherd.yml`.
4. Under **Restrict events**, allow `issue_comment` and `pull_request_target`.

### With the GitHub CLI

You need to be an admin of the repository. Replace `OWNER/REPO` first.

```bash
gh api -X POST repos/OWNER/REPO/actions/policies --input - <<'JSON'
{
  "name": "Allow RepoHerd",
  "enforcement": "active",
  "conditions": { "workflow_path": { "include": [".github/workflows/repoherd.yml"], "exclude": [] } },
  "rules": [
    { "type": "restrict_action_events", "parameters": { "allowed_events": ["issue_comment", "pull_request_target"] } }
  ]
}
JSON
```

## Alternative: `workflow_run` (no Actions policy change)

The `pull_request_target` setup above stays the **recommended** option. If you cannot change your repository's Actions policy, you can use two workflows with no artifact:

1. `.github/workflows/repoherd-trigger.yml` — runs on `pull_request` with zero permissions and does nothing:

```yaml
name: RepoHerd trigger
on:
  pull_request:
    types: [opened, edited, synchronize, reopened, ready_for_review]
permissions: {}
jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - run: ":"
```

2. `.github/workflows/repoherd.yml` — runs on `workflow_run` (from your default branch, with the write token) and looks up the open PR matching `head_repository.owner.login`, `head_branch`, and `head_sha` through the GitHub API:

```yaml
name: RepoHerd
on:
  issues:
    types: [opened, edited]
  issue_comment:
    types: [created]
  workflow_run:
    workflows: ["RepoHerd trigger"]
    types: [completed]
permissions:
  contents: read
  issues: write
  pull-requests: write
  statuses: write
concurrency:
  group: repoherd-${{ github.event.issue.number || format('{0}-{1}', github.event.workflow_run.head_repository.full_name, github.event.workflow_run.head_branch) }}
  cancel-in-progress: false
  queue: max
jobs:
  repoherd:
    if: github.event_name != 'workflow_run' || github.event.workflow_run.event == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: Viranshul-P/repoherd@v0
```

If no open pull request matches that exact `owner:branch` and `head_sha` (or if the fork was deleted), RepoHerd does nothing.

**Known limits of this alternative:**

- Changes to `checks.skip_label` on a pull request take effect on the next push or edit, rather than immediately.

- **`reviewers` does not run** in this setup because RepoHerd processes the matched PR with action `synchronize` rather than `opened`.
- **`thank_first_merge` does not work** in this setup because a closed pull request is never looked up.
- **First-time contributors:** GitHub holds the `pull_request` trigger workflow until a maintainer approves it, so RepoHerd runs only after approval.
- **Merge conflicts:** GitHub does not run `pull_request` workflows while a pull request has a merge conflict.

## Make the checks required

RepoHerd reports one status, `repoherd/checks`. To block merging until it passes, add it as a required status check in your branch protection rule or ruleset.

RepoHerd doesn't check pull requests by bots, or by maintainers unless you set `checks.skip_maintainers: false`. Those get a passing status that says why they weren't checked, so they can still be merged. Drafts get no status until they're marked as ready for review.
