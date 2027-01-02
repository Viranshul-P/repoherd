# Adding an AI reviewer safely with your own workflow

RepoHerd does not run or trigger AI reviews itself: giving a general-purpose maintainer action `actions: write` or secret-bearing dispatch rules adds unnecessary risk when a small standalone workflow in your own repository does the job cleanly.

> **Advice only:** An AI reviewer only gives advice — a human maintainer always makes the final decision.

## Safe example workflow

Save this as `.github/workflows/ai-review.yml` on your default branch:

```yaml
name: AI Review

on:
  pull_request_target:
    types: [opened, ready_for_review]

permissions:
  contents: read
  pull-requests: write

jobs:
  review:
    if: ${{ !github.event.pull_request.draft && github.event.pull_request.user.type != 'Bot' }}
    runs-on: ubuntu-latest
    steps:
      - name: Fetch PR diff via GitHub API and request AI review
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          AI_API_KEY: ${{ secrets.AI_API_KEY }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          REPO: ${{ github.repository }}
        run: |
          # Replace this placeholder with your chosen AI review tool or script.
          # Read PR files/patch via GitHub REST API (e.g. `gh api repos/$REPO/pulls/$PR_NUMBER/files`)
          # and post an advisory review comment without checking out PR code.
          echo "Placeholder: run your AI review script for PR #$PR_NUMBER"
```

### Permissions explained

- `contents: read` — allows reading repository metadata or config on the base branch if needed (do **not** check out or execute code from the pull request).
- `pull-requests: write` — allows posting the advisory review comment on the pull request.

Everything else (`actions`, `checks`, `issues`, `contents: write`) stays disabled by omitting it from `permissions`.

## Safety rules to keep

- **Never check out or run the pull request's code where secrets are available.** `pull_request_target` has access to your repository's `AI_API_KEY`. Running `actions/checkout` on the PR head, `npm ci`, `pytest`, or build scripts lets a malicious fork PR execute arbitrary code with your secrets.
- **Read changes through the GitHub API only.** Fetch the diff or changed file list over HTTPS (`repos/{owner}/{repo}/pulls/{pr}/files`) instead of touching the fork's working tree.
- **Treat all pull request text as untrusted data.** Titles, descriptions, filenames, commit messages, and diff lines can contain prompt injection or shell metacharacters. Pass them via environment variables or JSON payloads — never interpolate `${{ github.event.pull_request.title }}` or diff text directly into shell commands.
- **Trigger on `opened` and `ready_for_review`, not on every push.** Omitting `synchronize` avoids re-running paid AI calls on every small follow-up commit while still skipping drafts and bots.
- **Set a spending limit.** Configure a hard monthly budget cap on your AI provider key and skip oversized pull requests (for example, over 500 changed lines) before calling the API.
