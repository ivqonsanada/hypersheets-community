# Owner setup before going public

For the owner of this repository. Do every step below before the repository is made public or takes its first outside pull request. None of it can live in a file of the repository: each is a setting on GitHub.

## Why the settings matter

`check.yml` runs on `pull_request`. For that event GitHub runs the workflow files of the pull request itself, not the ones on `main`. The job takes `tools/ci.mjs` and `tools/dco.mjs` from the base commit, so a PR that changes only `tools/` cannot loosen the checks that judge it. A PR that changes `.github/workflows/` can: it can rewrite `check.yml` to skip every step and still show a green `check`. The settings below make GitHub demand the check from `main` and a review from the code owner, whatever the PR's own files say.

Never switch `check.yml` to `pull_request_target`. That event runs with the base repository's token and secrets, and anything that checks out the PR's code under it hands that code those rights.

## 1. A repository ruleset for `main`

Settings, Rules, Rulesets, New branch ruleset. Target the default branch, enforcement Active, and leave the bypass list empty (admins included).

- **Require a pull request before merging**, with:
  - Required approvals: 1.
  - **Require review from Code Owners** (`.github/CODEOWNERS` names the owner for every path).
  - Dismiss stale pull request approvals when new commits are pushed.
  - Require approval of the most recent reviewable push.
- **Require status checks to pass**: add `check` (the job in `check.yml`), and require branches to be up to date before merging.
- **Require workflows to pass before merging**, where the account offers it (organisation rulesets): choose this repository's `.github/workflows/check.yml` from `main`, or pinned to a commit SHA. This is the step that stops a PR's own copy of `check.yml` from standing in for the real one. Without it, the `check` status above can come from the PR's edited workflow, so every PR that touches `.github/` must be read line by line before it is approved.
- **Require linear history** and **Block force pushes**. Restrict deletions.

## 2. Actions settings

Settings, Actions, General.

- Fork pull request workflows from outside collaborators: **Require approval for all outside collaborators**. A PR's workflow then runs only after the owner has read it and pressed Approve and run.
- Workflow permissions: **Read repository contents and packages permissions**, and leave **Allow GitHub Actions to create and approve pull requests** off.
- Do not send write tokens or secrets to workflows from fork pull requests (off by default; keep it off).

## 3. Reading a pull request

- A PR that touches anything under `.github/` (workflows, CODEOWNERS, the PR template) is untrusted until read in full. Its green check means nothing, because the run used its own workflow files. CI prints an "Untrusted workflow" warning for it.
- Approve the workflow run of an outside PR only after reading its diff.
- A PR from a contributor changes one folder in `themes/` or `packs/` and nothing else. Any repository file in it (`tools/`, `schemas/`, `tests/`, `examples/`, the docs, `.github/`) gets the loud OWNER REVIEW NEEDED notice; such a change comes from the owner, or from an issue the owner agreed to.

## 4. Claude's review of pull requests

`claude-review.yml` sends each pull request to Claude once `check` has passed, and leaves one comment with what Claude noticed. It is advice: it is not a required check, it approves nothing, and every merge still needs your own reading. A scan can miss things, and a pull request can hold text written to mislead it.

It runs the copy of the workflow on `main`, reads the pull request through the API as text, and never runs anything from it. The job that holds the key cannot write, and the job that comments has no key. Until the key is there, it only leaves a warning in the run.

1. In the Claude Console, make a workspace for this repository only, give it a monthly spend limit, and create an API key in it.
2. On GitHub: Settings, Environments, New environment, named `claude-review`. Under Deployment branches and tags choose **Selected branches and tags** and add `main`, so that no other branch can use the key. Leave the required reviewers empty, or every review waits for a click.
3. In that environment, add an environment secret named `ANTHROPIC_API_KEY` with the key. Do not add it as a repository secret: a workflow on any branch here could read that.
4. To try it, or to review a pull request whose `check` fails: Actions, claude-review, Run workflow, branch `main`, and the pull request's number.

Do not add `claude-review` to the required status checks. To turn it off, disable the workflow in the Actions tab or remove the key.

## 5. Also

- Settings, Code security: turn on **Private vulnerability reporting**. `SECURITY.md` sends reports there.
- Keep `.github/CODEOWNERS` naming the owner on the `*` line. CI reads the owner from that line on the base branch for the authorship rule.
