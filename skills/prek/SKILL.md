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
- **File-size guard**: `bdt check-files` (local hook, always included, Step 2) — blocks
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

## Step 2: Make `bdt check-files` available

The file-size and forbidden-pattern guard is `bdt check-files` from
[bmsdna-devtools](https://github.com/bmsuisse/devtools#bdt-check-files) (>= 1.14.0); there is no script to copy
into the project. Always include it: limits are per extension, so it's a no-op for extensions a project doesn't use.

```bash
uv add --dev "bmsdna-devtools>=1.14.0"        # Python projects: the hook runs `uv run bdt check-files`
```

A project without a `pyproject.toml` (Rust, TypeScript only), or one that supports Python older than 3.14 (bmsdna-devtools
needs 3.14), uses `uvx --python 3.14 --from "bmsdna-devtools>=1.14.0" bdt check-files` as the hook entry instead.

Defaults: `.py` 1200, `.ts` 600, `.tsx`/`.vue` 900, `.sql` 1200, `.md` 1000, `.sh` 100, `.rs` 1000 code lines plus 2000 test
lines; `test_*.py`/`test_*.ts` 50% more, `AGENTS.md` 1000; no `RIGHT JOIN` / `JOIN LATERAL` / `CROSS APPLY` in `.sql`; lock
files and generated code are skipped. Change a limit or exclude legacy folders only when the user asks, in
`[tool.bdt.check_files]` (`line_limits`, `rust_test_lines`, `exclude`; `bdt.toml` or Cargo metadata work too), never by
silently loosening it because a file is already over.

**Migrating a repo that has `scripts/check_files.py`:** point the hook at `bdt check-files`, delete the script, and carry
its customised limits over (for example `line_limits = { ".md" = 500 }`). Run `uv run bdt check-files` once over the repo: files that
are already too long show up, and the hook only checks files you touch.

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
    { id = "check-files", name = "Check File Quality", language = "system", entry = "uv run bdt check-files", types_or = [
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

**Rust line limit:** `bdt check-files` counts test lines separately: up to 1000 code lines and, in addition, 2000 test lines per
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

## Step 6b: Architecture rules (only when asked or when a boundary keeps being broken)

A rule such as "this module holds no backend client" can be a repo script wired as a local hook and as an early CI
step, so it fails at commit time and in the pipeline. Pattern, script shape and the hook entry:
[references/architecture-checks.md](references/architecture-checks.md). Don't add one by default.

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
