# When RepoHerd comments on your pull request

RepoHerd is a GitHub Action that checks pull requests against rules the repository maintainers choose. Its comment shows which checks passed and what you can fix.

## How do I take an issue or give it back?

If the repository uses issue claims, comment `/take` on its own line on the issue. Wait for the assignment before starting. To give the issue back, comment `/release` on the issue.

## Why is the Linked issue check red?

RepoHerd couldn't find an issue in this repository that your pull request will close. Edit the pull request description and add a line like this, replacing 123 with the number of the issue you fixed.

```text
Closes #123
```

## Do I need to ask for another check?

No. RepoHerd updates its existing comment when you push a commit or edit the pull request description.

## What if the result looks wrong?

Ask the maintainers of the repository where you opened the pull request. Include a link to the check and explain what you expected.
