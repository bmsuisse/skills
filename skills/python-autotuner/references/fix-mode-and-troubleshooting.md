# Python Autotuner — Fix Mode, Report Templates & Troubleshooting

## Phase Fix — Diagnose and repair broken Python  *(only when GOALS = fix)*

> Skip Phases 2.3–2.5, 3.3–3.5, and the Phase 5 loop. Jump straight to the Python Fix Report below.

### Fix.1 — Capture the error

```bash
python3 -c "import ast; ast.parse(open('$TARGET_FILE').read()); print('syntax ok')"
python3 -c "import importlib.util; s=importlib.util.spec_from_file_location('m','$TARGET_FILE'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)" 2>&1
pytest "$TEST_FILE" -x --tb=short 2>&1 | head -50
ty check "$TARGET_FILE" 2>&1
```

| Error class | Caught by | Common cause |
|:------------|:----------|:-------------|
| `SyntaxError` / `IndentationError` | `ast.parse` | Typo, missing colon, mismatched parens, mixed tabs/spaces |
| `ImportError` / `ModuleNotFoundError` | import | Missing dep, wrong module name, circular import |
| `NameError` | runtime / pytest | Variable used before assignment, typo |
| `TypeError` | runtime / pytest | Wrong arg count/type, unexpected `None` |
| `AttributeError` | runtime / pytest | Wrong type, misspelled attribute, `None` propagated |
| `ValueError` | runtime / pytest | Bad unpack count, `int('abc')`, invalid enum |
| `KeyError` | runtime / pytest | Missing dict key — needs `.get()` or check |
| `RecursionError` | runtime / pytest | Missing/unreachable base case |
| ty `error[possibly-unbound]` | ty | Assigned inside `if`, used outside |
| ty `error[invalid-argument-type]` | ty | Wrong argument type at call site |

### Fix.2 — Apply minimal surgical fix

Fix one error at a time (syntax → import → runtime): count parens for `SyntaxError`, extract backslashes out of f-strings, normalize indentation, `uv add` missing deps or fix import paths, add `None` guards or `.get()`, and fix base cases. Do not optimize or reformat unrelated code.

### Fix.3 — Verify

```bash
python3 -c "import ast; ast.parse(open('$TARGET_FILE').read()); print('syntax ok')"
pytest "$TEST_FILE" -x --tb=short 2>&1
```

Repeat Fix.2 → Fix.3 up to 5 iterations; if still failing, stop and explain clearly.

### Fix.4 — Commit

```bash
git add "$TARGET_FILE"
git commit -m "py-fix: <what was broken> — <what was changed>"
```

## Report Templates (Phase 6)

### Python Fix Report (`GOALS = fix`)

```markdown
## Python Fix Report

### Error diagnosed
<error class, message, file, line>

### Root cause
<one sentence>

### Fix applied
<before/after lines>

### Verification
pytest: PASS (N passed) | Syntax check: clean

### Fixed code
<corrected section>
```

### Python Autotuner Report (speed / quality / simplicity)

Run `cat py-tune-results.tsv` and `git log --oneline <baseline-sha>..HEAD`, then present:

```markdown
## Python Autotuner Report

### Run summary
- Attempts: N total / K kept / M discarded | File: <TARGET_FILE> | Branch: <BRANCH>

### Metrics: baseline -> final
| Metric | Baseline | Final | Delta |
|--------|----------|-------|-------|
| Speed (ms) | | | |
| Ruff violations | | | |
| ty errors | | | |
| Complexity | | | |
| LOC | | | |

### Attempt log / Analysis / Optimizations applied (kept only) / Final code diff / Conclusion / Remaining issues

### Run-level review
| Axis | Score (1-10) | Notes |
|------|--------------|-------|
| Soundness | | Real improvements vs measurement noise? |
| Quality | | Senior-engineer approvable diff? |
| Significance | | Gain justifies complexity? |
| Completeness | | Most promising directions explored? |

Flags: fragile improvements, unexplored directions, inspector-rejected retries, benchmark overfitting.
```

## Troubleshooting

| Error | Fix |
|:------|:----|
| `Tests fail at baseline` | Fix the code first — autotuner requires green tests |
| `No test file found` | Pass `--test-file path/to/test_file.py` explicitly |
| `ruff` / `ty` not found | `uv tool install ruff` / `uv tool install ty` |
| `benchmark_spec.py` not found | Create next to target file (template in `SKILL.md` Phase 2.3) |
| `BENCHMARKS dict is empty` | Add at least one `name: lambda: fn(args)` entry |
| `radon` not found | `uv tool install radon` — or use bundled `scripts/complexity.py` |
| `--explain-only` made no edits | Expected — stops after Phase 3 |
| Code errors at baseline | Use `--goals fix` |
| Revert fails | Restore from `cp "$ORIGINAL_BACKUP" "$TARGET_FILE"` |
| Stat sig unclear | Increase `--n-runs` (with `< 5`, CI overlap is common) |
