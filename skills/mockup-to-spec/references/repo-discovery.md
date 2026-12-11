# Built or missing: the gap check

Goal: for each in-scope screen, say *built*, *partly* or *missing*, with evidence, so the spec covers only the
delta. Evidence is a file you read, never a guess from a name.

## What to read, in this order

1. The repo's own page list, if it has one (`docs/PAGES.md` or similar): the intended screens and routes.
2. The router: which routes exist and which component each one loads.
3. The page component: is it substantive (data, states, actions) or a stub with a heading?
4. The translations source: do the screen's labels exist? Missing labels are a strong sign of "missing" even when a
   route exists.
5. The existing specs and plans (`docs/specs`, `docs/plans`, `specs/`): does one already cover the screen, and what
   status does it carry (a draft that is half built is "partly")?
6. The design docs (`DESIGN.md`, `PRODUCT.md`): the tokens and shared components the slice must reuse.
7. The tests for the area: what behaviour is already pinned.

For *partly*, write what is missing in terms of the screen (a column, a state, an action), not a file.

If the repo copy you were given lacks some of these (no tests, no translations source), do not mark a screen
*built* on the rest: write *built, to verify* and name what you could not check.

## Evidence format

One line per screen in `screens.md`: `built|partly|missing - <route> - <what you saw>`. Example:
`partly - /quotes - list and status filter exist; no lost-reason pop-up, no hit-rate tile`.

## OneSales

`docs/PAGES.md`, `frontend/src/router.tsx` (a `createRoute` per page, `lazyPage(X)`), `frontend/src/pages/`,
`translations.toml` (UI strings, four languages; `frontend/src/locales/*.json` are generated), `docs/specs/`,
`docs/plans/`, `specs/`, `DESIGN.md`, `PRODUCT.md`. Tests live in `tests/{unit,integration,e2e}/<area>/`; a PR
needs a `test-<area>` label (`just test-areas` lists them), so name the area in each slice.

## Sub-agent batch brief (step 2 only)

Give each helper: the screens (numbers and their `scratch/.../<screen>/text.txt`), this file, and a fixed answer:
`[{"screen": "04", "status": "partly", "route": "/quotes", "evidence": "...", "missing": ["..."]}]`. It reads, it
does not edit. Spot-check at least one "built" per batch against the code.
