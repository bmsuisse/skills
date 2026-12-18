---
name: catch-up
plugin: dev-workflow
description: Resume old work from draft PRs and open issues, never from old sessions: inventory, one verdict per item, then finish, ask or close. Use for "catch up", "go through the open drafts/issues", "finish PR N", "what is still open".
---

# Catch-up

The state of a task lives in its **draft PR** (branch, commits, plan comment, review comments) and its **issue**
(findings, decisions, `Taken by`), not in a session. Catch-up rebuilds the context from those two and continues
`dev-workflow` at the first step that is not done yet. Never `--resume` an old session; a missing plan in the PR is
the bug to fix (step 6), not a reason to dig for the session.

Two modes: **one item** ("finish PR N", "do issue N": steps 2, 3, 5) and **sweep** ("go through everything open":
all steps). Answer in the user's language.

## 1. Inventory (read-only)

In the repo the user names (`cross-repo-discovery` / `bdt find-repo` if unsure; sweep one repo at a time):

```bash
bdt pr list --json -L 100                         # draft, labels, url; no author field
bdt issue search --since-days 0 --limit 100       # the default 30 days hides old ones
bdt cleanup inspect --json                        # local worktrees: dirty / unpushed work not yet on the PR
```

Keep the drafts whose branch tip is yours (`git log -1 --format=%ae origin/<branch>`), plus open issues carrying a
`Taken by` comment or a tag you own. Other people's drafts and issues are theirs: list them, don't touch them. An
unpushed worktree commit counts as part of its PR; the worktree is the state.

## 2. Read each item

State only, no guessing from the title:

- **PR**: description, plan and review comments (GitHub `gh pr view N --comments`; Azure DevOps `az repos pr show --id N`
  plus the threads via `az devops invoke --area git --resource pullRequestThreads`), commits
  (`git log origin/<target>..origin/<branch>`), `bdt pr info --pr-id N --json` (build, `merge`, `conflicts`,
  `target_behind`, closed issues).
- **Issue**: `bdt issue show N --json`: newest decisions, open questions, tags, `Taken by` (who, when), linked PRs.

From 4 items up, dispatch one read-only subagent per item (or batch of 3) with the repo, the number and this step;
each returns at most 8 lines: verdict, evidence link, next step. Don't open the diffs yourself.

## 3. Verdict

One per item, with evidence (link to PR, commit, comment). Age alone is never a verdict.

| Verdict | Evidence | Next |
|---|---|---|
| **done** | PR merged, change already on the target, or the issue's acceptance criteria are met | close issue / abandon PR |
| **finish** | plan or description says what to do, steps open | step 5 |
| **blocked** | open question, `needs-business` / `needs-techie`, decision pending | name the question and who answers; don't guess |
| **obsolete** | superseded by another PR / issue, code area gone, decision reversed | close with reason |
| **unclear** | no plan, no diff, description empty | write the plan from the issue (dev-workflow step 3), or ask |

Conflicts or a behind target don't change the verdict; they are the first thing step 5 does.

## 4. Confirm

Show the table (number as link, one-line title, verdict, evidence, proposed action) and ask once. Closing or
abandoning is outward-facing: do it only for rows the user approved (a blanket "as proposed" covers the table). Every
close leaves a comment with the reason and the evidence link first:

```bash
bdt issue comment add N --message "Closing: superseded by <link>"   # then:
bdt issue update N --state Closed
bdt pr abandon --pr-id N --reason "Superseded by <link>"
```

## 5. Finish

For each approved **finish** item (one agent per item if several; `agent-coordinator` only when they touch the same
files):

1. **Take the issue**: `bdt issue take N`. If someone else's claim is recent, stop and ask.
2. **Worktree on the PR branch**: reuse the local one from `bdt cleanup inspect`, else
   `git fetch origin <branch> && git worktree add .worktrees/<name> -b <branch> origin/<branch>`. Then `bdt pull`
   (target merged in, conflicts resolved) and check `git rev-list --count HEAD..origin/<target>` is 0.
3. **Resume `dev-workflow` at the first step the evidence doesn't show as done**; don't redo finished steps:

   | Evidence in the PR / branch | Continue at |
   |---|---|
   | description only, no plan, no code | 3 (plan + `/bms-plan-review`) |
   | plan, partial code | 4 (implement the open steps) |
   | code complete, no tests for it | 6 |
   | UI change without screenshots | 7 |
   | tests ok, no pre-publish review | 8 |
   | review clean, still draft | 9 (publish), then 10 CI |
   | published, CI red | 10 (fix) |

4. The draft stays a draft until step 9. Merging stays with a human (`dev-workflow` step 12).

## 6. Leave a trail

Before stopping with an item unfinished, push and post one short comment (`bdt pr comment --message ...`) so the next
catch-up needs no session:

```markdown
**Status**
Done: [steps]
Next: [first open step, with file / function]
Open questions: [who has to answer what, or "none"]
```

Do this also when blocked or interrupted, and for drafts you started without a plan.
