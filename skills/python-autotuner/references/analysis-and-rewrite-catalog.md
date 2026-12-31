# Python Autotuner — Profiling, Questioner & Rewrite Catalog

## Profiling to Find Hotspots (Phase 3.3)

Use `cProfile` before benchmarking to pinpoint where time is actually spent:

```bash
python3 -m cProfile -s cumulative "$TARGET_FILE" 2>&1 | head -30
```

If the file isn't directly runnable:

```python
import cProfile, io, importlib.util, pstats

spec = importlib.util.spec_from_file_location("target", "<TARGET_FILE>")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

pr = cProfile.Profile()
pr.enable()
mod.<function>(<args>)
pr.disable()

s = io.StringIO()
pstats.Stats(pr, stream=s).sort_stats("cumulative").print_stats(15)
print(s.getvalue())
```

| Signal | What to look for |
|:-------|:----------------|
| Slow loop | `for x in list` where comprehension or `map()` suffices |
| Repeated computation | Invariant value computed inside a loop — hoist out |
| Unnecessary copies | List/dict rebuilt each call — use in-place ops |
| String concatenation in loop | Use `str.join()` or `io.StringIO` |
| Sorting without key | `sorted(items, key=lambda x: x.val)` vs `operator.attrgetter` |
| N+1 pattern | Nested loop lookup — index in a `dict` or `set` |
| Pure Python numeric loop | Replace with `sum()`, `max()`, comprehension, or existing numpy |

## Questioner — Structured Profiling (Phase 3.5)

Record `QUESTIONER_NOTES` before writing the attack plan:
1. Where is time actually spent (surprise `__hash__`, `copy.deepcopy`, etc.)?
2. What data shapes drive performance (empty, single, large inputs)?
3. What implicit invariants exist (sorted input, unique keys, non-null)?
4. What does `ty` flag (type confusion causing coercions or redundant checks)?
5. What patterns repeat across functions?

Domain vocabulary: *hot path, tight loop, vectorize, amortize, peak allocation, coercion overhead, dynamic dispatch, invariant, early exit, cache locality, hash collision*.

## Allowed & Disallowed Rewrites (Phase 4)

**Allowed:**
- List comprehensions, `map()`, `filter()` replacing slow loops
- `dict`/`set` for O(1) lookups instead of `list.index()`
- Hoisting loop-invariant computations outside loops
- `str.join()` instead of repeated concatenation
- Type annotations (fixes `ty` errors safely)
- `ruff check --fix` first for auto-fixable violations
- Early returns / guard clauses to flatten deep nesting
- Extracting repeated expressions to variables
- `operator.attrgetter`/`itemgetter` instead of trivial lambdas
- `collections.Counter`, `itertools`, `functools.cache`

**Disallowed:**
- Breaking function signatures used by tests
- Changing behavior for any tested input
- Adding new dependencies not already in the project
- Modifying test files

## Strategy Priority by Goal

**Speed:**
1. Fix N+1 / repeated lookup patterns (highest leverage)
2. Hoist loop-invariant computations
3. Replace Python loops with built-ins / comprehensions
4. Switch to more efficient data structures

**Quality:**
1. `ruff check --fix` as attempt #1
2. Manual ruff fixes by severity (`B > E > W > C`)
3. Add annotations for `ty` errors (signatures → return types → locals)
4. Fix logic-dependent `ty` errors

**Simplicity:**
1. Flatten deepest nesting first (early returns, guard clauses)
2. Extract repeated expressions
3. Split high-cyclomatic functions into smaller helpers
4. Remove dead code
