---
name: catch-up
plugin: dev-workflow
description: Resume old work from draft PRs and open issues, not from old sessions: inventory, verdict per item, then finish, ask or close. Use for "catch up", "go through the open drafts/issues", "finish PR N", "what is still open".
---

# Catch-up

A task's state lives in its **draft PR** (branch, commits, plan and review comments) and its **issue** (findings,
decisions, `Taken by`), not in a session. Catch-up rebuilds the context from those and continues `dev-workflow` at the
first step that is not done. `--resume` is fine when it works, but never rely on it: a PR without a plan is the bug
(step 6). Answer in the user's language.

Modes: **one item** ("finish PR N": steps 2, 3, 5) or **sweep** ("go through everything open": all steps).

## 1. Inventory (read-only)

In the repo the user names, one repo at a time (`bdt find-repo` if unsure):

```bash
bdt pr list --json -L 100                    # draft, labels, url; no author
bdt issue search --since-days 0 --limit 100  # the default 30 days hides old ones
bdt cleanup inspect --json                   # local worktrees with unpushed work
```

Yours = drafts whose branch tip is yours (`git log -1 --format=%ae origin/<branch>`) plus issues with your `Taken by`.
List other people's items, don't touch them.

## 2. Read each item

- **PR**: `bdt pr show --pr-id N` (description, plan / `Status` / review comments, commits; needs `bdt` 1.18.0+) and
  `bdt pr info --pr-id N --json` (build, `merge`, `conflicts`, `target_behind`, closed issues).
- **Issue**: `bdt issue show N --json` (decisions, open questions, tags, `Taken by`, linked PRs).

From 4 items up, one read-only subagent per item (or 3): at most 8 lines back (verdict, evidence link, next step).

## 3. Verdict

One per item, with evidence (link to PR, commit, comment). Age alone is no verdict.

| Verdict | Evidence | Next |
|---|---|---|
| **done** | PR merged, change on the target, or acceptance criteria met | close issue / abandon PR |
| **finish** | plan or description says what is left | step 5 |
| **blocked** | open question, `needs-*` tag, pending decision | name question and who answers; don't guess |
| **obsolete** | superseded, code gone, decision reversed | close with reason |
| **unclear** | no plan, no diff, empty description | write the plan from the issue (dev-workflow step 3), or ask |

## 4. Confirm

Show a table (linked number, title, verdict, evidence, proposed action) and ask once. Closing is outward-facing: only
approved rows ("as proposed" covers the table). Comment the reason and evidence link first:

```bash
bdt issue comment add N --message "Closing: superseded by <link>"; bdt issue update N --state Closed
bdt pr abandon --pr-id N --reason "Superseded by <link>"
```

## 5. Finish

Per approved **finish** item (one agent each; `agent-coordinator` if they touch the same files):

1. `bdt issue take N`. A recent claim by someone else: stop and ask.
2. Worktree: `bdt worktree <branch> --base <branch>` (starts from `origin/<branch>`). If the branch already exists
   locally, `bdt worktree` refuses: use the worktree `inspect` showed (it may hold unpushed work), else
   `git worktree add .worktrees/<name> <branch>` after `git pull`. Then `bdt pull`; push with `git push -u origin HEAD:<branch>`.
3. Resume `dev-workflow` at the first step without evidence; don't redo done ones:

   | Evidence | Continue at |
   |---|---|
   | description only | 3 (plan + `/bms-plan-review`) |
   | plan, partial code | 4 |
   | code complete, no tests | 6 |
   | UI change, no screenshots | 7 |
   | tests ok, no pre-publish review | 8 |
   | review clean, still draft | 9, then 10 |
   | published, CI red | 10 |

The draft stays a draft until step 9; merging stays with a human.

## 6. Leave a trail

Before stopping unfinished (also when blocked), push and `bdt pr comment --message ...`:

```markdown
**Status**
Done: [steps]
Next: [first open step, with file / function]
Open questions: [who answers what, or "none"]
```
