# Rust testing playbook

HTTP-first (real Axum router via `tower::ServiceExt::oneshot` or `127.0.0.1:0` + `reqwest`, real `pgdevkit` Postgres via `DATABASE_URL`) and Playwright E2E in [SKILL.md](../SKILL.md) still apply. This playbook covers affected-only local and CI execution, property and concurrency tests, boundary fakes, and diff-scoped mutation checks.

## 1. Fast inner loop and running only affected tests

Run static checks first:

```bash
cargo fmt --check && cargo clippy --all-targets -- -D warnings
```

Then run only the tests affected by your changes:

| Tool / flag | Command | What it gives you |
|---|---|---|
| **`cargo-nextest`** | `cargo nextest run -E 'test(<name>)'` | Fast process-per-test parallel runner; standard local and CI runner. |
| **Reverse deps (`rdeps`)** | `cargo nextest run -p <affected crates...> -E 'rdeps(<crate>)'` | Runs `<crate>` plus transitive workspace dependents; `-E` filters *after* compiling the workspace, so pair with `-p` (or use `cargo-test-changed`, `cargo-rail`, or a `cargo metadata` wrapper) to skip compiling untouched crates. Pass filter strings *before* `--`. |
| **Rerun failures (`-R latest`)** | `cargo nextest run -R latest` | Reruns only failed/not-run tests from the last recorded run (opt in via `~/.config/nextest/config.toml`: `[experimental] record = true` and `[record] enabled = true`; require `cargo-nextest >= 0.9.150` for structured build-scope hardening, `RUSTSEC-2026-0412`). |
| **`cargo-test-changed`** | `cargo test-changed -d` | Diffs Git, finds changed crates + transitive dependents (`--with-dependents`), and runs only those. |
| **`cargo-rail`** | `cargo rail test` | Workspace graph change detection paired with `cargo-nextest` in larger monorepos. |
| **`determinator`** | library crate (Oxide/Facebook graph lib) | Programmatic affected-package computation from `cargo metadata` for custom CI planners. |
| **Doctests** | `cargo test --doc` | `cargo-nextest` skips doctests — run separately for library crates with doc examples. |

**Traps to watch:**

- **Invisible non-Rust inputs:** crate-level selection (`rdeps(...)`, `cargo-test-changed`, `cargo-rail`) only tracks Cargo workspace dependencies. Changes in `database/*.sql`, `.test_data.json`, or `frontend/` do not mark crates dirty — run API/DB integration tests explicitly when SQL changes.
- **Process-per-test isolation:** `cargo-nextest` runs each test in its own process, so an in-process `Mutex` will **not** serialize tests sharing a Postgres DB. Give each test unique keys, its own schema, or a rolled-back transaction (use `test-group` in `.config/nextest.toml` only when a test genuinely needs exclusive access to a shared external resource). It also surfaces hidden cross-test `OnceLock`/global-init coupling and pays cold `LazyLock`/`OnceLock` init per test inside tight timeouts — pre-warm before timing and benchmark `OnceLock`-heavy binaries before switching CI.
- **One integration target:** keep HTTP integration tests under `tests/api/main.rs` with submodules (`tests/api/users.rs`, `tests/api/orders.rs`) so Cargo does not compile and link a separate binary per file.
- **CI config (`.config/nextest.toml`):** under `[profile.ci]`, set `fail-fast = false`, `failure-output = "immediate-final"`, and `slow-timeout` with `terminate-after`; emit JUnit via `[profile.ci.junit]` for Azure DevOps `PublishTestResults@2` (multi-pass runs overwrite `junit.xml` unless merged or given separate paths).

## 2. Property, stateful, and concurrency tests (`tear` first)

- **Default for BMS repos (`tear`):** use `tear-pbt` for property tests and `tear-host` + `tear test` for stateful/concurrent models with automatic shrinking and `tpbt1_` replay tokens. See [tear](../../tear/SKILL.md) — including the BMS notes to isolate `tear-pbt` in its own `[workspace]` package (so `serde_json/preserve_order` does not leak across the workspace; note root `cargo nextest` and `rdeps(...)` will not see it, so add an explicit CI step for it) and import `tear_pbt::r#gen` on Rust 2024.
- **Pure-Rust fallback (`proptest`):** fine for standalone library crates that should run solely under `cargo nextest` with no external `tear` CLI.
- **Real Postgres races:** use two pooled connections against **committed** rows coordinated with `tokio::sync::Barrier` (never `sleep()`), clean up explicitly, and assert the final DB state. Repeat with `cargo nextest run -E 'test(<race_test>)' --stress-count 50` (a single run with a barrier does not guarantee DB scheduling overlap).
- **Specialized concurrency/DST crates (only when justified — never for Axum + Postgres CRUD):**
  - **`turmoil`:** deterministic Tokio network simulation (partitions, packet loss, jitter) for multi-node distributed protocols.
  - **`loom` / `shuttle`:** exhaustive (`loom`) or randomized (`shuttle`) thread-interleaving checks for custom lock-free or complex concurrent primitives.

## 3. Planted-bug check (mandatory)

For every property, model, or race test:

1. Temporarily break one line in the implementation (flip `<` to `<=`, drop a lock or guard).
2. Run the test and confirm it fails for the right reason.
3. Revert that edit manually (never `git stash` or `git checkout`).
4. Re-run and verify green.

## 4. External fakes, time, and snapshots

- **Trait boundaries:** define ERP, mail, LLM, and object-storage clients as traits and inject lightweight stateful fakes. **Never fake Postgres.**
- **External HTTP APIs:** prefer a stateful in-process `axum` fake bound to `127.0.0.1:0`, or **`wiremock`** for matching request shapes, timeouts, and 5xx errors.
- **Time:** inject a clock / `now`, use `tokio::time::pause()` + `tokio::time::advance(...)` for timer logic, or backdate rows in Postgres for SQL `now()`.
- **Snapshots:** use **`insta`** (`cargo insta review`) for structured outputs (OpenAPI specs, ASTs, generated Typst/code).

## 5. Diff-scoped mutation testing (`cargo-mutants`)

Run on demand or nightly (not as a blocking PR gate on large workspaces), targeting parsers, domain/pricing calculations, and authorization rules:

```sh
diff_file="$(mktemp)"
trap 'rm -f "$diff_file"' EXIT
git diff origin/dev... > "$diff_file"
cargo mutants --in-diff "$diff_file" --test-tool=nextest
```
