# Example configurations

Three ready-to-use `.github/repoherd.yml` files you can copy into your default branch. For every available option and its default, see [configuration.md](configuration.md).

## Small personal project

```yaml
mode: active

claims:
  enabled: true
  max_per_user: 1

checks:
  enabled: true
  skip_maintainers: true
  linked_issue:
    enabled: false
```

Limiting each contributor to one claimed issue keeps a small project moving without stalled work, and skipping maintainers avoids extra friction on your own pull requests. Turning off `linked_issue` lets quick fixes and small improvements land without requiring an issue first.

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
  enabled: true
  skip_maintainers: true
  linked_issue:
    enabled: false

pr_size:
  enabled: true
```

Documentation repos get lots of drive-by typo fixes and small edits, so turning off issue claims and the linked-issue check removes unnecessary hurdles. Enabling `pr_size` still gives reviewers a quick sense of how big each change is before opening it.
