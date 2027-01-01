# Configuration

RepoHerd reads `.github/repoherd.yml` from your **default branch**. Every option is optional. A typo is an error, so mistakes never go unnoticed.

```yaml
mode: active # off, shadow (default: only report) or active

claims:
  enabled: true # default true
  max_per_user: 2 # open issues one person can hold, 1 to 50 (default 2)
  blocked_labels: # issues with these labels can't be taken (default none)
    - maintainers-only
  required_labels: [] # issues must have at least one of these labels (default none)

checks:
  enabled: true # default true
  skip_maintainers: true # don't check pull requests by maintainers (default true)
  linked_issue:
    enabled: true # default true

pr_size:
  enabled: true # default false
```

## Issue claims: `claims`

| Comment                               | What happens                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `/take`, `/assign` or `/claim`        | You get the issue, unless it's closed, taken, has a blocked label, lacks a required label, or you already hold too many. |
| `/release`, `/unassign` or `/unclaim` | You give the issue back so someone else can take it.                                                                     |
| `/release @user`                      | Maintainers only: takes the issue back from that person.                                                                 |
| `/help`                               | Lists `/take` and `/release`. Other commands in the same comment are ignored.                                            |

Set `required_labels: [SWoC27]` under `claims` to restrict claims to program issues. When the list is non-empty, an issue needs at least one of the listed labels (case-insensitive); blocked labels still take precedence. An empty list makes no additional restriction. `/release` is unchanged.

If RepoHerd says no, it replies with the reason. A command only counts when it is alone on its line, so quoting someone else's `/take` does nothing.

## Pull request checks: `checks`

RepoHerd runs every enabled check and sets one status, `repoherd/checks`. If something needs fixing, it posts one comment and updates it as the author fixes things.

| Check          | What it checks                                                | Options                                                | Default |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------ | ------- |
| `linked_issue` | The pull request closes at least one issue in the repository. | `enabled`                                              | on      |
| `title_length` | The trimmed title meets the minimum length.                   | `enabled`, `min_length` (positive integer, default 10) | off     |

More checks are [waiting to be built](https://github.com/Viranshul-P/repoherd/issues?q=is%3Aissue+is%3Aopen+label%3A%22area%3A+checks%22).

## Size labels: `pr_size`

Adds one label to each pull request and keeps it up to date: `size: S` (up to 50 changed lines), `size: M` (up to 250) or `size: L` (more). Lock files and generated files count too.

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
