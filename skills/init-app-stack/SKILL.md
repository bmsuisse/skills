---
name: init-app-stack
plugin: coding
description: Scaffold a new BMS project from a Copier template — web app (FastAPI or Axum backend + React/TanStack/@bmsuisse/ui frontend) or CLI (Typer or clap). Use for "create a new app", "new project", "scaffold a CLI", "init a project".
---

# Init App Stack

New projects are generated with [Copier](https://copier.readthedocs.io) from the templates in this repository
(`templates/` in [bmsuisse/skills](https://github.com/bmsuisse/skills)). Never scaffold by hand.

| Template | What you get |
| --- | --- |
| `python-webapp` | Full-stack app: Vite + React + TanStack + `@bmsuisse/ui` frontend, FastAPI + Postgres (pgdevkit) backend |
| `python-cli` | Command line tool: Typer, `src/` layout, installable with `uv tool install` |
| `rust-webapp` | For very performance-sensitive backends only. Same React frontend, Rust backend: Axum + serde + utoipa (OpenAPI) + tokio-postgres/bb8, same crates and lint policy as OneHub |
| `rust-cli` | For very performance-sensitive tools only. Command line tool: clap derive, assert_cmd tests, OneHub's toolchain pin and lint policy |

### Which template?

**Default to Python** (`python-webapp` / `python-cli`): it is what most BMS developers know, it has the most tooling and
skills (pgdevkit, FastAPI guidelines, `bdt`), and for typical internal apps and scripts the time goes into the database
and the network, not the language. **Choose Rust only for very performance-sensitive code**: hot paths measured to be
too slow in Python, heavy CPU-bound work (parsing, transformation, matching over large data), tight latency or memory
budgets, or a tool that must ship as one fast-starting binary. Rust costs more to write and review and fewer people
can maintain it, so "it would be nicer / faster in theory" is not a reason. When unsure, start with Python and measure;
moving one hot path to Rust later (or a `rust-cli` next to a Python app) is cheaper than starting everything in Rust.
The templates ship **no lock files** and use floor/caret version ranges, so every new project resolves the newest
versions (within the 5-day cooldown) on its first install; commit the lock files that install creates (`uv.lock`,
`bun.lock`, `Cargo.lock`). Don't add lock files or exact pins to `templates/` (the deliberate pins are `typescript ~6.0.3`, because `@hey-api/openapi-ts` breaks on TypeScript 7, and the exact `tsrs` RC, the newest one past the cooldown; no exemption).
Ask the user which one they mean if the request doesn't say, and recommend Python unless they describe a concrete
performance need.

## Step 1: Generate the project

Ask the user for the template and the project name (lowercase, dashes, e.g. `order-tracker`), then run from the
directory that should *contain* the project:

```bash
uvx copier copy --trust --defaults gh:bmsuisse/skills <project-name> \
  --data template=python-webapp \
  --data project_description="One line about the app"
```

- `template` is `python-webapp`, `python-cli`, `rust-webapp` or `rust-cli`. Without `--defaults` Copier asks every question interactively.
- The project name defaults to the destination folder name; override with `--data project_name=...`.
- `--trust` is needed because the template runs post-generation tasks (`git init`, `uv sync` for Python, and for the web apps
  `bun install` + `bdt translate`; Rust projects resolve on their first `cargo build`). `--skip-tasks` renders the files only.
- Copier uses the latest release tag of this repository. Pin a version with `--vcs-ref v0.219.0`.
- `.copier-answers.yml` in the generated project records the answers and the template version; commit it. It makes
  `uvx copier update --trust` possible later: that merges template improvements (new lint rules, fixed recipes, …)
  into an existing project as a normal diff to review. Tasks do not run on update.
- Ports (web app) are derived from the project name, so a project always gets the same ones; override with
  `--data frontend_port=... --data backend_port=...`.
- The templates themselves live in `templates/<name>/` of this repository; to change what new projects get, edit them
  there (files ending in `.jinja` are rendered, all others are copied verbatim; shared fragments are in
  `templates/_shared/`).

### python-webapp

Bootstrap a full-stack project with:

- **Frontend**: Vite **8+** + React + TanStack Router + TanStack Query + TanStack Form + TanStack Table + TanStack Virtual + Zustand + **[`@bmsuisse/ui`](https://github.com/bmsuisse/bmsui/tree/main/packages/ui)** (BMS's shared shadcn/ui-based component library, public npm package) + **[`@bmsuisse/datagrid`](https://github.com/bmsuisse/bmsui/tree/main/packages/datagrid)** (shared `<DataGrid>`/`<TreeDataGrid>`) + TailwindCSS v4, managed with **bun** — the shadcn CLI stays wired up as a fallback for anything `@bmsuisse/ui` doesn't cover. Lint/format with Biome (`bun run lint`, `bun run format`). Type checker: [`tsrs`](https://github.com/oxc-project/tsrs) (`tsrs -b`, a drop-in for `tsc`; `typescript` stays installed for editors and tooling; a nightly/CI job may still run plain `tsc` as a cross-check).
- **Backend**: FastAPI + Granian + **[pgdevkit](https://github.com/bmsuisse/pgdevkit)** (psycopg, no ORM), managed with **uv**, targeting **Python 3.14**, strict ruff config + `ty`
- **DB**: Postgres 17 via `docker-compose.yml` for dev; pgdevkit's `pgdb testdb` for tests; schema lives as `.sql` files under `database/`
- **Types**: [`@hey-api/openapi-ts`](https://openapi-ts.dev) generates a typed SDK, TanStack Query options, and Zod runtime validators from FastAPI's OpenAPI schema — the generated output is committed, not gitignored. It needs the `typescript` 6.x JS API, which is why `package.json` pins `typescript` to `~6.0` (TypeScript 7 has no JS API yet).
- **Translations**: `translations.toml` → `frontend/src/locales/*.json` via `bdt translate` (git-ignored output)
- **Task runner**: [`just`](https://github.com/casey/just) — root `justfile` (`install`, `db-up`, `db-down`, `backend`, `frontend`, `dev`, `agent-preview`, `agent-preview-status`, `agent-preview-stop`, `generate-api`, `test`). `just dev` runs backend + frontend together (Ctrl+C stops both); it does not start Postgres — run `just db-up` first. It uses `set shell := ["bash", "-uc"]` for `&`/`wait`, so Git Bash must be on `PATH` on Windows. Run `just` with no args to list recipes; always drive the project through `just <recipe>` instead of raw `uv run` / `bun run` / `docker compose` commands.
- **Agent preview**: `just agent-preview` (`scripts/agent_preview.py`) is the parallel-safe alternative to `just dev` — for multiple worktrees/agents running on the same machine at once. It provisions its own pgdevkit-scoped Postgres database (project + git branch), builds the frontend once, and serves it from the backend (via a `StaticFiles` mount in `backend/main.py`) on a port the OS picks itself, so it never collides with or kills another worktree's dev server or database. The port is overridable with `--port <n>` or `BACKEND_PORT`. `just agent-preview-status`/`-stop` check/stop the instance for the current workspace.

After generating:

```bash
cd <project-name>
just db-up                        # start Postgres
just generate-api                 # dump OpenAPI schema + generate the typed client (needed before frontend builds)
just dev                          # FastAPI + Vite together (ports are printed after generation)
```

(`uv sync` and `bun install` already ran as part of generation; `just install` repeats them.)

If multiple worktrees or agents might run dev/screenshot work on this machine at once, use `just agent-preview` instead of `just dev` — see the "Agent preview" bullet above; it never touches another process's port or database.

### python-cli

Typer app in a `src/<package>/` layout (`cli.py` with a `--version` option and a sample `hello` command,
`__main__.py`), `tests/` using Typer's `CliRunner`, the same strict ruff config as the web app (shared fragment) +
`ty`, `just` recipes `install`/`run`/`test`/`check`, 5-day uv dependency cooldown. Install the command from a checkout
with `uv tool install .`. Add commands with `@app.command()`; split larger CLIs into modules with `app.add_typer(...)`.
Tests assert on exit codes and plain output, not on Typer/Rich usage-error text (it is wrapped and colored differently
in CI).

### rust-webapp / rust-cli

Both follow [OneHub](https://dev.azure.com/bmeurope/BMS%20-%20Data/_git/OneHub)'s Rust setup: `rust-toolchain.toml` pins
Rust 1.100.0 (bump it together with `rust-version` in `Cargo.toml`), `rustfmt.toml` (edition only), `clippy.toml`, and the
`[lints]` policy (unsafe forbidden, clippy `all` plus a few restriction lints, run with `-D warnings`; suppress with
`#[expect(lint, reason = "...")]`, never a bare `#[allow]`). `just check` = rustfmt + clippy + tests.

- **Cooldown**: `.cargo/config.toml` sets `global-min-publish-age = "5 days"` (Cargo >= 1.100). It can make a resolve
  impossible (e.g. the only old-enough release of a crate is yanked); allow the exception for that one command only,
  `CARGO_RESOLVER_INCOMPATIBLE_PUBLISH_AGE=allow cargo update -p <crate>`, and say so in the PR. Commit `Cargo.lock`.
- **rust-webapp** shares its frontend, `justfile` shape and `translations.toml` with `python-webapp` (a test keeps the
  frontend copies identical). Backend layout as in OneHub: `routes/<feature>_routes.rs` (route tables) ->
  `handlers/<feature>_handler.rs` (`#[utoipa::path]`) -> `models/{requests,responses}/`, `state.rs`, `app.rs`,
  `api_docs.rs`; a new endpoint is a handler plus one `.merge(...)` line. `just generate-api` runs
  `cargo run -- --print-openapi` (no server, no database) and then `@hey-api/openapi-ts`.
- **Postgres**: tokio-postgres + bb8, plain SQL, no ORM (TLS for Azure Postgres is built in: `sslmode=require` in
  `DATABASE_URL`, remote hosts default to it; rustls with the OS certificate verifier, so the Windows certificate store works,
  `PGSSLROOTCERT` adds a private CA, see `src/tls.rs`). pgdevkit's Python library is *not* used, but its `pgdb` CLI is: the schema is `.sql`
  files under `database/` (same layout as the Python web app, see pgdevkit's `docs/database-layout.md`), and
  `just test` / `just agent-preview` run on this worktree's own database via `pgdb testdb` (through `uvx`). Install the
  `pgdevkit` skill for the layout conventions, skip its `pgdevkit.db` parts.
- `bdt translate` runs through `uvx` in `rust-webapp`; its `pyproject.toml` only holds the `bdt` and `pgdevkit` settings.

## Step 2: Set up code formatting with prek

After generating, run `/prek` to configure formatters for the whole project.
This writes `prek.toml` and `scripts/check_files.py` (a file-size + forbidden-pattern
guard, always included), updates root `pyproject.toml`, adds `biome.json`, installs
the git pre-commit hook, and formats all existing files. The web app has both
Python (`backend/`, `python-webapp` only) and TypeScript (`frontend/`) so prek will configure both
ruff and biome automatically; `python-cli` only needs ruff. The Rust templates carry their own `rustfmt.toml`, `clippy.toml` and
`just check` (rustfmt + clippy `-D warnings` + tests); prek adds the rustfmt hook (commit) and clippy hook (pre-push) for them
(see the `prek` skill), plus biome for `rust-webapp`'s `frontend/`. Skip the ruff parts there.
The template already contains `[tool.ruff.lint]` (including, for the web app, `FAST` and the
stack-specific banned imports) and the root `biome.json`; prek must keep those and
only add what is missing — notably the non-blocking `ruff-warn-any` hook for `ANN401`.

`/prek` also adds the always-on secret hooks (`detect-secrets` with a reviewed `.secrets.baseline`, and
`detect-private-key`) and generates the baseline; the generated `justfile` already has the matching
`update-secrets-baseline` / `check-secrets` recipes. The templates have no pipeline of their own: when the project gets an
Azure DevOps pipeline that validates PRs, add the "Secret detection (prek)" step from the prek skill's
`references/secret-detection.md` (PR builds scan changed files, nightly/manual builds everything), and make sure the target
branch has a Build validation policy, otherwise no PR build ever runs it.

## Step 3: Install companion skills with skillup

Use [`skillup`](https://github.com/bmsuisse/skillup) — not the plugin marketplace, not `npx skills add` — to give the agent deep, versioned knowledge of the stack (skip what the template doesn't use: for the CLIs `tanstack-best-practices`, `coding-guidelines-typescript`, `fastapi-guideline` and `pgdevkit`; for the Rust templates also `coding-guidelines-python`, `fastapi-guideline` and, for `rust-cli`, `pgdevkit`):

```bash
uv tool install skillup   # once per machine; skip if already installed

skillup add bmsuisse/skills --skill tanstack-best-practices --skill coding-guidelines-typescript --skill coding-guidelines-python --skill fastapi-guideline --skill autoresearch
skillup add bmsuisse/pgdevkit --skill pgdevkit
skillup add bmsuisse/devtools --skill bmsdna-devtools
```

This installs:

- `tanstack-best-practices` — TanStack Router + Query patterns, SSR integration, query key factories
- `coding-guidelines-typescript` — TypeScript strictness, discriminated unions, async typing
- `coding-guidelines-python` — FastAPI/backend Python standards, ty type checking
- `fastapi-guideline` — Production FastAPI patterns (CRUD, DI, auth, async)
- `autoresearch` — Autonomous experiment loop for iterative improvements
- `pgdevkit` — the Postgres conventions the web app templates already follow (the `database/` schema-as-code folder and `pgdb testdb` for tests; for `python-webapp` also `pgdevkit.db`'s psycopg CRUD helpers in `backend/db.py`, which `rust-webapp` does not use). **Always install this one whenever the project touches Postgres** — `database/` is built directly on it, not a loose suggestion.
- `bmsdna-devtools` — the `bdt` CLI (PR status/create, worktrees, commits, Azure logs); prefer it over raw `git`/`az`/`gh` once installed

**Only if the app has AI/LLM features** (chat, agents, extraction, summarisation, tool calling), also add Pydantic's skills — skip this for apps without them:

```bash
skillup add pydantic/skills --skill building-pydantic-ai-agents --skill pydantic-ai-harness
```

- `building-pydantic-ai-agents` — [Pydantic AI](https://pydantic.dev/docs/ai/overview/coding-agent-skills/) agents, tools, structured output, streaming, testing
- `pydantic-ai-harness` — [Pydantic AI Harness](https://github.com/pydantic/skills/tree/main/plugins/pydantic-ai-harness) capabilities (memory, context management, delegation/planning, Code Mode, safety controls); only needed once the agent uses `capabilities=[...]`

`skillup add` writes real copies into `.claude/skills/`, `.agents/skills/`, and `.agent/skills/` (one per agent runtime) and pins commit SHAs in `.agents/skills.lock.json`. The template's `.gitignore` already excludes the three `skills/` directories — commit only the lock file, and run `skillup sync` to restore on a new machine.

---

## Reference files (load as needed, not all at once)

| File                                                                     | When to read                                                                 |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [`references/react-tanstack.md`](references/react-tanstack.md)           | TanStack Router (typed routes, search params, loaders) + Query (caching, mutations) + Zustand patterns |
| [`references/ui-components.md`](references/ui-components.md)             | Using `@bmsuisse/ui`/`@bmsuisse/datagrid`, the shadcn CLI fallback for what they don't cover, theme tokens, `cn()` usage, dark mode |
| [`references/postgres-pgdevkit.md`](references/postgres-pgdevkit.md)     | `pgdevkit.db` pool lifecycle, CRUD helpers, `.sql` file loading, `database/` folder, `pgdb testdb` for tests |
| [`references/openapi-typed-client.md`](references/openapi-typed-client.md) | Regenerating the SDK/hooks/validators from FastAPI, using the generated client |
| [`references/fastapi-sse.md`](references/fastapi-sse.md)                 | Adding SSE streaming endpoints (AI chat, live updates, logs)                 |

For UI aesthetics — sidebar/nav layout, brand colors, background/surface scale,
border-radius scale, typography, and data grid styling — use the
[`bms-frontend-design`](../bms-frontend-design/) skill. It encodes the actual
BMS visual identity (left nav, BMS red, minimal zebra grids) and supersedes
generic "pick a bold, unique look" aesthetic advice for BMS internal apps,
where the goal is consistency across apps rather than differentiation.

---

## Key conventions

- Always use **just** (not npm scripts / Makefiles / raw commands) as the task runner — run `just <recipe>` for anything the `justfile` covers. Add new recipes to the `justfile` instead of documenting one-off shell commands.
- Always use **bun** (not npm/yarn/pnpm) for the frontend.
- Always use **uv** (not pip/poetry/pipenv) for the backend. Pin Python **3.14**.
- Backend uses `fastapi` + `granian` — do **not** use `fastapi[standard]` (bundles uvicorn, conflicts with Granian).
- All UI text goes through `useTranslate()` (`@/lib/i18n`) and `translations.toml`, never hard-coded or hand-written locale JSON: `uv run bdt translate add KEY en=… de=… fr=… it=…`. `<html lang>` is owned by `src/lib/i18n.ts`; keep `translate="no"`/`notranslate` in `index.html`.
- Run backend dev with `just backend` (wraps `uv run dev` → `granian --interface asgi main:app --reload`).
- Dev servers honour `GRANIAN_HOST` (the granian CLI reads it itself): the Vite dev server listens on it, the generated API client calls the backend on the host the page was loaded from, CORS allows its address and `agent_preview.py` health-checks it. Set it to the machine's LAN IP to use the dev setup from another machine; for a wildcard address (`0.0.0.0`, `::`) also set `CORS_ORIGINS`. Never hard-code `localhost`/`127.0.0.1` in dev tooling.
- **Do not use SQLAlchemy or any ORM.** Postgres access goes through [pgdevkit](https://github.com/bmsuisse/pgdevkit) (psycopg) — install its skill via `skillup add bmsuisse/pgdevkit --skill pgdevkit` (Step 3) before doing any nontrivial database work, it's the source of truth for these conventions, not this bullet list.
  ```python
  from backend.db import pool
  from pgdevkit.db import pg_retrieve

  async with pool.connection() as conn:
      user = await pg_retrieve(conn, UserRow, {"id": user_id})
  ```
  Simple CRUD uses `pgdevkit.db`'s `pg_*` helpers (named `%(name)s` params, never positional or f-string SQL). Anything with joins/CTEs/aggregations gets its own `.sql` file under `backend/db/queries/`, loaded via `pgdevkit.db.SqlLoader`. The schema itself lives as `.sql` files under `database/` (see [`references/postgres-pgdevkit.md`](references/postgres-pgdevkit.md)) — `pgdb testdb` applies it for tests, a human applies it to production.
- AI/LLM features (only when the app needs them — the templates add none): use **[Pydantic AI](https://github.com/pydantic/pydantic-ai)**, not LangChain or a raw provider SDK. Add it with `uv add "pydantic-ai-slim[<provider>]"` (e.g. `openai`, `anthropic`), plus `uv add pydantic-ai-harness` only if you use harness capabilities. Load the `building-pydantic-ai-agents` / `pydantic-ai-harness` skills from Step 3 first. Keep agents in the backend; stream responses to the frontend via SSE (see [`references/fastapi-sse.md`](references/fastapi-sse.md)) and test with Pydantic AI's `TestModel`/`FunctionModel` instead of calling a real model.
- Background jobs / a queue (only when the app needs them): use **[pgqueuer](https://github.com/janbjorge/pgqueuer)** (Postgres-backed, no extra broker). The webapp's `pyproject.toml` carries a commented-out `pgqueuer>=2.3.1,<3` line: uncomment it (`uv sync`) and follow the `python-background` skill (it also says when a plain `BackgroundTask` is enough; schema migration, grants, worker).
- Avoid **pyarrow** (a very large wheel that bloats installs and container images). For Parquet/CSV/Excel reading, exports or analytical queries, use **DuckDB** (`uv add duckdb`, see the `duckdb` skill): it reads and writes these formats natively, and `.fetchall()`/`.fetchone()` return plain Python rows. Don't call `.arrow()`/`.fetch_arrow_table()` (they need pyarrow), and before adding a dependency check `uv tree --invert --package pyarrow` that it doesn't pull pyarrow in transitively. Only add pyarrow when a library you can't avoid genuinely requires it, and say why in the PR.
- Databricks SQL (only when the app queries Databricks): use **[arrowbricks](https://github.com/bmsuisse/arrowbricks)** (`uv add arrowbricks`), not `databricks-sql-connector`. It's async (fits FastAPI), has zero required dependencies (no pyarrow), and `await cursor.fetchall_arrow()` goes straight into DuckDB (`duckdb.sql("select … from table")`) without pyarrow; `client.stream_query_json(...)` streams rows as NDJSON for an SSE endpoint. Row tuples (`fetchall()`) need the `arrowbricks[arro3]` extra. Install its skill first: `skillup add bmsuisse/arrowbricks --skill arrowbricks`.
- Frontend routing: **file-based** via `@tanstack/router-plugin` — add files under `src/routes/`, route tree is auto-generated.
- Data fetching: **TanStack Query** only — do not roll `useEffect + fetch`. Use `queryOptions` for reusable query definitions.
- Forms: **TanStack Form** (`@tanstack/react-form`) — use `useForm` + `form.Field` with `@bmsuisse/ui`'s `Input`/`Label`/`FormField` primitives. Do not add react-hook-form.
- Tables: **[`@bmsuisse/datagrid`](https://github.com/bmsuisse/bmsui/tree/main/packages/datagrid)'s `<DataGrid>`** — TanStack Table v9 under the hood, but you don't call `useReactTable` yourself: hand it `columns` (typed `ColumnDef<TRow>`) and a `dataSource` (`{mode: "client", data}` or `{mode: "server", ...}`) and it owns sorting/filtering/pagination. Fall back to raw `@tanstack/react-table` + `useReactTable()` only for a table shape `<DataGrid>` genuinely can't express (see [`references/ui-components.md`](references/ui-components.md)).
- Long lists: **TanStack Virtual** (`@tanstack/react-virtual`) — use `useVirtualizer` when rendering 100+ rows.
- Client state: start with `useState` + Context. Reach for **Zustand** only when syncing across distant components. Never Redux.
- URL state (filters, pagination, sort): put in TanStack Router search params with Zod validation, not in Zustand.
- UI components: import from **`@bmsuisse/ui`** first (`Button`, `Input`, `Label`, `Textarea`, `Card`, `Badge`, `Dialog`, `Popover`, `Select`, `Skeleton`, `Checkbox`, `Switch`, `Tabs`, `Sheet`, `Tooltip`, `Table`, `DropdownMenu`, plus composed patterns like `Modal`/`FormField`/`AlertBox`/`StatusBadge`/`Combobox`) — it's a real npm dependency, not generated code. For anything it doesn't cover, fall back to the shadcn CLI: `bunx --bun shadcn@latest add <component>` generates into `src/components/ui/`. Do not install a MUI/Chakra/Mantine, and don't re-generate via shadcn CLI something `@bmsuisse/ui` already exports. Style with Tailwind v4 tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`) — not raw palette colors like `bg-neutral-800`. If you build a component that's genuinely reusable across BMS projects (not app-specific), consider contributing it upstream to [`@bmsuisse/ui`](https://github.com/bmsuisse/bmsui) instead of leaving it local to this project — see [`references/ui-components.md`](references/ui-components.md).
- Use the `cn()` helper from `@/lib/utils` to conditionally merge Tailwind classes. Imports use the `@/*` alias (configured in `vite.config.ts` + both tsconfigs).
- Regenerate the typed client after backend model/route changes: `just generate-api` (dumps the OpenAPI schema by importing the app directly, then runs `@hey-api/openapi-ts` — does **not** require the backend running). Commit the resulting `frontend/openapi.json` and `frontend/src/lib/generated/` — they're the reviewable contract, not a build artifact.
- Data fetching against the backend uses the generated SDK/query-options (`src/lib/generated/sdk.gen.ts`, `src/lib/generated/@tanstack/react-query.gen.ts`) — do not hand-write `fetch()` calls or duplicate request/response types; see [`references/openapi-typed-client.md`](references/openapi-typed-client.md).
- CORS is pre-configured for the project's assigned frontend port (seeded from project name). Update for production.
- Typing/lint on backend: `ty` and `ruff` are already dev deps — run `uv run ty check` and `uv run ruff check`. Fix violations rather than adding `# noqa`; if a rule genuinely doesn't fit, adjust `[tool.ruff.lint]` deliberately. Don't add `from __future__ import annotations` (Python 3.14).
- Run backend tests with `just test` — `tests/conftest.py`'s `ensure_testdb()` fixture applies `database/` to a per-branch test database automatically; no manual container setup.
- Once [`bmsdna-devtools`](https://github.com/bmsuisse/devtools) is installed (Step 3), prefer its `bdt` CLI (`bdt pr create`, `bdt pr status --wait`, `bdt worktree`, `bdt commit`) over raw `git`/`az`/`gh` for PRs, worktrees, and commits.
- With more than one worktree/agent doing dev or screenshot work on this machine at once, use `just agent-preview` instead of `just dev` — `just dev` hardcodes ports and unconditionally kills whatever already holds them, which would kill another worktree's server out from under it. `just agent-preview` always asks the OS for a free port (or takes `--port`/`BACKEND_PORT`) and always uses its own pgdevkit-scoped database.
