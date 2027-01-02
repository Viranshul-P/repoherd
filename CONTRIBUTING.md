# Contributing to RepoHerd

Thank you for helping! We want to automate the repetitive work of maintaining a repository. You don't need any account except GitHub, and no paid tools or API keys.

New here? Read [Start here](https://github.com/Viranshul-P/repoherd/issues/24). Want the big picture? Read the [roadmap](ROADMAP.md).

## Your first pull request

1. **Pick an issue** that nobody is assigned to. [Good first issues](https://github.com/Viranshul-P/repoherd/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+no%3Aassignee) are the easiest.
2. **Claim it.** Comment `/take`, alone on its line. RepoHerd assigns you within a minute.
3. **Get the code.** Fork the repository, then:

   ```bash
   git clone https://github.com/<your-username>/repoherd
   cd repoherd
   npm ci
   npm run all
   ```

   You need Node 22 or newer. Or use the browser: **Code → Codespaces → Create codespace**.

4. **Make a branch:** `git checkout -b feat/12-short-name`
5. **Make the change.** The issue names the files. These guides help:
   - [How the code is organised](AGENTS.md)
   - [Adding a check](docs/adding-a-check.md)
   - [Adding a feature](docs/adding-a-feature.md)
6. **Test it:** `npm run all`. If it complains about formatting, run `npm run format`.
7. **Open a pull request** that starts with `Closes #<issue number>`.

Don't commit the `dist/` folder. It is rebuilt automatically after merging.

## After you open it

- **The tests may wait for us.** On your first pull request, a maintainer has to approve the test run. You don't need to do anything.
- **Asked for a change?** Commit it to the same branch and push. The pull request updates itself.
- **Is there a conflict?** That's normal when two people add something in the same place. On your branch, run:

  ```bash
  git fetch https://github.com/Viranshul-P/repoherd main
  git merge FETCH_HEAD
  ```

  Open the files git lists. If both sides added something, keep both, and delete the `<<<<<<<`, `=======` and `>>>>>>>` lines. Then run `npm run format` and `npm run all`, commit and push.

Stuck? Ask on the issue. No question is too small.

## The documentation site

The site is built from the README, `docs/` and this file, so edit those. To build it, run:

```bash
npm run docs
```

To read it while you edit, run `npm --prefix website run dev` (after `npm run docs` once). Restart it to pick up changes to the source files.

## Have your own goal?

You're not limited to our issues. Post the chore you want to automate in [Ideas](https://github.com/Viranshul-P/repoherd/discussions/categories/ideas), and we'll help you turn it into a small first step. Please talk to us before you write a big change, so your work isn't wasted.

## Difficulty

| Label    | What to expect                                                                | Time       |
| -------- | ----------------------------------------------------------------------------- | ---------- |
| `Easy`   | One or two files. The issue tells you exactly what to do.                     | 1–3 hours  |
| `Medium` | Three to five files, with tests.                                              | Half a day |
| `Hard`   | You help decide how it works. **Comment your plan first and wait for an OK.** | 1–3 days   |

## Fair play

- Hold **3 issues** at most, and take one only when you're ready to start.
- Prefer other words? `/assign` and `/claim` work like `/take`, and `/unassign` and `/unclaim` work like `/release`.
- Can't finish? Comment `/release`. That's completely fine.
- After **7 days** without news, a maintainer may ask you, then give the issue to someone else.
- Please don't open a pull request for an issue that belongs to someone else.
- `maintainers-only` and `discussion` issues can't be taken.

## What we look for

- It does one thing: what the issue asks.
- It has tests, also for the cases where nothing should happen.
- It follows the [safety rules](AGENTS.md#rules-these-keep-repoherd-safe-reviewers-will-reject-prs-that-break-them).
- Messages for users are friendly and say how to fix the problem.

A maintainer aims to reply within 2 days.

## Using AI tools

AI tools are welcome, and [AGENTS.md](AGENTS.md) is written for them. But the pull request is **yours**: read every line, run the tests, and be ready to explain it. Add `Assisted-by: <tool and model>` to the description. Pull requests with made-up code or failing tests are closed.

## Contribution programs (Social Winter of Code and others)

RepoHerd is **[listed](https://www.swoc.in/projects) in Social Winter of Code Season 7**, which runs from 1 January to 30 March 2027. [Register with SWoC](https://www.swoc.in/) by 31 December 2026 to take part. Issues for it carry the `SWoC27` label, and we merge their pull requests from 1 January.

Questions about registration, points or certificates go to the program's own team.

## Grow with the project

| Role            | Merged pull requests       | What it means                                                                                   |
| --------------- | -------------------------- | ----------------------------------------------------------------------------------------------- |
| **Contributor** | 1                          | You're on the [contributors page](https://github.com/Viranshul-P/repoherd/graphs/contributors). |
| **Regular**     | 4 or more                  | You get first pick of new issues. Tell us what you'd like to work on.                           |
| **Triager**     | 8 or more to be considered | You help manage issues and labels. By invitation only.                                          |

Reaching 8 merged pull requests doesn't make you a triager automatically. It means we'll consider you. We also look at the quality of your work and how you treat others.

## Other ways to help

- ⭐ [Star the repository](https://github.com/Viranshul-P/repoherd) so more people find it.
- Try RepoHerd on your own repository and tell us what went wrong.
- Fix anything in the docs that confused you.

Be kind: we follow a [Code of Conduct](CODE_OF_CONDUCT.md).
