Shows the open pull requests of the workspace's branch as pills above each agent's composer, the Paseo
counterpart of the `bdt-status` Claude Code mod. Each pill reads like `PR #69 feat: mod · ✗ failing · draft`
(title cut at 50 characters) and opens the PR; one more pill per linked work item (`closes #68`) opens it.

The daemon runs `bdt pr info --json --all` in the workspace directory every 30 seconds and when an agent
finishes a turn. It works for GitHub and Azure DevOps repos, whatever `bdt` supports.

## Setup

- `bdt` (bmsdna-devtools) on the daemon's `PATH`, logged in to GitHub or Azure DevOps. Version 0.46.0 or
  later lists every PR of the branch; an older one shows a single PR.
- Paseo daemon 0.21.6 or later.

## Limits

- With no PR for the branch, or no `bdt`, nothing is shown. When `bdt` fails or times out the last answer
  stays on screen, except with a `bdt` older than 0.46.0: it exits the same way for "no PR" and for an
  error, so a failure there clears the pills until the next refresh.
- Only links to `github.com` and `dev.azure.com` are shown, so a different `bdt` on `PATH` can't plant
  other links.
