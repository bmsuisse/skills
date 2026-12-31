---
name: testing-strategy
plugin: coding
description: >
  Decide what kind of test to write and in what order for a backend feature:
  HTTP-level first, then Playwright e2e for the same flow, with Python and Rust
  playbooks. Use whenever adding or reviewing tests for an API endpoint or a
  user-facing flow, when the user asks "how should I test this", "add tests for
  X", "write an e2e test", or when a PR is missing test coverage. Not a
  Postgres setup guide — see the pgdevkit skill for that.
---

# Testing strategy

For any new backend feature, test it twice, in this order:

1. **HTTP-level test first** — real app, real DB, no browser. In Python:
   `httpx.AsyncClient(transport=ASGITransport(app=app))` against a live route.
   In Rust: an integration test in `tests/` that builds the real router (axum: call it with
   `tower::ServiceExt::oneshot`, or bind `127.0.0.1:0` and use `reqwest` when the test needs real sockets or middleware).
   Cheapest way to lock down request/response shape, status codes, and
   permission checks.
2. **Playwright e2e for the same flow** — drives the actual UI against a live
   backend (see [playwright-python](../playwright-python/SKILL.md)), so it
   also catches wiring bugs the HTTP test can't see (wrong field name in the
   frontend, a button that never fires the request). Select elements via
   `data-testid` attributes (`page.getByTestId(...)`), adding one to the
   component if it's missing.

Both tiers earn their place — the HTTP test is fast and pinpoints backend
regressions precisely; the e2e test is the only one that proves the feature
actually works end to end. Don't write only one.

**Unit tests / `.spec.ts` files are optional and not part of this pyramid.**
Use them freely as scratch scaffolding while you (the agent) work out a
tricky piece of logic, but they don't run in CI and don't need to be
committed — delete them once the HTTP and e2e tests above cover the feature.
In Rust the same goes for `#[cfg(test)]` modules next to the code: scratch, unless they test a complex algorithm (see
"Not everything requires tests"). The committed tests are the integration tests in `tests/` (they only see the public API, which
is what the HTTP tier needs), and a library crate's public contract is tested the same way.

## Real browser or nothing: no fake DOMs

UI tests run in real Chromium through Playwright. **Do not use `happy-dom`, `jsdom`, `linkedom`,
`jest-environment-jsdom` or similar** (vitest `environment: "happy-dom"`, component tests that render into a fake
document): they have no layout, no real events, no CSS and no network stack, so they stay green while the page is
broken. If a piece of logic is worth testing without a browser, extract it as a pure function and test that, or
cover it through the e2e flow. A `PreToolUse` hook of the `coding` plugin hints when such a package is added.

## Keep files small

One file per endpoint or per UI flow, not one giant `test_api.py` /
`test_app.spec.ts` covering everything. In Rust every file directly in `tests/` is compiled and linked as its own crate, so many
small files slow the build: keep one file per endpoint as a module of one integration target
(`tests/api/main.rs` plus `tests/api/users.rs`, `tests/api/orders.rs`, ..., shared helpers in `tests/api/common.rs`). Split as soon as a file drifts
toward covering more than one feature — small files are what makes "check
one flow in isolation" cheap for both humans and agents.

## Test data

Use pgdevkit's `.test_data.json` sidecar convention for seeding rows —
`skillup add bmsuisse/pgdevkit --skill pgdevkit` for the full skill; don't
reinvent fixture loading per project. A Rust service uses the same local test
database (`pgdb testdb` starts it and applies `database/`, it is not Python-specific): the project's `just test` exports
its `DATABASE_URL`, the test builds its pool and router from it (as the `rust-webapp` template's `tests/api.rs` does). To run
tests in parallel, give each its own rows (unique keys) or its own schema, or roll back a transaction at the end, rather
than sharing mutable rows.

## Don't run the full suite locally

CI is responsible for running the whole test suite. Don't run it locally
unless there's a very good reason (e.g. suspecting a cross-test interaction
that only shows up running everything together) — it's slow, and green
locally doesn't replace a green CI run anyway. Run only the tests for what
changed: the specific file(s) you touched, or the specific new test(s) you
just wrote (Python: `pytest --lf` locally / `bdt ci plan` in CI, see
[references/python.md](references/python.md); Rust: `cargo test --test <file> <name>`,
or `cargo nextest run` with `-E 'rdeps(<crate>)'` / `-R latest`, or
`cargo-test-changed` / `cargo-rail`, see [references/rust.md](references/rust.md)).

## Mock only when unavoidable

Prefer a full simulation of the third-party system over mocking calls to it,
especially for anything with a read/write round trip (write a row, then read
it back) — a mock that always returns the same canned response can't catch
that kind of bug, a real fake server can. A stdlib-only fake HTTP server
standing in for the real service (own process, real request parsing, keeps
state across calls) is usually worth the extra setup. Reach for
`page.route()`-style request mocking only for the narrow cases a full fake
isn't worth building for, e.g. a genuinely external service outside the
team's control, or a frontend-only test that has no interest in backend
behavior at all.

## Who writes the committed tests

In `dev-workflow` the committed HTTP/e2e tests come first, from the plan's acceptance criteria and contract, written by
a separate agent that doesn't see the implementation (step 3b). Keep them to one test per criterion and tier (trivial criteria stay untested, see below) and don't edit
them to get green; see `dev-workflow/references/blind-tests.md`.

## Not everything requires tests

A test that is committed should test at minimum 100 LoC, or some complex algorithm or real user interaction in e2e. No pointless tests.
Trivial tests that just retest what the code already says are something you put in a test*_temp.py/ts - it's fine to test yourself, but should be in gitignore and can be thrown away once green.

## Language playbooks, property and concurrency tests

For **security guards, parsers, validators, or serializers** (where edge-case inputs break hand-picked examples) and **stateful concurrent engines** (caches, locks, rate limiters, workflows, OCC), pair the HTTP/e2e pyramid with property tests, concurrency/race tests, and a planted-bug check:

- **Python** (`uv`, `ruff`, `ty`, `pytest`, Hypothesis, real-Postgres races, `Protocol` fakes, Schemathesis): [references/python.md](references/python.md)
- **Rust** (`cargo-nextest`, `rdeps`/`-R latest`, `cargo-test-changed`/`cargo-rail`, `tear`, real-Postgres races, `cargo-mutants`): [references/rust.md](references/rust.md)
- **TypeScript, Rust, Swift** deterministic property tests (`tear-pbt` / `@anomaly/tear/pbt`) and concurrency models (`tear-host` / `tear test`): [tear](../tear/SKILL.md)
