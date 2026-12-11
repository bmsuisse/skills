---
name: mockup-to-spec
plugin: dev-workflow
description: >
  Turn a UI mock-up (clickable HTML, screenshots) plus requirement decks into a spec and screenshot-backed PRs
  for an existing app. Use for "implement this mock-up", "mock-up to spec", "what's missing vs the mock-up",
  or when requirements arrive as pptx/HTML. Not for one page: `design-review`.
---

# Mock-up to spec

A mock-up shows what a screen looks like and nothing else: not the rules, who may do what, where the data
comes from, or what happens after a click. Agents fill that gap with guesses, which is why the build "looks right
and works wrong". This skill closes the gap in order: read the inputs cheaply, compare with what the repo already
has, ask only the questions that block, write one spec, then build in small slices that each arrive as a PR with
the mock-up and the built screen side by side.

Phases 1-3 change nothing in the repo. Stop for the user's go after each phase: every later phase is built on the
last one, so a wrong turn found late costs the most.

Work folder: `scratch/mockup-spec/` in the target repo. Keep it out of git without touching tracked files: if
`git check-ignore scratch` says no, add `scratch/` to `.git/info/exclude`. Each phase writes a file there, so a
resumed session continues from the files and not from memory. `<skill>` in the commands below is this skill's
own folder (where this SKILL.md is).

## 1. Read the inputs without reading them

A mock-up is often one 40 MB HTML file (fonts and a runtime per screen) and a deck is 20 to 80 slides. Do not
open either. Scripts reduce them to files you read in pieces (a deck already given as text or Markdown needs no
script):

```bash
uv run <skill>/scripts/crawl_mockup.py mockup.html --out scratch/mockup-spec/mockup
python3 <skill>/scripts/deck_text.py *.pptx --out scratch/mockup-spec/decks
```

The crawl writes `index.md` (one row per screen, with where its links lead) and, per screen, a screenshot, the
visible text, the accessibility tree and the list of buttons, inputs and links. Read `index.md` first, then a
screen's folder only when you work on that screen. Decks: grep the `.md` files for screen numbers and for
`Must|Should|Could|Not in V1|open|decision|KPI`, then read the slides around the hits.

The crawl never clicks, so pop-ups and tabs (a label such as "+ new task pop-up") are not in it. Look at those in
a browser (`playwright-cli`) when the screen's slice comes up. Without it, click through with a short
`uv run --with playwright python` script, or ask the user for a screenshot of that state; if you can do neither,
mark the state "unchecked" in the table and say so.

Ask which source wins when they disagree. In practice it is the decks for scope and rules and the mock-up for
layout and wording, but the user decides, and the answer goes at the top of the screen table.

## 2. Screen table: scope and gap

Build `scratch/mockup-spec/screens.md`, one row per screen:

| # | Screen | Scope (from the decks) | Built? | Route / page in repo | Open decisions | Slice |
|---|--------|------------------------|--------|----------------------|----------------|-------|

- **Scope**: the deck's priority for the screen (Must, Should, Could, Not in V1) and its pillar, with the slide
  number. A screen the decks put outside V1 gets no slice, whatever the mock-up shows.
- **Slice**: a short id (S1, S2, ...) shared with the plan in step 4; blank for out-of-scope screens.
- **Built?**: *built*, *partly* (say what is missing) or *missing*; *built, to verify* when the repo copy lacks
  what the check needs (no tests, no translations source) and you say so. How to decide, and which repo files to read:
  `references/repo-discovery.md`. For 20 or more screens, hand batches of about five to sub-agents (step 2 only)
  with that file and a fixed JSON answer; check a few answers yourself against the code, since a sub-agent
  that says "built" on a filename match is the usual error.
- **Contradictions**: where the mock-up's sample numbers or wording disagree with the decks (a visit target of 16
  vs 18, a 7 vs 14 day follow-up), list them under the table. Each one is a question for step 3.

Checkpoint: show the table and ask whether the scope and the built/missing calls match what the user knows.
If the user asked for the open questions in the same breath ("what do you need from me"), send steps 2 and 3 as
one message; the spec and any code still wait for the answers.

## 3. Decisions and the grill

Collect what the screens cannot tell you, from `references/screen-checklist.md` (validation, permissions, data
source, states, what happens after each action) and from the decks' own open decisions. Keep two lists:

- **Blocking**: the answer changes what gets built or its data model (a definition, a formula, a role rule).
- **Non-blocking**: a default is cheap to change later (button order, a threshold held in settings).

Ask only the blocking ones, in rounds of at most six; more than that and the answers get careless. Per question: the question, your recommended answer, and why, phrased so
that "yes" accepts it. Put everything you can learn from the repo or the decks into the question as a fact
(never ask what a grep answers). Defer the rest by writing the default you will use into the spec and listing it
under Open questions. A screen whose slice cannot start without an unanswered blocking decision becomes a **stub
slice** marked "blocked by decision"; it is never built on a guess.

Use the repo's vocabulary: terms from `PRODUCT.md`, `translations.toml` and the existing specs, so the spec and the
code name things the same way.

Checkpoint: the answers, the defaults you will assume, and the stub slices.

## 4. The spec

Write one spec in the repo's own spec folder and format (`references/spec-template.md`): problem, solution,
user stories, one section per screen (its states as a matrix, behaviour as Given/When/Then), decisions, test
seams, out of scope, open questions, and the **slice plan**.

- Rules in EARS or Given/When/Then, one testable statement each. "Shows the quote" is not testable; "Given 7
  quotes are due, when the page loads, then the header tile reads 7" is.
- Propose **one** test seam per slice, as high as possible (usually the API or the page, not a function), and
  confirm it with the user. The fewer seams, the less the tests break on refactors.
- No file paths or code in the spec: they are out of date within a week. Link to the mock-up screen number.
- The slice plan, not a tracker, carries the order. Create tracker items only if the user asks.

Checkpoint: the user reviews the spec. Commit it on its own branch and open it as a PR if the repo works that way,
so that comments land on the text.

## 5. One slice, one PR

Take slices in plan order. Rules and the PR body template: `references/slice-pr.md`. In short:

1. Worktree off the integration branch, then build the slice the repo's way (`dev-workflow`, tests first at the
   agreed seam). A slice is vertical: schema, API, page and tests for a thing a user can do, small enough to
   review in one sitting.
2. Run the app on seeded sample data, never production data: the screenshots go into the PR.
3. Shoot the built screens next to the mock-up:

   ```bash
   uv run <skill>/scripts/slice_shots.py --crawl scratch/mockup-spec/mockup \
     --base-url http://localhost:5173 --screen 04=/quotes/follow-up --out scratch/mockup-spec/shots/04
   ```

   `--after "04=<selector>"` clicks once before the shot, for a pop-up or tab state; shoot every state in the
   screen's matrix that the slice covers.
4. Open the PR and post the images with `bdt pr comment --screenshot <png>` (repeatable). Say where the build
   differs from the mock-up and why, which defaults it assumed, and which open question it touches.

Look at the comparison yourself before posting. A wrong sidebar, a missing column or an English label on a German
screen is yours to fix; the reviewer should be judging the product, not catching what you could see.

## What not to do

- Do not read the mock-up HTML or a whole deck into context.
- Do not let sub-agents interview the user or write the spec. Each hand-off loses detail; the main agent holds the
  decisions.
- Do not copy the mock-up's sample numbers into code or tests; they are illustrations, and the decks may
  disagree with them.
- Do not call a slice done because it looks like the screenshot. It is done when its scenarios pass at the agreed
  seam and the states in its matrix are covered.
