---
name: prek
plugin: coding
description: >
  Set up code formatting and pre-commit hooks using prek (fast Rust-based
  alternative to pre-commit) with prek.toml config. Use whenever the user
  wants to configure prek, add formatters, set up pre-commit hooks, add secret
  detection, or enforce code style. Triggers on "set up prek", "add
  formatting", "configure formatters", "pre-commit setup", "add ruff", "set up
  biome", "configure sqlfmt", "detect secrets". Works on new and existing
  projects. Always use when init-app-stack has just run.
---

# Prek — Pre-commit Formatter Setup

[prek](https://prek.j178.dev/) is a fast, Rust-native drop-in alternative to
pre-commit. It reads `prek.toml` and runs formatters automatically on staged
files at commit time.

**Formatters — all use 4 spaces, no tabs, line-length 120:**
- **Python**: ruff-check --fix + ruff-format (via astral-sh/ruff-pre-commit)
- **SQL**: `uv run sqlfmt` (local hook)
- **TypeScript/JS**: `bunx --bun @biomejs/biome check --write` (local hook, also lints
  and organizes imports)
- **Rust**: `cargo fmt --all` at commit, `cargo clippy ... -D warnings` at push (local hooks, see Step 3 and
  Step 4b)
- **YAML**: builtin check-yaml (if .yaml/.yml files present)
- **Secrets**: `detect-secrets` (reviewed `.secrets.baseline`) + `detect-private-key`, always
  included — see Step 6 and `references/secret-detection.md`.
- **File-size guard**: `scripts/check_files.py` (local hook, always included) — blocks
  commits containing files over a per-extension line-count limit, and (for `.sql`)
  forbidden join patterns. A BMS convention.

---

## Step 0: Ensure prek is installed

```bash
prek --version
```

If not installed, the simplest install for this stack is:

```bash
uv tool install prek
```

Other options: `brew install prek`, `winget install --id j178.Prek`, or download
binary from https://github.com/j178/prek/releases.

---

## Step 1: Detect file types in the project

```bash
find . -name "*.py"  -not -path "./.git/*" -not -path "./node_modules/*" | head -1
find . -name "*.sql" -not -path "./.git/*" | head -1
find . \( -name "*.ts" -o -name "*.tsx" -o -name "*.js" -o -name "*.jsx" \) \
  -not -path "./.git/*" -not -path "./node_modules/*" | head -1
find . \( -name "*.yaml" -o -name "*.yml" \) -not -path "./.git/*" | head -1
find . -name "Cargo.toml" -not -path "./.git/*" -not -path "*/target/*" | head -1
```

Include a repo/hook only when matching files exist. On a freshly scaffolded
project with no files yet, use the declared stack to decide.

---

## Step 2: Write scripts/check_files.py

Always write this file, regardless of detected file types — it's the file-size
and forbidden-pattern guard (a BMS convention), gated per-extension
by `LINE_LIMITS` so it's a no-op for extensions a project doesn't use.

```python
import pathlib
import re
import sys

# Regex to match forbidden patterns (case-insensitive)
# - RIGHT [OUTER] JOIN
# - [ANY] JOIN LATERAL or LATERAL [OUTER] JOIN
# - CROSS APPLY
FORBIDDEN_SQL_PATTERN = re.compile(
    r"(?i)(RIGHT\s+(OUTER\s+)?JOIN|JOIN\s+LATERAL|LATERAL\s+(OUTER\s+)?JOIN|CROSS\s+APPLY)"
)

# Line limits per file extension
LINE_LIMITS = {
    ".py": 1200,
    ".ts": 600,
    ".tsx": 900,
    ".vue": 900,
    ".sql": 1200,
    ".rs": 1000,  # code lines only, tests are counted separately (RUST_TEST_LINE_LIMIT)
    ".sh": 100,
    ".md": 1000,
}
RUST_TEST_LINE_LIMIT = 2000  # per .rs file, in addition to the 1000 code lines


def rust_line_counts(path, lines):
    """(code, test) line counts of a Rust file.

    Test lines are a whole file under `tests/` or named `*_test(s).rs`, and every `#[cfg(test)]` item: up to the closing
    brace at the attribute's own indentation (rustfmt layout), or the `;` of `#[cfg(test)] mod tests;`.
    """
    if "tests" in path.parts[:-1] or path.stem.endswith(("_test", "_tests")):
        return 0, len(lines)
    test = 0
    i = 0
    while i < len(lines):
        if not lines[i].strip().startswith("#[cfg(test)]"):
            i += 1
            continue
        indent = " " * (len(lines[i]) - len(lines[i].lstrip()))
        j = i + 1
        while j < len(lines) and lines[j].lstrip().startswith("#["):
            j += 1  # further attributes of the same item
        if j < len(lines) and lines[j].rstrip().endswith(";"):
            end = j
        else:
            while j < len(lines) and lines[j].rstrip() != indent + "}":
                j += 1
            end = min(j, len(lines) - 1)
        test += end - i + 1
        i = end + 1
    return len(lines) - test, test


def main():
    files = sys.argv[1:]
    if not files:
        return

    failed = False
    for file_path in files:
        path = pathlib.Path(file_path)
        if not path.is_file():
            continue

        # Ignore lock files and auto-generated code (e.g. openapi-ts output under lib/generated/)
        if (
            path.suffix == ".lock"
            or path.name.endswith(".lock.json")
            or ".generated." in path.name
            or ".gen." in path.name
            or "generated" in path.parts
        ):
            continue

        try:
            content = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            # Skip binary files or files with unknown encoding
            continue

        lines = content.splitlines()
        line_count = len(lines)
        extension = path.suffix

        # 1. Check for forbidden SQL patterns
        if extension == ".sql":
            matches = list(FORBIDDEN_SQL_PATTERN.finditer(content))
            if matches:
                failed = True
                print(f"Error: Forbidden SQL pattern found in {file_path}:")
                for match in matches:
                    line_no = content.count("\n", 0, match.start()) + 1
                    print(f"  Line {line_no}: '{match.group(0)}'")
                print("-" * 40)

        # 2. Check line count limits
        if extension == ".rs":
            code_lines, test_lines = rust_line_counts(path, lines)
            if code_lines > LINE_LIMITS[".rs"] or test_lines > RUST_TEST_LINE_LIMIT:
                failed = True
                print(
                    f"Error: File {file_path} too long ({code_lines} code lines, limit {LINE_LIMITS['.rs']}; "
                    f"{test_lines} test lines, limit {RUST_TEST_LINE_LIMIT})"
                )
                print("-" * 40)
        elif extension in LINE_LIMITS:
            limit = int(LINE_LIMITS[extension])
            if path.name.upper() == "AGENTS.MD":
                limit = 1000  # Special case for AGENTS.MD
            if path.name.startswith("test_") and extension in [".py", ".ts"]:
                # Allow 50% more lines for test files
                limit = int(limit * 1.5)
            if path.name.endswith(".py") and line_count < limit and line_count > 600:
                print(f"Warning: {file_path} has {line_count} lines, which is above 600. Consider refactoring.")
            if line_count > limit:
                failed = True
                print(f"Error: File {file_path} too long ({line_count} lines, limit is {limit} for {extension})")
                print("-" * 40)

    if failed:
        print("Refactor these files into smaller, nicely structured code, even if error was preexisting.")
        sys.exit(1)
    else:
        sys.exit(0)


if __name__ == "__main__":
    main()
```

Adjust `LINE_LIMITS` only if the user asks for different thresholds — don't
silently loosen them because a specific file is already over the limit.

---

## Step 3: Write prek.toml

Write `prek.toml` to the project root. The structure mirrors pre-commit's
`[[repos]]` / hooks model — each `[[repos]]` block is a hook source.

```toml
# prek.toml — pre-commit formatter configuration
# Install git hook: prek install
# Format all files: prek run --all-files

[[repos]]                                 # include only if .yaml/.yml present
repo = "builtin"
hooks = [
    { id = "check-yaml" },
]

[[repos]]                                 # include only if .py files present
repo = "https://github.com/astral-sh/ruff-pre-commit"
rev = "v0.16.9"                           # verify: https://github.com/astral-sh/ruff-pre-commit/releases
hooks = [
    { id = "ruff-check", args = ["--fix"] },
    { id = "ruff-format" },
]

[[repos]]                                 # include only if .py files present — warning only, never blocks
repo = "local"
hooks = [
    { id = "ruff-warn-any", name = "ruff warn: typing.Any (ANN401)", language = "system", entry = "uv run ruff check --select ANN401 --exit-zero --output-format concise", types = ["python"], verbose = true },
]

[[repos]]                                 # include only if .sql files present
repo = "local"
hooks = [
    { id = "sqlfmt", name = "sqlfmt", language = "system", entry = "uv run sqlfmt", files = '\\.sql$' },
]

[[repos]]                                 # include only if .ts/.tsx/.js/.jsx present
repo = "local"
hooks = [
    { id = "biome", name = "biome", language = "system", entry = "bunx --bun @biomejs/biome check --write", files = '\\.(ts|tsx|js|jsx|vue)$' },
]

[[repos]]                                 # include only if a Cargo.toml exists (Rust, Step 4b)
repo = "local"
hooks = [
    { id = "cargo-fmt", name = "cargo fmt", language = "system", entry = "cargo fmt --all", types = ["rust"], pass_filenames = false },
    { id = "cargo-clippy", name = "cargo clippy", language = "system", entry = "cargo clippy --workspace --all-targets --locked -- -D warnings", files = '(\.rs|Cargo\.(toml|lock)|rust-toolchain(\.toml)?|clippy\.toml)$', pass_filenames = false, stages = ["pre-push"] },
]

[[repos]]                                 # always include — file-size + forbidden-pattern guard
repo = "local"
hooks = [
    { id = "check-files", name = "Check File Quality", language = "system", entry = "uv run python scripts/check_files.py", types_or = [
        "sql",
        "python",
        "rust",
        "ts",
        "vue",
        "shell",
        "markdown",
    ] },
]

[[repos]]                                 # always include — secret detection (Step 6)
repo = "builtin"
hooks = [{ id = "detect-private-key" }]

[[repos]]                                 # always include; extend `exclude` with generated/huge data files (Step 6)
repo = "https://github.com/Yelp/detect-secrets"
rev = "v1.5.0"                            # verify: https://github.com/Yelp/detect-secrets/releases
hooks = [
    { id = "detect-secrets", args = ["--baseline", ".secrets.baseline"], exclude = "uv\\.lock|bun\\.lock|Cargo\\.lock|package-lock\\.json|pnpm-lock\\.yaml|yarn\\.lock|\\.lock\\.json$|\\.test_data\\.json$|^\\.secrets\\.baseline$" },
]
```

**Why ANN401 is a separate hook:** ruff has no warning severity — every
violation fails `ruff-check`. `ANN401` (`typing.Any`) is ignored in the lint
config and re-run by `ruff-warn-any` with `--exit-zero`, so it prints but never
blocks the commit. If the project uses FastAPI, uncomment `"FAST"` in `select` and
migrate dependencies to `Annotated[...]` (`FAST002`) — that also resolves `B008` on
`Depends()`/`Query()` defaults; alternatively set `extend-immutable-calls` under
`[tool.ruff.lint.flake8-bugbear]`. Always set an explicit `select`: ruff 0.16 widened its
default rule set, so unconfigured repos suddenly report far more.

**Tip on ruff rev**: run `uv run ruff --version` in the project to see the
installed version, then use the matching tag from the ruff-pre-commit releases.

**Rust hooks:** `cargo fmt --all` rewrites files like the other formatters (prek then fails the commit so you restage).
Clippy needs a compile, so it runs at `pre-push` instead of on every commit. `pass_filenames = false` because cargo works
on the whole workspace. Use `cargo fmt --all -- --check` instead where a hook must not modify files. The clippy hook matches
`Cargo.toml`, `Cargo.lock` and toolchain files too (a dependency or toolchain change can break the build without touching a
`.rs` file). The commands run from the directory of `prek.toml`: with the Cargo project in a sub-folder (`backend/Cargo.toml`)
add `--manifest-path backend/Cargo.toml` to both entries.

**Rust line limit:** `check_files.py` counts test lines separately: up to 1000 code lines and, in addition, 2000 test lines per
`.rs` file. Test lines are every `#[cfg(test)]` item and a whole file under `tests/` or named `*_test.rs` / `*_tests.rs`.

---

## Step 4: Update pyproject.toml

If `pyproject.toml` exists or Python files are present, add/merge these
sections. Don't overwrite keys the user already set:

```toml
[tool.ruff]
line-length = 120
indent-width = 4
target-version = "py314"
extend-exclude = ["*.md"]  # ruff 0.16 also lints/formats Python blocks in Markdown

[tool.ruff.lint]
select = [
    "E", "F", "I",   # pycodestyle, pyflakes, isort
    "UP",            # pyupgrade — X | None, modern syntax
    "B",             # bugbear — mutable defaults etc.
    "ANN",           # full type annotations
    "SIM", "C4",     # simplifiable code, needless comprehensions/casts
    "PERF", "FURB",  # needless loops, manual list/dict building
    "ASYNC",         # blocking calls inside async def
    "RUF",
    "N",             # PEP 8 naming
    "PTH",           # pathlib instead of os.path
    "TID",           # absolute imports only, banned APIs
    "RET", "PIE",    # consistent returns, misc simplifications
    "A",             # no shadowing builtins
    "T20",           # no print()  (per-file-ignore CLI scripts)
    "LOG",           # logging API misuse
    "DTZ",           # timezone-aware datetimes
    "FLY",           # f-string instead of str.join on literals
    "PLE", "PLW",    # pylint errors + warnings
    # "FAST",        # add only if the project uses FastAPI
]
ignore = ["ANN401"]  # `Any` is a warning via the ruff-warn-any hook, not an error

[tool.ruff.lint.flake8-tidy-imports]
ban-relative-imports = "all"

[tool.ruff.format]
indent-style = "space"
quote-style = "double"
line-ending = "auto"

[tool.sqlfmt]
line_length = 120
```

---

## Step 4b: Rust config (if a Cargo.toml exists)

Skip for non-Rust projects. Don't overwrite what the project already has. Three files at the workspace root
(next to the `Cargo.lock`, which stays committed):

```toml
# rust-toolchain.toml — one compiler for local runs and CI
[toolchain]
channel = "stable"                 # or a pinned version for reproducible CI
components = ["rustfmt", "clippy"]
```

```toml
# rustfmt.toml — same style as the other languages: 4 spaces, 120 columns
max_width = 120
```

```toml
# Cargo.toml — clippy lints once for the whole workspace; each member opts in with `[lints] workspace = true`
[workspace.lints.clippy]
all = { level = "warn", priority = -1 }   # `-D warnings` in the hook / CI makes them errors
```

A single-crate project uses `[lints.clippy]` directly. `bdt lint` checks for exactly these three things
(`rust-toolchain.toml`, clippy lints or `clippy.toml`, a `cargo fmt` hook in `prek.toml`).

---

## Step 5: Write biome.json

If TypeScript/JavaScript files are present, write `biome.json` to the project
root (skip if one already exists with different settings — ask first). Also
add `@biomejs/biome` as a dev dependency (`bun add -d @biomejs/biome`) if not
already present. Don't pin a version in the hook or `$schema`: `bunx` uses the
locally installed `@biomejs/biome` when there is one (always use the scoped name —
bare `biome` on npm is an unrelated package) and `$schema` points into
`node_modules` (adjust the path if the package lives in a subfolder such as
`frontend/`), so the lockfile is the source of truth. Upgrade with
`bun update @biomejs/biome && bunx biome migrate --write`. If a `biome.json` was already written by another skill (e.g.
`init-app-stack`), keep it as is:

```json
{
  "$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
  "vcs": {
    "enabled": true,
    "clientKind": "git",
    "useIgnoreFile": true
  },
  "files": {
    "includes": [
      "**/*.ts",
      "**/*.tsx",
      "**/*.js",
      "**/*.jsx",
      "**/*.json",
      "**/*.css",
      "!**/generated",
      "!**/*.generated.*",
      "!**/*.gen.ts",
      "!**/openapi.json",
      "!**/dist"
    ]
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 4,
    "lineWidth": 120
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "double",
      "semicolons": "always",
      "trailingCommas": "es5"
    }
  },
  "css": {
    "parser": {
      "tailwindDirectives": true
    }
  },
  "assist": {
    "actions": {
      "source": {
        "organizeImports": "on"
      }
    }
  },
  "linter": {
    "enabled": true,
    "rules": {
      "preset": "recommended",
      "correctness": {
        "noUnusedImports": "error",
        "noUnusedVariables": "error",
        "noUnusedFunctionParameters": "error",
        "noUnusedPrivateClassMembers": "error"
      },
      "suspicious": {
        "noExplicitAny": "error",
        "noConsole": "error",
        "noEvolvingTypes": "error",
        "noDoubleEquals": "error",
        "useAwait": "error"
      },
      "style": {
        "noNonNullAssertion": "error",
        "noParameterAssign": "error",
        "noUselessElse": "error",
        "useConst": "error",
        "useTemplate": "error",
        "useImportType": "error",
        "useExportType": "error",
        "useNodejsImportProtocol": "error",
        "useConsistentArrayType": {
          "level": "error",
          "options": {
            "syntax": "shorthand"
          }
        },
        "useConsistentTypeDefinitions": {
          "level": "error",
          "options": {
            "style": "interface"
          }
        },
        "useShorthandFunctionType": "error",
        "useDefaultParameterLast": "error",
        "useNamingConvention": {
          "level": "error",
          "options": {
            "strictCase": false,
            "conventions": [
              { "selector": { "kind": "objectLiteralProperty" }, "formats": ["camelCase", "snake_case", "CONSTANT_CASE", "PascalCase"] },
              { "selector": { "kind": "typeProperty" }, "formats": ["camelCase", "snake_case", "CONSTANT_CASE", "PascalCase"] },
              { "selector": { "kind": "classProperty" }, "formats": ["camelCase", "snake_case", "CONSTANT_CASE", "PascalCase"] }
            ]
          }
        }
      },
      "complexity": {
        "noForEach": "error",
        "useFlatMap": "error",
        "useOptionalChain": "error",
        "useArrowFunction": "error",
        "noUselessTernary": "error",
        "noExcessiveCognitiveComplexity": {
          "level": "error",
          "options": {
            "maxAllowedComplexity": 15
          }
        }
      },
      "performance": {
        "noAccumulatingSpread": "error",
        "noDelete": "error"
      },
      "nursery": {
        "noFloatingPromises": "error",
        "noMisusedPromises": "error",
        "useAwaitThenable": "error"
      }
    }
  }
}
```

Notes on the rule choices:

- Every rule is `error`; Biome supports `"warn"` per rule if a rule needs to be
  softened (unlike ruff). `noExplicitAny` stays an error — use `unknown` or a generic.
- `noNonNullAssertion` cannot be satisfied "with a comment": narrow the value or
  `throw` instead.
- `noFloatingPromises`, `noMisusedPromises` and `useAwaitThenable` are `nursery`
  (type-aware) rules that may be renamed between releases — after upgrading Biome,
  re-run `biome migrate`.
- If the project already has Biome formatter settings (indent, line width), keep them
  instead of forcing 4 spaces / 120 — reformatting every file is not worth it.
- `useNamingConvention` (with `strictCase: false`, so `userID` is fine) allows `snake_case` for object/type/class properties, since
  API payloads (FastAPI/Pydantic) are snake_case; without this it dominates the report.
- Generated code (`*.generated.*`, `*.gen.ts`, `generated/`) is excluded in `files.includes`.
- `useFilenamingConvention` is deliberately off: TanStack Router's `__root.tsx` /
  `$id.tsx` route files violate it. `useExplicitType` is off because it flags every
  React component.
- The `recommended` preset also enables React/a11y/hooks rules when React is used.

If the project already has an eslint config (`.eslintrc*` or
`eslint.config.*`), migrate it instead of hand-writing rules:

```bash
bunx @biomejs/biome migrate eslint --write
bunx @biomejs/biome migrate prettier --write
```

then remove the old `eslint`, `prettier`, and related plugin dependencies and
config files.

---

## Step 6: Secret detection baseline and CI

The hooks from Step 3 need a baseline, and CI must run them on pull requests. Details, pitfalls and the exact
Azure DevOps / GitHub Actions step: [references/secret-detection.md](references/secret-detection.md). In short:

1. List tracked files over ~800 KB and exclude generated/vendored data in the hook's `exclude` and the scan (a single huge
   JSON/CSV makes the scan run 15+ minutes), then
   `uvx detect-secrets scan --exclude-files '<regex>' > .secrets.baseline`.
2. `git add .secrets.baseline prek.toml` **before** `prek run` (an unstaged baseline makes the hook error out).
3. Triage the findings without printing values. Harmless ones are fine in the baseline; real-looking secrets stay
   *unaudited*, are reported to the user (file:line + type) and should be rotated, never waved through.
4. Add the `update-secrets-baseline` / `check-secrets` just recipes if the project has a `justfile`.
5. If the project has a pipeline that validates PRs, add the "Secret detection (prek)" step from the reference (PR builds
   scan changed files, nightly/manual builds everything). Do not invent a pipeline when there is none: tell the user.

---

## Step 7: Install the git hook

```bash
prek install
prek install --hook-type pre-push     # only with the Rust clippy hook (Step 3)
```

This writes `.git/hooks/pre-commit` automatically — no manual hook file needed.

---

## Step 8: Run formatters on all existing files

```bash
prek run --all-files
prek run --all-files --stage pre-push     # Rust: the clippy hook only runs at pre-push
```

If a tool is missing (prek not found, uv not installed, bunx not available),
report it clearly and suggest the install command. Don't fail silently.

---

## After setup — tell the user

- Which hooks were installed and why (based on detected file types)
- `prek run --all-files` runs all commit hooks manually on every file (`--stage pre-push` for the pre-push ones)
- The git hook fires automatically on `git commit`
- What was added/merged into `pyproject.toml` (and, for Rust, `rust-toolchain.toml`, `rustfmt.toml`, the clippy lints)
- Secret detection: the baseline size, which findings (file:line + type, no values) look real and need rotating, and
  whether a CI step was added (or why not)
