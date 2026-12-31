# Python testing playbook

HTTP-first (real FastAPI app + real `pgdevkit` Postgres) and Playwright E2E in [SKILL.md](../SKILL.md) still apply. This playbook covers what example tests miss: fast affected-only local loops, property and stateful invariants, real-Postgres concurrency tests, boundary fakes, and on-demand audits.

## 1. Fast local loop and affected tests (`uv` + `ruff` + `ty` + `pytest`)

Run static checks first, then only the tests for what changed:

```bash
uv run ruff check && uv run ty check
uv run pytest path/to/test_file.py
uv run pytest --lf --lfnf=none  # rerun only failures (plain --lf runs all if last run had 0 failures)
```

When a repo's root `tests/conftest.py` boots Postgres or a `TestClient` via `autouse=True` session fixtures, iterate fast on pure property tests with `uv run pytest --noconftest path/to/test_file.py` (then run normal `pytest` afterwards).

In CI, select areas via `bdt ci plan` (`test-<area>` labels) rather than running everything locally.

**Skip `pytest-testmon`:** it traces only in-process Python execution. `.sql` migrations, `.test_data.json` seed files, frontend bundles, and separately running Playwright servers are invisible to it, so it can silently skip tests that should fail. In multi-member `uv` workspaces, single-rootdir tracking also misses cross-member edits.

## 2. Property-based and stateful tests (`hypothesis`)

Use `@given` only for real invariants: parsers, pricing and rounding, caps and quotas, deduplication, permissions, and state transitions — not plain CRUD.

- **Good properties:** round-trip (`decode(encode(x)) == x`), idempotence (`f(f(x)) == f(x)`), conservation (totals before == totals after), bounds/caps, and differential oracle (`new(x) == old(x)`). Never reimplement the function under test.
- **Keep `@given` pure:** function-scoped pytest fixtures run **once per test**, not once per example, so DB state leaks between examples. If an example must touch Postgres, isolate each example explicitly and lower `@settings(max_examples=25, deadline=None)`.
- **Sync functions + `asyncio.run` + `unittest.mock.patch`:** Hypothesis cannot decorate `async def` functions directly under `pytest-asyncio`, and function-scoped pytest fixtures (including `monkeypatch`) trigger Hypothesis's `function_scoped_fixture` health check. Write a synchronous `def test_...(...) -> None:`, call `asyncio.run(...)` inside the body for async code, and use `unittest.mock.patch` / `contextlib.ExitStack` inside the body.
- **Float bounds & subnormals:** always pass `allow_nan=False, allow_infinity=False` to `st.floats(...)` (or `st.decimals(..., allow_nan=False, allow_infinity=False)` for exact money math) with realistic finite bounds. Subnormal floats (e.g. `2.225e-311`) can expose real division-to-`inf` bugs that crash JSON serialization — guard divisions with `math.isfinite`.
- **CI determinism:** Hypothesis auto-detects Azure DevOps (`TF_BUILD=True`) and enables `derandomize=True` automatically.
- **Stateful lifecycles:** use `RuleBasedStateMachine` only for real multi-step workflows (offers, approvals, task queues) checked against a small `dict`/`set` oracle. Clean up in `teardown()`.
- **Pin counterexamples:** turn every discovered failure into `@example(...)`. Never commit `@reproduce_failure`.

```python
from hypothesis import example, given, strategies as st

@given(items=st.lists(st.integers(min_value=0, max_value=100), max_size=20))
@example(items=[])
def test_apply_cap_never_exceeds_limit(items: list[int]) -> None:
    result = allocate_with_cap(items, cap=5)
    assert len(result) <= 5
```

## 3. Concurrency and race tests (real Postgres)

The hardest effects in BMS Python apps live inside Postgres (MVCC, row locks, unique constraints), not in-memory Python event loops. Skip immature `asyncio` simulators (`detloop`, `seedloop`) for DB-backed apps.

- Use **two real connections** against **committed** rows (a rolled-back transaction fixture hides uncommitted data from the second connection).
- Coordinate overlap with `asyncio.Barrier` or `threading.Barrier` (or deterministic lock-wait checks) — never fixed `sleep()` delays. Repeat the race check across runs/examples since a barrier alone does not guarantee DB scheduling overlap.
- Clean up explicitly in `finally` / teardown and assert the final DB state (e.g., exactly one claim, no double insert, invariant intact).

## 4. Planted-bug check (mandatory)

For every property, state-machine, or race test:

1. Temporarily break one line in the code under test (flip `<` to `<=`, drop a lock or guard).
2. Run the test and confirm it fails for the right reason.
3. Revert that edit manually (never `git stash` or `git checkout`).
4. Re-run and verify green.

A test you have not seen fail proves nothing.

## 5. Boundary fakes, time, and files

- **External boundaries (`Protocol` + `ty`):** define ERP, mail, LLM, and object-storage boundaries as `typing.Protocol` interfaces so `ty` verifies conformance statically. Inject lightweight stateful fakes via FastAPI `Depends` / `dependency_overrides`. **Never fake Postgres.**
- **Time:** pass `now: datetime` into pure functions, override a clock dependency for handlers, backdate rows in Postgres for SQL `now()`, and use Playwright `page.clock` in E2E. Only add `time-machine` when none of those fit.
- **Files:** use pytest's built-in `tmp_path`. Skip `pyfakefs`.

## 6. On-demand and nightly audits

Keep these out of blocking PR gates and avoid bloating `pyproject.toml`:

- **OpenAPI fuzzing (`schemathesis`):** run against a disposable DB with external services faked and a real auth header. Start with `--checks not_a_server_error` (`uvx` ignores `pyproject.toml`'s `exclude-newer` cooldown, so pin versions or set `UV_EXCLUDE_NEWER`):
  ```bash
  uvx --exclude-newer "5 days" schemathesis==<pinned> run http://localhost:8000/openapi.json \
    --checks not_a_server_error --include-method GET --max-examples 20 \
    -H "Authorization: Bearer $TEST_TOKEN"
  ```
- **Order independence (`pytest-randomly`):** `UV_NO_BUILD=1 uv run --no-sync --with pytest-randomly pytest --randomly-seed=1 path/to/tests` (`--no-sync` avoids unwanted workspace rebuilds; `UV_NO_BUILD=1` keeps it wheel-only).
- **Scoped mutation checks (`mutmut`):** `uv run --with mutmut ...` (must run inside the project env so it can import the app; see [consolidate-tests](../../consolidate-tests/SKILL.md)).

## Avoid by default

- **`crosshair-tool` / `hypothesis-crosshair`:** pulls heavy `z3-solver`, breaks across CPython bytecode updates, and is blind to Postgres and Rust/C extensions (`pydantic-core`, `psycopg`).
- **`rpytest` / `karva`:** plugin compatibility gaps with `pytest-asyncio`, `pytest-env`, and `pytest-playwright`.
- **Repo-wide Ruff `TID251` bans on `datetime.now` / `open`:** `per-file-ignores` disables the *entire* `TID251` rule (weakening existing `sqlalchemy` / `uvicorn` bans), not a single API. Use Ruff's `DTZ` rules for timezone-aware datetimes.
- **CI wheel rule:** before adding any test dependency to `pyproject.toml`, verify prebuilt wheels exist for the pinned Python (`UV_NO_BUILD=1` on CI) and respect `exclude-newer = "5 days"`. If a repo has an optional non-CI dependency group with a git sdist (e.g. a translation tool), run `uv lock` normally and verify wheel-only CI compatibility with `UV_NO_BUILD=1 uv sync --frozen --group dev --group test`.
