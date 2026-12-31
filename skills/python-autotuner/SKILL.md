---
name: python-autotuner
description: >
  Use when optimizing, benchmarking, simplifying, or fixing slow or broken
  Python files or functions. Triggers: "/python-autotuner", "optimize this Python",
  "make this function faster", "reduce complexity", "SyntaxError", "TypeError".
compatibility: Requires Python 3.10+, uv. ruff/ty/pytest/pytest-benchmark installed via uv if missing.
---

# Python Autotuner

Analyze, rewrite, validate, and benchmark Python code locally. Every accepted change must keep all tests green; speed wins require non-overlapping CIs, and quality wins must lower ruff violations, `ty` errors, or complexity score.

## Examples

```text
/python-autotuner mymodule/processor.py
/python-autotuner --function parse_records --n-runs 5 mymodule/parser.py
/python-autotuner --goals quality mymodule/utils.py
/python-autotuner --goals simplicity mymodule/complex_logic.py
/python-autotuner --explain-only mymodule/processor.py
/python-autotuner --goals fix mymodule/broken_parser.py
```

## Bundled Scripts (`<skill-dir>/scripts/`)

| Script | Purpose |
|:-------|:--------|
| `scripts/complexity.py` | AST complexity score (`LOC + nesting*10 + cyclomatic*5`; `--json`) |
| `scripts/benchmark.py` | `timeit` benchmark via `benchmark_spec.py` (mean/std/CI, speedup; `--json`) |
| `scripts/check_quality.py` | Runs `ruff` + `ty` and outputs structured JSON |

## Reference Files

- [`references/analysis-and-rewrite-catalog.md`](references/analysis-and-rewrite-catalog.md) — Read during Phases 3–4 for `cProfile` template, Questioner prompts, allowed/disallowed rewrites, and strategy priority.
- [`references/fix-mode-and-troubleshooting.md`](references/fix-mode-and-troubleshooting.md) — Read when `GOALS = fix`, generating Phase 6 reports, or hitting tool/baseline errors.

## Phase 0 — Parse Input

Options: `--function <name>`, `--goals <speed,quality|simplicity|fix>` (default `speed,quality`), `--n-runs <n>` (default `3`), `--test-file <path>`, `--explain-only`.

**Goal-gating:**
- `quality` only: skip benchmark & profiling (Phases 2.3, 3.3).
- `simplicity` only: skip benchmark, `ruff`, `ty`, profiling (Phases 2.3, 3.1–3.3).
- `speed` only: skip `ruff`/`ty` (Phases 3.1–3.2).
- `fix`: skip Phases 2.3–2.5 and 3.3–3.5; jump to **Phase Fix** in [`references/fix-mode-and-troubleshooting.md`](references/fix-mode-and-troubleshooting.md).

## Phase 1 — Environment Check

Verify `python3`, `uv`, `ruff`, `ty`, `pytest`, and `pytest-benchmark` (install missing CLI tools via `uv tool install ruff ty` and pytest packages via `uv pip install pytest pytest-benchmark`). Stop and report if any fail.

## Phase 2 — Baseline

1. **Find tests** (`tests/test_<stem>.py`, `test_<stem>.py`, `tests/<stem>_test.py`; ask if missing).
2. **Run pytest** (`pytest "$TEST_FILE" -v`). Stop if baseline fails.
3. **Benchmark** *(if `speed` in goals)*: require `benchmark_spec.py` next to target (create if missing with realistic inputs and `BENCHMARKS = {"fn1": lambda: fn1(_INPUT)}`), then run `python3 "$SKILL_DIR/scripts/benchmark.py" --file "$TARGET_FILE" [--function "$TARGET_FUNCTION"] --n-runs "$N_RUNS" --json`.
4. **Quality** *(if `quality` in goals)*: `python3 "$SKILL_DIR/scripts/check_quality.py" --file "$TARGET_FILE" --json`.
5. **Complexity** *(if `simplicity` in goals)*: `radon cc "$TARGET_FILE" -s -j 2>/dev/null || python3 "$SKILL_DIR/scripts/complexity.py" --file "$TARGET_FILE" --json`.
6. **Branch & backup**: create `py-tune/<stem>-<timestamp>` and copy `$TARGET_FILE` to `$ORIGINAL_BACKUP`. Print summary and confirm (or stop after Phase 3.6 if `--explain-only`).

## Phase 3 — Analysis

Run `ruff check "$TARGET_FILE" --output-format=json`, `ty check "$TARGET_FILE"`, `cProfile` (if `speed`), and `complexity.py --per-function --json`. Consult [`references/analysis-and-rewrite-catalog.md`](references/analysis-and-rewrite-catalog.md) for the Questioner checklist and profiling snippet. Write a numbered **attack plan** (what, why, expected effect) and confirm before editing.

## Phase 4 — Rewrite

One focused change per attempt. For `quality`, run `ruff check "$TARGET_FILE" --fix` as attempt #1 before manual edits. Respect allowed/disallowed rules in [`references/analysis-and-rewrite-catalog.md`](references/analysis-and-rewrite-catalog.md).

## Phase 5 — Validate, Benchmark & Autonomous Loop

Commit before measuring:

```bash
git add "$TARGET_FILE" && git commit -m "py-tune: attempt <N> — <description>"
pytest "$TEST_FILE" -v 2>&1
python3 "$SKILL_DIR/scripts/benchmark.py" --file "$TARGET_FILE" --test-file "$TEST_FILE" [--function "$TARGET_FUNCTION"] --n-runs "$N_RUNS" --json
python3 "$SKILL_DIR/scripts/check_quality.py" --file "$TARGET_FILE" --json
python3 "$SKILL_DIR/scripts/complexity.py" --file "$TARGET_FILE" --json
```

Loop: **Question → Think → Score (impact/feasibility/novelty, avg ≥ 5) → Reflect → Edit → Commit → Validate → Benchmark → Inspect → Decide → Log** (`py-tune-results.tsv`: `N sha mean_ms ruff ty complexity status description`).

**Inspector checklist:** metric improved (or held during simplification), one focused idea, proportional complexity delta, reviewable, no benchmark gaming, green tests / no type regressions, no `# noqa`, accurate commit message, real delta.

**Keep/revert:** Keep only when active goals improve (non-overlapping CIs for `speed`) AND Inspector passes (`PASS`/`WARN`). Otherwise `git checkout HEAD "$TARGET_FILE"` (log `inspector-reject` if metric rose but Inspector failed). Stop after 2 consecutive failed attempts per remaining goal, when all goals are met, or on user interrupt.

## Phase 6 — Report

Use the Fix or Autotuner report template (including Run-level review) in [`references/fix-mode-and-troubleshooting.md`](references/fix-mode-and-troubleshooting.md).
