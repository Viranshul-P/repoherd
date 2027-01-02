# Configuration

RepoHerd reads `.github/repoherd.yml` from your **default branch**. Every option is optional. A typo is an error, so mistakes never go unnoticed.

```yaml
mode: active # off, shadow (default: only report) or active

claims:
  enabled: true # default true
  max_per_user: 2 # open issues one person can hold, 1 to 50 (default 2)
  blocked_labels: # issues with these labels can't be taken (default none)
    - maintainers-only
  welcome_message: "Please read CONTRIBUTING.md before you start." # added to the /take reply, up to 500 characters (default none)
  required_labels: [] # issues must have at least one of these labels (default none)
  stale:
    enabled: false # remind and release inactive bot-assigned claims on schedule (default false)
    remind_after_days: 7 # days without assignee activity or linked PR before reminding (default 7)
    release_after_days: 14 # must be 0 (never release) or greater than remind_after_days (default 14)

checks:
  enabled: true # default true
  skip_maintainers: true # don't check pull requests by maintainers (default true)
  skip_label: "" # optional maintainer override label
  linked_issue:
    enabled: true # default true
  signed_off:
    enabled: true # default false
  max_open_prs:
    enabled: true # default false
    max: 3 # 1 to 50, default 3
  duplicate_pr:
    enabled: true # default false
  author_assigned:
    enabled: false # default false
  restricted_paths:
    enabled: false
    paths: [".github/", "dist/"]
  blocked_files:
    enabled: true # default false
    paths: [dist/, package-lock.json]

pr_size:
  enabled: true # default false
  small_max: 50
  medium_max: 250
  ignore: [package-lock.json, dist/] # lines here do not count (default none)

kind_labels:
  enabled: true # default false

reviewers: # turn-taking PR reviewer rotation (default empty / off)
  - alice
  - bob

path_labels:
  docs: [docs/, README.md]
  frontend: [frontend/]

conflicts:
  enabled: true # default false
```

## Autocomplete in your editor

`repoherd init` adds this as the first line of newly created `.github/repoherd.yml` files:

If you already have a config file, add this as its first line:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/Viranshul-P/repoherd/main/schema.json
```

Your editor then suggests option names and values, and underlines typos. In VS Code this needs the [YAML extension](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml).

## Contribution-program presets: `program`

Set `program` to load defaults for a contribution program. Presets never set `mode` — you still decide when RepoHerd moves from `shadow` to `active`.

```yaml
program: swoc
mode: active
```

| Preset | Official source                                                                                                         | Defaults applied                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `swoc` | [Organizer's SWoC27 label post](https://blog.praveen.science/i-launched-a-portal-at-3-am-and-cloudflare-served-a-ghost) | `claims.required_labels: [SWoC27]`, `checks.author_assigned.enabled: true`, `checks.duplicate_pr.enabled: true` |

Your own settings always win: nested objects merge, and lists/values are replaced wholesale (for example, `claims: { required_labels: [] }` clears the preset's required label).

## Issue claims: `claims`

| Comment                               | What happens                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `/take`, `/assign` or `/claim`        | You get the issue, unless it's closed, taken, has a blocked label, lacks a required label, or you already hold too many. |
| `/release`, `/unassign` or `/unclaim` | You give the issue back so someone else can take it.                                                                     |
| `/release @user`                      | Maintainers only: takes the issue back from that person.                                                                 |
| `/help`                               | Lists `/take` and `/release`. Other commands in the same comment are ignored.                                            |

Set `required_labels: [SWoC27]` under `claims` to restrict claims to program issues. When the list is non-empty, an issue needs at least one of the listed labels (case-insensitive); blocked labels still take precedence. An empty list makes no additional restriction. `/release` is unchanged.

If RepoHerd says no, it replies with the reason. A command only counts when it is alone on its line, so quoting someone else's `/take` does nothing.

### Stale claims: `claims.stale`

Disabled by default. When `claims.stale.enabled` is `true` and your workflow includes a `schedule:` trigger (see [Merge conflicts](#merge-conflicts-conflicts)), RepoHerd checks open issues whose latest `assigned` timeline event for the assignee came from a bot and that have no open pull request closing them (drafts included):

- Reads each assigned issue's timeline in one request (comments and assignments together).
- Posts one reminder after `remind_after_days` without a newer comment from the assignee. Any later comment from the assignee resets the clock.
- Releases the issue only after a reminder was posted and `release_after_days - remind_after_days` days have passed since that reminder. Set `release_after_days: 0` to remind without ever unassigning.
- `release_after_days` must be `0` or strictly greater than `remind_after_days`.

## Pull request checks: `checks`

RepoHerd runs every enabled check and sets one status, `repoherd/checks`. If something needs fixing, it posts one comment and updates it as the author fixes things.

| Check                | What it checks                                                                                                                       | Options                                                              | Default |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------- |
| `linked_issue`       | The pull request closes at least one issue in the repository.                                                                        | `enabled`                                                            | on      |
| `signed_off`         | Every non-merge commit has a `Signed-off-by: Name <email>` line. Use `git commit -s` to add it.                                      | `enabled`                                                            | off     |
| `max_open_prs`       | The author has at most `max` open pull requests here, including this one.                                                            | `enabled`, `max` (1 to 50)                                           | off, 3  |
| `source_branch`      | Pull requests from a fork do not come from `main`/`master`.                                                                          | `enabled`, `blocked`                                                 | off     |
| `duplicate_pr`       | No other open pull request, drafts included, closes the same issue.                                                                  | `enabled`                                                            | off     |
| `author_assigned`    | The author is assigned to every issue the pull request closes. Passes when no issue is linked; use `linked_issue` to require a link. | `enabled`                                                            | off     |
| `template_filled`    | The required Markdown headings exist and contain content beyond comments or whitespace.                                              | `enabled`, `required_sections` (list of heading texts, default `[]`) | off     |
| `max_changed_lines`  | The pull request changes at most `max` lines (added plus deleted). Lock files and generated files count too.                         | `enabled`, `max` (500)                                               | off     |
| `target_branch`      | The pull request targets one of the `allowed` base branches.                                                                         | `enabled`, `allowed` (`[main]`)                                      | off     |
| `blocked_files`      | No configured blocked paths are changed.                                                                                             | `enabled`, `paths`                                                   | off     |
| `title_length`       | The trimmed title meets the minimum length.                                                                                          | `enabled`, `min_length` (positive integer, default 10)               | off     |
| `work_in_progress`   | Fails while the title contains WIP or do not merge.                                                                                  | `enabled`                                                            | off     |
| `conventional_title` | The title has an allowed type and a non-empty subject.                                                                               | `enabled`, `types`                                                   | off     |
| `config_valid`       | Validates changes to RepoHerd's own configuration file at the pull request's head commit.                                            | `enabled`                                                            | on      |
| `restricted_paths`   | First-time contributors avoid restricted files.                                                                                      | `enabled`, `paths`                                                   | off     |

Enable `conventional_title` to require titles like `fix: handle empty input` or `feat(api)!: remove legacy routes`.
The scope in parentheses and the breaking change marker (`!`) are both optional. Include a space after the colon.

By default, the allowed types are `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`, `style`, and `revert`.
Set `types` to a non-empty list to replace the defaults:

```yaml
checks:
  conventional_title:
    enabled: true
    types: [feat, fix, docs]
```

GitHub only lists the first 250 commits of a pull request, so `signed_off` skips commits beyond that limit.
For example, require contributors to describe their changes and how they tested them:

```yaml
checks:
  template_filled:
    enabled: true
    required_sections: ["What changed", "How I tested it"]
```

Heading names are matched without regard to case or surrounding whitespace. Any Markdown heading level is accepted; each section ends at the next heading. HTML comments do not count as content. An empty list means nothing is required.

More checks are [waiting to be built](https://github.com/Viranshul-P/repoherd/issues?q=is%3Aissue+is%3Aopen+label%3A%22area%3A+checks%22).

## Empty issues: `needs_info`

When a new issue says almost nothing, RepoHerd adds the `needs-info` label and posts one friendly comment. When the description is edited to be long enough, the label comes off. Bots and maintainers are ignored. Off by default.

```yaml
needs_info:
  enabled: true
  min_length: 30 # characters, not counting HTML comments from issue templates
```

Your workflow must run on `issues` with the types `opened` and `edited`.

## Thank first-time contributors: `thank_first_merge`

Posts one short thank-you when someone's first pull request in the repository is merged. Pull requests closed without merging, and bots, get nothing. Off by default.

```yaml
thank_first_merge:
  enabled: true
```

Your workflow must include `closed` in the `pull_request_target` types.

### Restricted paths

Enable `checks.restricted_paths` to check pull requests from authors GitHub
classifies as `FIRST_TIMER`, `FIRST_TIME_CONTRIBUTOR` or `NONE`. The default
paths are `.github/` and `dist/`. The same exact file and folder rules as
`blocked_files` apply to both names of a renamed file. Use `blocked_files`
for restrictions that apply to everyone.

GitHub returns at most 3,000 files. If the list is incomplete or the event
has no file count, the check fails and asks for maintainer review.

### Blocked files

The `blocked_files` check is disabled by default and its paths list is empty.

Paths ending in `/` match folder prefixes. Other paths match exact filenames.
Matching is case-sensitive. Renamed files are checked using both their current
and previous paths.

The check reports up to five matching paths and the number of remaining matches,
with instructions to restore the blocked files.

## Size labels: `pr_size`

Adds one label to each pull request and keeps it up to date: `size: S` (up to 50 changed lines), `size: M` (up to 250) or `size: L` (more).

The size limits are configurable using `pr_size.small_max` (default 50)
and `pr_size.medium_max` (default 250). Both must be positive integers,
and `small_max` must be less than `medium_max`.

The small and medium limits are inclusive. Pull requests exceeding
`medium_max` receive the `size: L` label.

Lock files and generated files count too, unless you list them in
`pr_size.ignore` (default `[]`). A path that ends with `/` means the whole
folder. Anything else is one exact file. A renamed file is matched by its new
name.

## Kind labels: `kind_labels`

Adds one label to each pull request based on the riskiest file it changes, and updates it when files change: `kind: docs`, `kind: tests`, `kind: code`, or `kind: sensitive`.

- `kind_labels.enabled` defaults to `false`.
- Pull requests with only Markdown/reStructuredText/AsciiDoc documentation get `kind: docs`; test files add up to `kind: tests`; other source files add up to `kind: code`; `.github/` files and dependency manifests or lockfiles get `kind: sensitive`.
- Bot pull requests are ignored.

## Reviewers: `reviewers`

Requests one reviewer per pull request in turn (`reviewers[prNumber % reviewers.length]`), skipping the pull request author (case-insensitive). It defaults to `[]` (disabled).

RepoHerd does nothing if the pull request is a draft, opened by a bot, is not `opened` or `ready_for_review`, already has a requested reviewer or requested team, or if the author is the only entry in `reviewers`. This feature runs last so a username without repository access cannot block checks or labels.

## Path labels: `path_labels`

Automatically adds labels to pull requests based on the files they change.

Each label maps to a list of case-sensitive path prefixes. A label is added when
at least one changed file starts with any of its configured prefixes.

- Multiple labels can match the same pull request.
- Existing labels are not added again or removed.
- Bot pull requests are ignored.
- The default is an empty map, so the feature is off by default.

## Merge conflicts: `conflicts`

Set `conflicts.enabled` to `true` and add a schedule to your RepoHerd workflow on the default branch. A merge into the base branch can cause a conflict even if the contributor never pushes again. Keep your other triggers and use a separate concurrency group for scheduled runs so two scans can't both post a reminder:

```yaml
on:
  # Keep your issue_comment and pull_request_target triggers here.
  schedule:
    - cron: "17 * * * *"

concurrency:
  group: repoherd-${{ github.event.issue.number || github.event.pull_request.number || 'schedule' }}
  cancel-in-progress: false
```

This example scans open pull requests hourly, skipping drafts and bots. RepoHerd reads mergeability in batches of 50. If GitHub is still checking a pull request, RepoHerd leaves its labels alone until the next scan.

In active mode a conflict gets the `needs-rebase` label and one comment with rebase commands for the actual base branch. RepoHerd checks its previous comments on conflicting pull requests before posting. It removes the label when the conflict clears and can add it again later without repeating the comment. Shadow mode only reports these actions. The standard workflow permissions are sufficient.

## Action inputs

The workflow step accepts two inputs (defined in [`action.yml`](../action.yml)):

| Input          | What it does                                                                                                 | Default                |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------- |
| `github-token` | Token used to read the repository and act on issues and pull requests. The default workflow token is enough. | `${{ github.token }}`  |
| `config-path`  | Path to the RepoHerd configuration file.                                                                     | `.github/repoherd.yml` |

```yaml
- uses: Viranshul-P/repoherd@v0
  with:
    config-path: .github/repoherd-config.yml
```

Whatever `config-path` you set, RepoHerd always reads the file from your **default branch** so a pull request can never change the rules it is judged by.

### Maintainer override label

Set `checks.skip_label` to a label such as `"checks: skip"` to allow a maintainer to skip RepoHerd checks on a pull request.

The checks status becomes successful and any existing checks summary is updated. Removing the label runs the normal checks again.

Existing users should add `labeled` and `unlabeled` to their `pull_request_target` workflow types; otherwise, label changes take effect on the next push or edit.

Only users with triage permissions or higher can apply labels. The default empty string disables this option.
