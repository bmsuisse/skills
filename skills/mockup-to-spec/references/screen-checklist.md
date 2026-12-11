# Per-screen checklist

A mock-up answers "what does it look like". For each screen in scope, get the rest from the decks, the repo and,
for what remains, the user. Walk the screen top to bottom; each element should end up in one of the answers below.

## Questions (ask only what the decks and repo cannot answer)

1. **Rules**: for each input, which values are valid, what is the error text, and when does validation fire?
   For each computed number: the formula, the period and the source (a tile that says "56%" needs a definition).
2. **Who**: which roles see the screen, and which may do each action? What does a user without rights see (hidden,
   disabled, an explanation)?
3. **Data**: where does each field and list come from (table, integration, calculation)? Sort, filter, paging,
   and the source of truth when two systems disagree.
4. **Aftermath**: after each action, where does the user land, what is saved, what is logged or notified, and
   what can be undone?
5. **States**: the matrix below.

Also: limits (rows, text length), time zones and currencies, what the mock-up's sample data is *not* (a rule).

## State matrix

One row per state that can occur. A state that cannot occur gets "n/a" and a reason, so that nobody has to wonder.
Precedence when several apply: error, loading, empty, ready.

| State | Trigger | What shows (copy, tone) | Actions available | Scenario |
|-------|---------|-------------------------|-------------------|----------|
| Loading | request in flight | skeleton, no spinner > 300 ms | none | |
| Empty (never had data) | zero rows, no filter | explanation + the next step | primary action | |
| Empty (filtered) | zero rows, filter on | "no match", clear-filter | clear filter | |
| Error | request failed | what failed, retry | retry | |
| Partial failure | one sub-call failed | the rest stays usable | retry that part | |
| No permission | role lacks right | hidden or explained | none | |
| Read-only | locked record | values, no inputs | none | |
| Ready | data present | the mock-up | per screen | |

## Cross-screen matrices (when a screen set shares entities)

- **CRUD matrix**: rows are screens or actions, columns are entities, cells are C/R/U/D/List. An entity with no
  "C" anywhere, or no screen that reads it, is a finding.
- **Role x action matrix**: who may do what; the source for the permission scenarios.

## Writing the requirement

Prefer one testable sentence per rule:

- **Event**: WHEN the user marks a quote lost THEN the system requires a lost reason.
- **State**: WHILE a quote is older than the outdated threshold the system shows it under "Outdated".
- **Unwanted**: IF the credit limit source is unavailable THEN the tile shows "n/a" and the page still loads.
- **Scenario**: Given 7 quotes are due, when the page loads, then the "Follow-up due" tile reads 7.

If you cannot write the test for a sentence, it is a wish: ask or drop it.
