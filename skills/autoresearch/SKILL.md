---
name: autoresearch
plugin: coding
description: >
  Use when running an autonomous iterative optimization loop against a measurable
  metric (Python runtime, SQL latency, coverage, ty errors, ML loss/F1, memory,
  or PySpark). Triggers: "autoopt", "autoresearch", "hill-climb this", "run
  experiments". Not for one-shot fixes or tasks without a metric.
compatibility: Requires git (project must be a git repository) and terminal access.
---

# Autoresearch — Autonomous Iterative Optimization

Hypothesize, edit, measure, keep or revert autonomously until interrupted or the budget runs out. Inspired by [Karpathy's autoresearch](https://github.com/karpathy/autoresearch).

> [!IMPORTANT]
> Every experiment is committed before running and reverted on failure. The branch only ever advances on real improvements.

## Reference Files

- [`references/domain-playbooks.md`](references/domain-playbooks.md) — Parallel `git worktree` runs, domain reasoning vocabulary, metric command quick-reference (Python, pytest, `ty`, SQL, ML, Spark Connect), and TSV format.
- [`references/reporting-and-cleanup.md`](references/reporting-and-cleanup.md) — Phase 4 results report, run-level review rubric, artifact cleanup, next steps, and branch lifecycle.

## Phase 1 — Setup (Interactive)

Confirm all parameters with the user in a summary table before touching code (do not skip or assume):

| Parameter | What to ask |
| --- | --- |
| **Goal** | Execution time, memory, pytest pass rate, `ty` errors, SQL latency, ML metric, bundle size |
| **Metric command** | Exact command, parse rule (regex/line/JSON path), direction (`lower_is_better` / `higher_is_better`) |
| **Scope** | `IN_SCOPE` files/dirs allowed to edit; `OUT_OF_SCOPE` off-limits |
| **Constraints** | E.g., no new deps, tests green, public API stable, `ty` clean, max time/run |
| **Web search** | `yes`, `ask`, or `no` (default `no`) |
| **Max experiments** | Integer count or `unlimited` |
| **Simplicity policy** | Default: simpler beats marginally faster; removing code while holding metric wins |

See [`references/domain-playbooks.md`](references/domain-playbooks.md) for ready-made metric commands and parallel worktree setup.

## Phase 2 — Branch & Baseline

1. Choose slug `RUN_ID`, set `RESULTS_FILE="autoresearch-${RUN_ID}.tsv"` and `LOG_FILE="autoresearch-${RUN_ID}.log"`.
2. Create branch `git checkout -b autoresearch/${RUN_ID}` and read all in-scope files.
3. Write TSV header (`experiment\tcommit\tmetric\tstatus\tdescription`) and append both filenames to `.git/info/exclude` (never modify tracked files).
4. Run `METRIC_COMMAND`, record experiment `0` as `baseline`, and report `Baseline: [metric] = [value]. Run ID: <run-id>. Starting experiment loop.`

## Phase 3 — Experiment Loop

Run continuously (stop only at `MAX_EXPERIMENTS` or user interrupt):

1. **Question:** Profile current state — diff awareness, where time/cost lives, prior TSV trends (2+ keeps → probe deeper; 3+ discards → pivot; crash → structural issue).
2. **Think:** Form hypothesis `"X should improve Y because Z."` using domain keywords from [`references/domain-playbooks.md`](references/domain-playbooks.md). Follow strategy priority: (1) low-hanging fruit, (2) double down on winners, (3) diversify after 3–5 discards, (4) combine winners, (5) simplify while holding metric, (6) larger algorithmic changes.
3. **Score** *(skip on #1)*: Rate Impact, Feasibility, Novelty (1–10 each). Proceed if average ≥ 5.
4. **Reflect:** Check assumptions, prior failures in TSV, local optima, and unmeasured regressions.
5. **Edit:** One focused change inside `IN_SCOPE` only.
6. **Commit:** `git add <IN_SCOPE> && git commit -m "experiment: <short description>"`.
7. **Run & Measure:** Execute `METRIC_COMMAND > $LOG_FILE 2>&1` (kill and treat as crash if > `2× baseline` duration). On crash read last 50 lines.
8. **Inspect:** All must pass to keep — metric improved (or held if simplifying), minimal single idea, no test/`ty` regressions, proportional complexity, reviewable, no hardcoded benchmark gaming, accurate description, gain is real (not noise).
9. **Decide:**
   - Improved + Inspector PASS → keep (`status = keep`).
   - Same/worse → `git reset HEAD~1 && git restore <IN_SCOPE>` (`status = discard`).
   - Metric up + Inspector FAIL → revert (`status = inspector-reject`).
   - Crash → up to 2 quick fixes (amend + re-run), else revert (`status = crash`).
10. **Log:** Append `<N>\t<commit>\t<value>\t<status>\t<description>` to `$RESULTS_FILE`.

**Constraint enforcement:** Re-run required test suites and `uv run ty check` after each change when constrained; revert on regression even if the primary metric improved.

## Phase 4 — Report & Cleanup

Follow [`references/reporting-and-cleanup.md`](references/reporting-and-cleanup.md) for the results report, 4-axis run-level review, cleanup prompt, PR checklist, and branch lifecycle.

## Key Principles

| Principle | Why |
| --- | --- |
| Measure everything | Unmeasured changes are guesses |
| Revert failures | Only verified wins survive on the branch |
| Stay autonomous | Keep iterating within budget without pausing |
| Simplicity costs | Weigh every added line against the gain |
| Log everything | The TSV is the durable research journal |
