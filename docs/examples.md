# Example configurations

Five ready-to-use `.github/repoherd.yml` files you can copy into your default branch. For every available option and its default, see [configuration.md](configuration.md). New to RepoHerd? Start with `mode: shadow`, which only reports what it would do, and switch to `active` when you're happy with it.

Looking to pair RepoHerd with an AI code reviewer? See [how to add an AI reviewer safely with your own workflow](ai-review.md).

## Small personal project

```yaml
mode: active

claims:
  enabled: true
  max_per_user: 1

checks:
  enabled: false
```

Limiting each contributor to one claimed issue keeps a small project moving without stalled work. Turning off `checks` lets quick fixes and small improvements land without requiring an issue first.

## Busy project with many newcomers

```yaml
mode: active

claims:
  enabled: true
  max_per_user: 3
  blocked_labels:
    - maintainers-only
    - discussion

checks:
  enabled: true
  skip_maintainers: true
  linked_issue:
    enabled: true

pr_size:
  enabled: true
```

Allowing up to three claimed issues gives active contributors room to work in parallel while `blocked_labels` keeps maintainer tasks and open discussions off limits for `/take`. Requiring a linked issue and adding size labels helps newcomers follow the workflow and lets reviewers triage incoming pull requests quickly.

## Documentation-only repository

```yaml
mode: active

claims:
  enabled: false

checks:
  enabled: false

pr_size:
  enabled: true
```

Documentation repos get lots of drive-by typo fixes and small edits, so turning off issue claims and the linked-issue check removes unnecessary hurdles. Enabling `pr_size` still gives reviewers a quick sense of how big each change is before opening it.

## Project in a contribution program (Social Winter of Code)

```yaml
mode: active

claims:
  enabled: true
  max_per_user: 2
  blocked_labels:
    - maintainers-only
  required_labels:
    - SWoC27

checks:
  enabled: true
  skip_maintainers: true
  linked_issue:
    enabled: true
  duplicate_pr:
    enabled: true
  author_assigned:
    enabled: true
  max_open_prs:
    enabled: true
    max: 3

pr_size:
  enabled: true
```

During seasonal programs like Social Winter of Code, `claims.required_labels` keeps `/take` restricted to program-tagged issues while `author_assigned` stops uninvited drive-by pull requests from jumping ahead of the assignee. Pairing `duplicate_pr` with `max_open_prs` prevents overlapping submissions on the same issue and keeps any single contributor from flooding the review queue.

Shorter: [`program: swoc`](configuration.md#contribution-program-presets-program) sets the label, `author_assigned` and `duplicate_pr` for you.

## Strict project

```yaml
mode: active

claims:
  enabled: true
  max_per_user: 2

checks:
  enabled: true
  skip_maintainers: false
  linked_issue:
    enabled: true
  signed_off:
    enabled: true
  template_filled:
    enabled: true
    required_sections:
      - What changed
      - How I tested it
  target_branch:
    enabled: true
    allowed:
      - main
  blocked_files:
    enabled: true
    paths:
      - dist/
      - package-lock.json
```

Strict repositories require DCO `signed_off` lines on every commit and use `template_filled` so reviewers always see what changed and how it was tested before reading the diff. Restricting `target_branch` to `main` avoids accidental merges into release or staging branches, while `blocked_files` protects generated artifacts and lockfiles from unintended edits.
