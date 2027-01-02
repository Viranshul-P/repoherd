# When RepoHerd comments on your pull request

RepoHerd is a GitHub Action that checks pull requests against rules the repository maintainers choose. Its comment shows which checks passed and what you can fix.

## How do I take an issue or give it back?

If the repository uses issue claims, comment `/take` on its own line on the issue. Wait for the assignment before starting. To give the issue back, comment `/release` on the issue.

## A check is red. What do I do?

Find the name of the check in the comment, then follow its section below. A repository only runs the checks its maintainers turned on.

### Linked issue (`linked_issue`)

RepoHerd couldn't find an issue in this repository that your pull request will close. Edit the pull request description and add a line like this, replacing 123 with the number of the issue you fixed.

```text
Closes #123
```

### Commit sign-off (`signed_off`)

At least one commit has no `Signed-off-by` line with your name and email. Add it to every commit on your branch, replacing `main` with the branch your pull request targets, then push again.

If your fork is behind, press **Sync fork** on GitHub first. Otherwise the rebase can also rewrite and sign other people's commits.

```bash
git fetch origin
git rebase --signoff origin/main
git push --force-with-lease
```

### Open pull requests (`max_open_prs`)

You have more open pull requests in this repository than it allows. Finish or close one of them, then edit the description of this one so it is checked again.

### Source branch (`source_branch`)

Your pull request comes from a branch such as `main` on your fork. Create a new branch for your change, push it, and open a new pull request from that branch.

```bash
git switch -c fix/short-name
git push -u origin fix/short-name
```

### Duplicate pull request (`duplicate_pr`)

Another open pull request closes the same issue. Read it and talk to the maintainers on the issue before doing more work. If yours is not needed, close it.

### Author assigned (`author_assigned`)

You are not assigned to every issue your pull request closes. Ask to be assigned on the issue, for example by commenting `/take` if the repository uses claims. Then edit the pull request description so it is checked again.

### Template filled (`template_filled`)

A section the repository requires is empty or missing. Edit the description and write something under each heading named in the comment. Text inside `<!-- -->` does not count.

### Max changed lines (`max_changed_lines`)

Your pull request changes more lines than the repository allows. Remove anything that is not needed for the issue, or split the work into smaller pull requests.

### Target branch (`target_branch`)

Your pull request is aimed at the wrong branch. Press **Edit** next to the title and pick one of the branches named in the comment as the base.

### Blocked files (`blocked_files`)

You changed a file that contributors are not allowed to change. Put the files named in the comment back to how they are on the target branch, commit and push.

### Title length (`title_length`)

The title is too short. Press **Edit** next to it and say what your change does.

### Work in progress (`work_in_progress`)

The title says that the work isn't finished, for example with `WIP` or `do not merge`. Remove that from the title when it's ready for review. Until then, you can change the pull request to a draft.

### Conventional title (`conventional_title`)

The title doesn't start with one of the types the project allows. Press **Edit** next to it and write it like `fix: handle empty input`. The comment shows an example made from your own title.

### Config valid (`config_valid`)

You changed RepoHerd's own settings file, and there is a mistake in it. The comment says which option is wrong. Fix it in the file, commit and push. All options are in [configuration.md](configuration.md).

### Restricted paths (`restricted_paths`)

You changed a file that the project protects from first-time contributors. Put the files named in the comment back to how they are on the target branch, commit and push. If the change is needed, ask a maintainer. If the comment says the list of files couldn't be verified, ask a maintainer to take a look.

## Do I need to ask for another check?

No. RepoHerd updates its existing comment when you push a commit or edit the pull request description.

## What if the result looks wrong?

Ask the maintainers of the repository where you opened the pull request. Include a link to the check and explain what you expected.
