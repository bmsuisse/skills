# One slice, one PR

## What a slice is

A vertical cut a user can try: the schema, API, page and tests for one thing they can do (for example "mark a quote
lost with a reason"), not "all the APIs" or "all the pages". Small enough for one review. Each slice merges on its
own, so a half-built screen must not be reachable by users: put it behind the repo's feature flag, or leave its
route unlinked. If a slice truly needs the previous one, say so in the plan and base its branch on that one;
prefer reordering over stacking.

A *wide* change (a rename, a shared type) is not a slice. Add the new form beside the old, move callers in
batches, remove the old one last, each its own PR.

A **stub slice** (blocked by a decision) is not built. It stays in the plan with the question it waits for.

## Loop

1. Worktree off the integration branch (OneSales: `dev`), tests first at the slice's seam, then the code. Use
   `dev-workflow` for the mechanics.
2. Seeded sample data only; the images end up in the PR.
3. For every state in the slice's matrix, shoot built-vs-mock-up with `slice_shots.py` (`--after` for pop-ups).
4. Look at each comparison. Fix what you can see is wrong before posting.
5. Commit with the repo's tool (OneSales: `just commit`), open the PR (`just pr-dev --label test-<area>`), then
   post the images: `bdt pr comment --screenshot a-compare.png --screenshot b-compare.png --message-file body.md`.
6. Tick the slice off in the spec's slice plan in the same PR.

## PR body

```markdown
## Slice <n>: <what the user can do>
Spec: <link>  Mock-up screens: <numbers>

### Built
- <behaviour, as the Given/When/Then it satisfies>

### Mock-up vs built
<the compare images; one line per difference and why: deck rule, existing component, data not yet available>

### States covered
<rows of the matrix: loading, empty, error, ... with a screenshot for each that differs visibly>

### Assumed (open questions touched)
- <default taken> - <question number in the spec>

### Not in this PR
- <next slice / deferred state>
```

## Reviewing the comparison

Sample data and fonts differ from the mock-up, so judge structure, wording, states and behaviour, not pixels.
Things worth flagging in the PR: a different column set, a missing state, an English label on a localised
screen, a number that does not match its definition in the spec.
