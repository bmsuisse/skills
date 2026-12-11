# Spec template

Put the spec where the repo keeps specs, in its naming and header style (OneSales: `docs/specs/YYYY-MM-DD-<topic>-design.md`
with a Date / Status header and numbered sections). If the repo has none, use this structure as is.

```markdown
# <Topic>: spec

**Date:** YYYY-MM-DD   **Status:** draft | agreed | building | done   **Sources:** mock-up <name/version>, decks <names, dates>

## 1. Problem
The user's problem in their terms, and who has it.

## 2. Solution
What the user can do afterwards, in a paragraph. V1 scope (from the decks) and what is explicitly not in it.

## 3. User stories
Numbered, "As a <role>, I want <thing>, so that <benefit>". Cover every in-scope screen and state; long is fine.

## 4. Screens
One subsection per in-scope screen: mock-up screen number, status (built / partly / missing), then
- the state matrix (see screen-checklist.md),
- behaviour as Given/When/Then, one testable statement each,
- data (source, formula, definition) and permissions,
- where it differs from the mock-up, with the reason.

## 5. Decisions
What was decided and by whom, with the answer from the grill. Definitions and formulas live here once, and the
screens refer to them.

## 6. Test seams
One seam per slice, as high as possible, confirmed with the user. What a good test looks like here (external
behaviour, not internals) and the existing tests to copy from.

## 7. Slice plan
| Slice | Screens / states | Delivers (user can...) | Depends on | Test area | Status |
|-------|------------------|------------------------|------------|-----------|--------|
Stub slices are marked "blocked by decision <n>". Order: prefactoring first, then vertical slices a user can try.

## 8. Out of scope
## 9. Open questions
Each with the default the build assumes, so that the answer is a one-line change later.
```

No file paths and no code in the spec; they go stale. Exception: a schema or state machine that says a decision
more exactly than prose, trimmed to the decision.
