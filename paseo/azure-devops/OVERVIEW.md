Azure DevOps inside Paseo: the pull requests, builds and work items of the project you are working on, and
a one-click agent per work item.

## What you get

- **Azure DevOps panel** in every workspace (also in the Explorer), and an **Azure DevOps** page in the sidebar
  with a project picker. Command Center: "Azure DevOps: pull requests and work items".
- **Pull requests**: Active, Mine, To review, Completed and Abandoned, with build state, approvals, your vote,
  draft, auto-complete and conflicts. The PR of the workspace's branch comes first. In a PR: vote (approve,
  with suggestions, wait, reject, reset), publish or mark as draft, set or cancel auto-complete, complete
  (squash or merge commit, delete the source branch, work items transitioned), abandon or reactivate. Builds
  of the PR can be opened, cancelled, retried (failed jobs) or run again. Reviewers, comment thread counts,
  linked work items and the description are shown too.
- **Work items**: Assigned to me, Open, Changed in the last 30 days and All, filtered by type and searched by
  title or `#id`. Create (type, title, description, parent, assign to me), edit title, state, assignee,
  priority, tags and description, comment, delete (recycle bin), open, copy link.
- **Start agent** on a work item creates a workspace on a new worktree (`wi/<id>-<title>`) and starts an
  agent with the prompt `do https://dev.azure.com/<org>/<project>/_workitems/edit/<id>`.

## Setup

- Paseo daemon 0.21.6 or later, with plugins enabled.
- Credentials on the daemon host: `AZURE_DEVOPS_EXT_PAT` (or `AZURE_DEVOPS_PAT`, `SYSTEM_ACCESSTOKEN`) in the
  daemon's environment, or a logged-in `az` CLI. The PAT needs Code (read & write), Build (read & execute)
  and Work Items (read, write & manage).
- Each project uses the organization, project and repo of its `origin` remote when that is an Azure DevOps
  repo. In the plugin's settings (Settings → Plugins → Azure DevOps) you can link a project to another
  DevOps project, leave the repo out to see the PRs of the whole project, and choose how agents start: the
  agent profile (Settings → Agents), a new worktree or the project's checkout, and the prompt (`{url}`,
  `{id}` and `{title}` are filled in; default `do {url}`).

## Limits

- Descriptions and comments are shown and edited as plain text. A description is only written back when
  you change it, and then loses its rich formatting.
- Lists show up to 200 work items (most recently changed first) and 100 active pull requests. Build state
  is read from the last 300 PR builds of the project.
- Plugin settings are host-wide: everyone connected to the daemon shares the project links.
