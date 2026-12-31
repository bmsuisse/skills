---
name: databricks-sql-autotuner
description: >
  Use when optimizing, benchmarking, or fixing slow or broken Databricks / Spark
  SQL queries. Triggers: "/databricks-sql-autotuner", "optimize this SQL",
  "tune my Databricks query", "AnalysisException", "ParseException".
compatibility: Requires databricks CLI (authenticated) and Python 3.9+.
---

# Databricks SQL Autotuner

Analyze, rewrite, validate, and benchmark SQL queries against a live Databricks cluster. Only accept rewrites that produce **identical results** and a **statistically meaningful speedup**.

## Examples

```text
/databricks-sql-autotuner "SELECT o.order_id, SUM(l.amount) FROM orders o JOIN lines l ON o.id = l.order_id GROUP BY o.order_id"
/databricks-sql-autotuner --cluster-id 0408-195905-abc --goals speed --runs 5 @queries/slow_report.sql
/databricks-sql-autotuner --goals speed,simplicity @queries/slow_report.sql
/databricks-sql-autotuner --goals fix @queries/broken_report.sql
/databricks-sql-autotuner --cluster-id 0408-195905-abc --catalog sales --schema prod @queries/slow_report.sql
```

## Reference Files

| File | When to read |
|:-----|:------------|
| [`references/spark-sql-hints.md`](references/spark-sql-hints.md) | Considering `BROADCAST`/`MERGE`/`SHUFFLE_HASH`/`REBALANCE` hints or `UNION ALL` scoping |
| [`references/spark-sql-perf-tuning.md`](references/spark-sql-perf-tuning.md) | AQE behavior, partition tuning, statistics, and SQL-level optimization checklist |
| [`references/optimization-patterns.md`](references/optimization-patterns.md) | Start of Phase 4 and view-target joins (view inlining, skew salting, CTEs, Photon, UDFs, strategy priority) |
| [`references/sql-coding-guidelines.md`](references/sql-coding-guidelines.md) | Writing/rewriting SQL (naming, joins, CTEs, aliases, keys) |
| [`references/phase-fix-and-troubleshooting.md`](references/phase-fix-and-troubleshooting.md) | When `GOALS = fix`, writing Phase 6 reports, or hitting CLI/validation/OOM errors |

## Phase 0 — Parse Input

Options (all optional — skip discovery where supplied):
`--cluster-id`, `--cluster-name`, `--profile`, `--catalog`, `--schema`, `--runs` (default `3`), `--goals` (`speed` default | `simplicity` | `speed,simplicity` | `fix`), `--query <sql|@file>`, `--optimized <path>`, `--timing-count`, `--global-temp`, `--compare-strategy` (`full` | `extend` | `checksum` | `row_hash`).

| Strategy | Table size | Mechanism |
|:---------|:-----------|:----------|
| `full` (default) | Small–medium | `EXCEPT ALL` symmetric diff |
| `extend` | Medium | `EXCEPT ALL` via on-cluster global temp tables |
| `checksum` | Large | `SUM` + `COUNT` per numeric/boolean column |
| `row_hash` | Huge | `SUM(xxhash64(all_cols))` single pass |

**Phase skips:** For `fix`, run Phases 1, 2, 3 (error capture), **Phase Fix** (in [`references/phase-fix-and-troubleshooting.md`](references/phase-fix-and-troubleshooting.md)), and Phase 6 (fix report) — skip Phases 2b, 3.3, 3.4, 4, 5, 5b.

## Phase 1 — Environment Discovery

```bash
python3 $SKILL_DIR/scripts/discover.py \
  [--profile <PROFILE>] \
  [--cluster-id <CLUSTER_ID> | --cluster-name <NAME>]
```

Auto-selects single profile/RUNNING cluster; otherwise returns `needs_profile`/`needs_cluster`. Record `profile`, `cluster_id`, `dbr_version`, `catalog`, `schema`. Ask for `N_RUNS` (default 3) and confirm summary. If unauthenticated, run `databricks auth login --profile <name>`.

## Phase 2 — Environment Setup

```bash
SKILL_DIR="$(git rev-parse --show-toplevel 2>/dev/null || echo "$HOME")/.claude/skills/databricks-sql-autotuner"
python3 "$SKILL_DIR/scripts/env_setup.py" --dbr-version <DBR_VERSION> --profile <PROFILE> --cluster-id <CLUSTER_ID>
VENV_PYTHON=".venv_autotuner/bin/python"   # Windows: .venv_autotuner\Scripts\python.exe
TUNE="$VENV_PYTHON $SKILL_DIR/scripts/tune.py"
```

## Phase 2b — Branch & Baseline

```bash
$VENV_PYTHON $SKILL_DIR/scripts/init_run.py \
  --profile <PROFILE> --cluster-id <CLUSTER_ID> --original <@FILE_OR_INLINE_SQL> \
  [--optimized <out.sql>] [--run-id <slug>] [--n-runs <N_RUNS>] \
  [--catalog <CATALOG>] [--schema <SCHEMA>] [--timing-count] [--global-temp]
```

Creates branch `sql-tune/<run-id>`, excludes TSV/log from git, runs baseline attempt `0`, and returns `run_id`, `baseline_mean_s`, `original_file`, `query_file`, `results_file`, `log_file`, `branch`.

## Phase 3 — Query Analysis

```bash
$TUNE --profile <PROFILE> --cluster-id <CLUSTER_ID> --original "<QUERY_OR_@FILE>" --catalog <CATALOG> --schema <SCHEMA> --explain-only
# Only when physical metadata answers an open question from EXPLAIN:
$TUNE --profile <PROFILE> --cluster-id <CLUSTER_ID> --catalog <CATALOG> --schema <SCHEMA> --table-stats <TABLE1> [<TABLE2> ...]
```

Key signals: `BroadcastNestedLoopJoin` (cartesian/missing key), `SortMergeJoin` (`sizeInBytes < 200 MB` → candidate `BROADCAST`), heavy `Exchange`/skew (cardinality, salting, `IS NOT NULL`), `FileScan` missing `PartitionFilters`, `SubqueryAlias` (view → inspect `SHOW CREATE TABLE`), `IN (subquery)` (→ `EXISTS`/semi-join), `ObjectHashAggregate`/`ArrowEvalPython` (non-Photon), stale stats (`DESCRIBE` ≠ `COUNT(*)`).

**Questioner & attack plan (3.3–3.4):** Trace plan cost, data shapes, implicit assumptions, missing pushdowns, and hidden views. Before editing, write a numbered attack plan naming **what**, **why**, and **expected effect**.

## Phase 4 — SQL Optimization

> **Output contract:** Plain SQL string only — same columns, order, types, and output. SQL hints (`/*+ BROADCAST(...) */`) allowed; no SQL comments. Never include `spark.conf.set(...)`, PySpark API calls, or DDL (`ALTER TABLE`, `OPTIMIZE`, `ZORDER`, `VACUUM`, `ANALYZE TABLE`); list those separately under "Additional recommendations".

- Allowed: join rewrites/reordering, CTEs, window functions, predicate pushdown, `GROUP BY ALL`, replacing UDFs with built-ins, view inlining as CTE, `EXISTS`/semi-join, skew salting, optimizer hints.
- **CRITICAL (`UNION ALL`):** Place optimizer hints on the **outermost `SELECT` only** — Spark disallows hints inside `UNION ALL` CTE branches.

## Phase 5 & 5b — Validate, Benchmark & Autonomous Loop

Commit `$QUERY_FILE` **before** benchmarking, then run continuously until interrupted:

```bash
git add $QUERY_FILE && git commit -m "sql-tune: attempt <N> — <description>"
$TUNE --profile <PROFILE> --cluster-id <CLUSTER_ID> \
  --original @$ORIGINAL_FILE --optimized @$QUERY_FILE \
  --catalog <CATALOG> --schema <SCHEMA> --n-runs <N_RUNS> > $LOG_FILE 2>&1
# When goals include simplicity:
python3 "$SKILL_DIR/scripts/complexity.py" --json $QUERY_FILE > complexity.json
```

Loop per attempt: **Question → Think → Score (impact/feasibility/novelty, avg ≥ 5) → Reflect → Edit (one idea) → Commit → Run → Measure → Inspect → Decide → Log**.

**Inspector checklist (required before keeping):**
- `validation.passed = true`, `statistically_significant = true` (non-overlapping CIs), no semantic drift (columns/types/NULLs).
- One focused rewrite, readable DBA-approved SQL, hints match real table sizes, no benchmark gaming, accurate commit message, genuine speedup.

**Decision:**
- `speed`: keep if `mean_s` improved + significant + Inspector `PASS`/`WARN`.
- `simplicity`: keep if complexity dropped + validation passes + Inspector `PASS`.
- `speed,simplicity`: Phase 1 speed; Phase 2 simplify while `mean_s <= BEST_MEAN * 1.10`.
- Otherwise revert (`git checkout HEAD $QUERY_FILE`); log `inspector-reject` when metric improved but Inspector failed. Append `<N>\t<sha>\t<mean_s>\t<speedup_or_score>\t<status>\t<description>` to `$RESULTS_FILE`.

## Phase 6 — Report

Follow the Fix or Tuning report template (including Run-level review) in [`references/phase-fix-and-troubleshooting.md`](references/phase-fix-and-troubleshooting.md).
