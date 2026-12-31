# Autoresearch — Parallel Runs & Domain Metric Reference

## Parallel Autoresearch (via `git worktree`)

Run independent scopes concurrently on isolated branches and working directories:

```bash
RUN_ID_A="<goal-a>"   # e.g. etl-runtime
RUN_ID_B="<goal-b>"   # e.g. ty-errors

git worktree add ../<repo>-${RUN_ID_A} -b autoresearch/${RUN_ID_A}
git worktree add ../<repo>-${RUN_ID_B} -b autoresearch/${RUN_ID_B}
```

| Rule | Reason |
| ---- | ------ |
| Non-overlapping `IN_SCOPE` | Prevents merge conflicts between concurrent loops |
| One worktree per run | Isolates `HEAD`, index, and edits completely |
| Separate `RESULTS_FILE` per run | Keyed by `RUN_ID` — no collision |
| Merge order | Merge the larger win first; re-baseline the second before merging |
| Cleanup | `git worktree remove ../<repo>-${RUN_ID}` (add `--force` + `git branch -D` if no win) |

List active worktrees with `git worktree list`.

## Domain Reasoning Vocabulary

| Domain | Keywords for hypotheses |
| ------ | ----------------------- |
| **Python perf** | bottleneck, hot path, cache locality, allocation pressure, GIL contention, vectorize, amortize |
| **SQL perf** | cardinality, selectivity, partition pruning, predicate pushdown, shuffle, skew, broadcast threshold |
| **ML training** | learning rate schedule, gradient norm, batch size saturation, overfitting signal, regularization strength |
| **Test coverage** | uncovered branch, edge case, boundary condition, error path, mock boundary |
| **Memory** | peak allocation, fragmentation, object lifetime, reference cycle, weak reference |
| **General** | invariant, precondition, tight loop, early exit, short-circuit, amortized cost |

## Domain Metric Quick-Reference

### Python Runtime
```bash
hyperfine --warmup 3 'python my_script.py'                          # parse "mean" (lower is better)
python -m timeit -n 100 -r 5 "import my_module; my_module.run()"
python -m cProfile -s cumtime my_script.py 2>&1 | head -20
```

### Python Memory
```bash
python -c "
import tracemalloc, my_module
tracemalloc.start()
my_module.run()
current, peak = tracemalloc.get_traced_memory()
print(f'peak_kb={peak/1024:.1f}')
"                                                                   # parse peak_kb= (lower is better)
```

### pytest
```bash
pytest --tb=no -q 2>&1 | tail -1                                    # "X passed" (higher is better)
pytest --cov=src --cov-report=term-missing --tb=no -q 2>&1 | grep "TOTAL"
pytest --tb=no -q 2>&1 | grep "passed"                              # duration (lower is better)
```

### ty
```bash
uv run ty check 2>/dev/null | grep -c "^error\["                    # lower is better
```

### SQL (PostgreSQL)
```bash
psql $DATABASE_URL -c "EXPLAIN (ANALYZE, FORMAT JSON) <query>" \
  | python -c "import sys,json; d=json.load(sys.stdin); print(d[0]['Execution Time'])"
pgbench -c 5 -T 30 $DATABASE_URL 2>&1 | grep "tps ="
```

### Machine Learning
```bash
python train.py --epochs 10 2>&1 | grep "val_loss" | tail -1        # lower is better
python -c "
from sklearn.model_selection import cross_val_score
import numpy as np, my_model, my_data
X, y = my_data.load()
print(f'f1={cross_val_score(my_model.build(), X, y, cv=5, scoring=\"f1_macro\").mean():.4f}')
"                                                                   # higher is better
```

### Spark / Databricks (via Spark Connect)
See the **spark-connect** skill for setup details.
```bash
hyperfine --warmup 1 'uv run python notebooks/my_pipeline.py'       # warmup=1 to limit cluster cost
uv run python -c "
from utils.databricks import get_spark_session
spark = get_spark_session()
n = spark.sql('''SELECT COUNT(*) as n FROM my_catalog.my_schema.my_table WHERE condition''').collect()[0]['n']
print(f'metric={n}')
"
uv run python -c "
import mlflow
run = mlflow.tracking.MlflowClient().search_runs(['<exp_id>'], order_by=['metrics.val_f1 DESC'], max_results=1)[0]
print(f'val_f1={run.data.metrics[\"val_f1\"]:.4f}')
"
```
Constraints: cold starts take ~1–2 min; allow `2× baseline` timeout; prefer `spark.sql(...)` over DataFrame API; fail fast if `DATABRICKS_CLUSTER_ID` or `DATABRICKS_PROFILE` is unset.

## Results TSV Format

Filename: `autoresearch-<run-id>.tsv` (5 tab-separated columns):

```text
experiment	commit	metric	status	description
0	a1b2c3d	142.3	baseline	unmodified code
1	b2c3d4e	138.1	keep	replace list comprehension with generator
2	c3d4e5f	145.0	discard	switch to numpy vectorization (slower on small data)
3	d4e5f6g	0.0	crash	add numba jit (import error, unfixable)
4	e5f6g7h	131.4	keep	cache repeated db lookups with lru_cache
5	f6g7h8i	128.9	inspector-reject	inline dict — metric +2% but +40 LOC unmaintainable
```
