# Configuration

RepoHerd reads `.github/repoherd.yml` from your **default branch**. Every option is optional. A typo is an error, so mistakes never go unnoticed.

```yaml
mode: active # off, shadow (default: only report) or active

claims:
  enabled: true # default true
  max_per_user: 2 # open issues one person can hold, 1 to 50 (default 2)
  blocked_labels: # issues with these labels can't be taken (default none)
    - maintainers-only

checks:
  enabled: true # default true
  skip_maintainers: true # don't check pull requests by maintainers (default true)
  linked_issue:
    enabled: true # default true
  blocked_files:
    enabled: true # default false
    paths: [dist/, package-lock.json]

pr_size:
  enabled: true # default false

path_labels:
  docs: [docs/, README.md]
  frontend: [frontend/]
```

## Issue claims: `claims`

| Comment    | What happens                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `/take`    | You get the issue, unless it's closed, taken, has a blocked label, or you already hold too many. |
| `/release` | You give the issue back so someone else can take it.                                             |

If RepoHerd says no, it replies with the reason. A command only counts when it is alone on its line, so quoting someone else's `/take` does nothing.

## Pull request checks: `checks`

RepoHerd runs every enabled check and sets one status, `repoherd/checks`. If something needs fixing, it posts one comment and updates it as the author fixes things.

| Check           | What it checks                                                | Options            | Default |
| --------------- | ------------------------------------------------------------- | ------------------ | ------- |
| `linked_issue`  | The pull request closes at least one issue in the repository. | `enabled`          | on      |
| `blocked_files` | No configured blocked paths are changed.                      | `enabled`, `paths` | off     |

More checks are [waiting to be built](https://github.com/Viranshul-P/repoherd/issues?q=is%3Aissue+is%3Aopen+label%3A%22area%3A+checks%22).

### Blocked files

The `blocked_files` check is disabled by default and its paths list is empty.

Paths ending in `/` match folder prefixes. Other paths match exact filenames.
Matching is case-sensitive. Renamed files are checked using both their current
and previous paths.

The check reports up to five matching paths and the number of remaining matches,
with instructions to restore the blocked files.

## Size labels: `pr_size`

Adds one label to each pull request and keeps it up to date: `size: S` (up to 50 changed lines), `size: M` (up to 250) or `size: L` (more). Lock files and generated files count too.

## Path labels: `path_labels`

Automatically adds labels to pull requests based on the files they change.

Each label maps to a list of case-sensitive path prefixes. A label is added when
at least one changed file starts with any of its configured prefixes.

- Multiple labels can match the same pull request.
- Existing labels are not added again or removed.
- Bot pull requests are ignored.
- The default is an empty map, so the feature is off by default.
