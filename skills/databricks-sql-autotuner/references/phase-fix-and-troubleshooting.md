# Databricks SQL Autotuner — Fix Mode, Report Templates & Troubleshooting

## Phase Fix — Diagnose and repair broken SQL  *(only when GOALS = fix)*

> Skip Phases 2b, 3.3, 4, 5, and 5b entirely. After Phase Fix, jump straight to the SQL Fix Report below.

The user has a SQL query that fails to run — syntax error, cast failure, column resolution error,
type mismatch, or similar. Produce a corrected query that executes cleanly with no change to intended logic.

### Fix.1 — Capture the error

Run `EXPLAIN EXTENDED` to get Spark's analysis error before touching any data:

```bash
$TUNE \
  --profile <PROFILE> \
  --cluster-id <CLUSTER_ID> \
  --original @$QUERY_FILE \
  --catalog <CATALOG> \
  --schema <SCHEMA> \
  --explain-only
```

If `EXPLAIN` succeeds but the query fails at runtime (e.g., cast error on real values), run a `SELECT ... LIMIT 1` to surface the runtime error.

| Error class | Spark error pattern | Common cause |
|:------------|:--------------------|:-------------|
| `ParseException` | `extraneous input`, `mismatched input`, `no viable alternative` | Syntax error — missing keyword, wrong parentheses, invalid token |
| `AnalysisException` | `cannot resolve`, `Column not found`, `ambiguous reference` | Unknown column, wrong alias, missing table reference |
| `AnalysisException` | `cannot up cast`, `cannot cast`, `data type mismatch` | Type mismatch in `JOIN ON`, `UNION ALL` columns, or `CASE` branch |
| `AnalysisException` | `Table or view not found` | Wrong catalog/schema, typo in table name |
| `SparkException` at runtime | `NumberFormatException`, `DateTimeException`, `ArithmeticException` | Bad cast on real data (e.g., non-numeric string cast to INT) |
| `AnalysisException` | `Hint not found`, `Invalid hint` | Bad SQL hint — wrong table alias or unsupported hint |

### Fix.2 — Identify root cause and fix

| Error | Fix |
|:------|:----|
| `cannot resolve 'col'` | Check table aliases and column names; add the correct table prefix |
| `ambiguous reference to 'col'` | Prefix with table alias: `t.col` instead of `col` |
| `cannot up cast string to int` | Add explicit `TRY_CAST(col AS INT)` or fix the upstream type |
| `data type mismatch: UNION ALL` | All SELECT lists must have matching types — add `CAST(col AS type)` |
| `data type mismatch: JOIN ON` | Join keys must share a type — add `CAST(left_key AS type_of_right_key)` |
| `::` type cast syntax | Databricks uses `CAST(x AS type)`, not PostgreSQL `::type` syntax |
| `extraneous input` near keyword | Missing comma, misplaced `AND`, or reserved word used as alias — quote the alias |
| `Table or view not found` | Check `CATALOG.SCHEMA.table` — verify with `SHOW TABLES IN <schema>` |
| `NumberFormatException` at runtime | Use `TRY_CAST` instead of `CAST` to handle malformed values gracefully |
| `INTERVAL` syntax error | Databricks uses `INTERVAL '30' DAYS` or `INTERVAL 30 DAYS`, not `INTERVAL '30 days'` |
| `DateTimeException` | `TO_DATE` / `TO_TIMESTAMP` format string must match actual data format |

Make the **minimal surgical change** that fixes the error without altering intent. Don't refactor, optimize, or reformat unrelated lines. Write the corrected query back to `$QUERY_FILE`.

### Fix.3 — Verify

Re-run `EXPLAIN EXTENDED` (must succeed cleanly), plus `SELECT ... LIMIT 1` if it was a runtime error. Repeat Fix.2 → Fix.3 up to 3 attempts before surfacing the remaining issue.

```bash
$TUNE \
  --profile <PROFILE> \
  --cluster-id <CLUSTER_ID> \
  --original @$QUERY_FILE \
  --catalog <CATALOG> \
  --schema <SCHEMA> \
  --explain-only
```

### Fix.4 — Commit

```bash
git add $QUERY_FILE
git commit -m "sql-fix: <one-line description of what was broken and how it was fixed>"
```

## Report Templates (Phase 6)

### SQL Fix Report (`GOALS = fix`)

```markdown
## SQL Fix Report

### Error diagnosed
<exact error message from Spark>

### Root cause
<one sentence: what was wrong and why>

### Fix applied
<diff of what changed — show before/after lines>

### Verification
EXPLAIN EXTENDED: PASS (no errors)
[Optional] LIMIT 1 test: PASS

### Fixed SQL
<corrected query>
```

### SQL Tuning Report (speed / simplicity)

First run `cat $RESULTS_FILE` and `git log --oneline <baseline-sha>..HEAD`, then present:

```markdown
## SQL Tuning Report

### Run summary
- Attempts: N total / K kept / M discarded
- Baseline: X.XXs -> Best: X.XXs (X.Xx speedup)

### Attempt log
| # | Mean (s) | Speedup | Status | Description |
|---|----------|---------|--------|-------------|

### Query plan bottlenecks (original)
<key findings from EXPLAIN>

### Optimizations applied (kept only)
1. <change — what + why>

### Original SQL / Optimized SQL
<queries>

### Final benchmark
| Variant | Mean (s) | Std (s) | Runs |
|---------|----------|---------|------|

Speedup: X.Xx | Statistically significant: yes/no
Validation: PASS — N rows, identical results

### Conclusion
<one paragraph: what changed, why it helped, any caveats>

### Additional recommendations (outside SQL scope)
<Z-ordering, ANALYZE TABLE, cluster sizing, etc. — if applicable>

### Run-level review
| Axis | Score (1-10) | Notes |
|------|--------------|-------|
| Soundness | | Are speedups real or cluster variance artifacts? |
| Quality | | Would a DBA approve the optimized query? |
| Significance | | Is the speedup worth the added SQL complexity? |
| Completeness | | Were the most promising plan bottlenecks addressed? |

Flags: fragile speedups (e.g., BROADCAST near threshold), unexplored directions, inspector-rejected attempts worth revisiting, cluster warm-up bias.
```

## Troubleshooting

| Error | Fix |
|:------|:----|
| `Cannot configure default credentials` | Re-authenticate: `databricks auth login --profile <PROFILE>` |
| `discover.py` prints `needs_profile` or `needs_cluster` | Normal — re-run with the missing `--profile` or `--cluster-id` flag |
| `Cluster not found` | Verify cluster ID: `python3 $SKILL_DIR/scripts/discover.py --profile <PROFILE>` |
| Version mismatch | Ensure `DBR_VERSION` from `discover.py` matches installed `databricks-connect` |
| `.venv_autotuner` import errors | Delete the venv and re-run `env_setup.py` |
| `init_run.py` branch already exists | Pass a different `--run-id` or delete the branch first |
| Query fails with `ParseException` / `AnalysisException` | Use `--goals fix` — diagnoses and repairs without benchmarking |
| Validation diff on floats | May be floating-point non-determinism — check with `ROUND()` or cast to `DECIMAL` |
| `.collect()` fails with `>4 GiB` / driver OOM | Add `--timing-count` (wraps timing in `COUNT(*)`), or `--global-temp` for very large sets |
| Hint parse error in `UNION ALL` | Move hint to outermost `SELECT` (see Phase 4 restriction) |
| Session UDF not found | Create `udf_setup.py` with a `register_udfs(spark)` function |
