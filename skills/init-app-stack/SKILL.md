---
name: init-app-stack
plugin: coding
description: Use this skill whenever the user wants to bootstrap, scaffold, or initialize a new full-stack app with a Vite + React + TanStack + @bmsuisse/ui (shadcn/ui-based) frontend and a FastAPI + Postgres backend. Triggers on requests like "create a new app", "set up a project", "scaffold a full-stack app", "init a new project", or anything involving starting a fresh React/FastAPI application from scratch.
---

# Init App Stack

Bootstrap a full-stack project with:

- **Frontend**: Vite **8+** + React + TanStack Router + TanStack Query + TanStack Form + TanStack Table + TanStack Virtual + Zustand + **[`@bmsuisse/ui`](https://github.com/bmsuisse/bmsui/tree/main/packages/ui)** (BMS's shared shadcn/ui-based component library, public npm package) + **[`@bmsuisse/datagrid`](https://github.com/bmsuisse/bmsui/tree/main/packages/datagrid)** (shared `<DataGrid>`/`<TreeDataGrid>`) + TailwindCSS v4, managed with **bun** — the shadcn CLI stays wired up as a fallback for anything `@bmsuisse/ui` doesn't cover
- **Backend**: FastAPI + Granian + **[pgdevkit](https://github.com/bmsuisse/pgdevkit)** (psycopg, no ORM), managed with **uv**, targeting **Python 3.14**
- **DB**: Postgres 17 via `docker-compose.yml` for dev; pgdevkit's `pgdb testdb` for tests; schema lives as `.sql` files under `database/`
- **Types**: [`@hey-api/openapi-ts`](https://openapi-ts.dev) generates a typed SDK, TanStack Query options, and Zod runtime validators from FastAPI's OpenAPI schema — the generated output is committed, not gitignored
- **Task runner**: [`just`](https://github.com/casey/just) — the scaffold writes a root `justfile` (`install`, `db-up`, `db-down`, `backend`, `frontend`, `dev`, `agent-preview`, `agent-preview-status`, `agent-preview-stop`, `generate-api`, `test`, `update-secrets-baseline`, `check-secrets`). `just dev` runs backend + frontend together (Ctrl+C stops both); it does not start Postgres — run `just db-up` first. It uses `set shell := ["bash", "-uc"]` for `&`/`wait`, so Git Bash must be on `PATH` on Windows. Run `just` with no args to list recipes; always drive the project through `just <recipe>` instead of raw `uv run` / `bun run` / `docker compose` commands.
- **Ports**: randomly assigned high ports (seeded by project name, so deterministic per project — printed on scaffold completion)
- **Agent preview**: `just agent-preview` (`scripts/agent_preview.py`) is the parallel-safe alternative to `just dev` — for multiple worktrees/agents running on the same machine at once. It provisions its own pgdevkit-scoped Postgres database (project + git branch), builds the frontend once, and serves it from the backend (via a `StaticFiles` mount in `backend/main.py`) on a port the OS picks itself, so it never collides with or kills another worktree's dev server or database. The port is overridable with `--port <n>` or `BACKEND_PORT`. `just agent-preview-status`/`-stop` check/stop the instance for the current workspace.

## Step 1: Run the scaffold script

This creates the full project structure deterministically — do not scaffold manually.

```bash
uv run python scripts/create.py <project-name>
```

The script (works on Mac, Linux, Windows). Before its first install it writes the 5-day dependency cooldown (`frontend/bunfig.toml` `minimumReleaseAge`, `[tool.uv] exclude-newer = "5 days"`; `@bmsuisse/ui`, `@bmsuisse/datagrid`, `bmsdna-devtools` and `pgdevkit` exempt), so even the initial installs are gated; see the `maintenance` skill, `bump`.

1. **Frontend**: `bun create vite@latest frontend --template react-ts`, then installs TanStack Router + Query + Form + Table + Virtual + unified Devtools, Zustand, Zod, `@bmsuisse/ui` + `@bmsuisse/datagrid` (public npm packages, no registry/auth setup needed), TailwindCSS v4, shadcn CLI fallback deps (`class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `tw-animate-css`), `@heroicons/react` (app-level icons — see [`bms-frontend-design`](../bms-frontend-design/)), `@hey-api/openapi-ts` (dev dep — the `@hey-api/client-fetch` runtime it configures is bundled into the generated output, not installed separately), `@biomejs/biome` (dev dep; replaces the Vite template's `oxlint` and `frontend/.oxlintrc.json`; `bun run lint` = `biome check`, `bun run format` = `biome check --write`)
2. Wires `vite.config.ts` with `@tanstack/router-plugin` + `@/` path alias, sets up `src/main.tsx` with `QueryClientProvider` + `RouterProvider` (and a side-effect `import './lib/api'` to configure the generated client before any query runs), writes `src/routes/__root.tsx` and `src/routes/index.tsx`
3. Writes `src/lib/queryClient.ts`, `src/lib/api.ts` (configures the generated client's `baseUrl`/`credentials` from `VITE_API_URL`), `src/lib/utils.ts` (shadcn `cn` helper), `src/stores/` placeholder for Zustand, `frontend/openapi-ts.config.ts` (`@hey-api/openapi-ts` config: `@tanstack/react-query` + `zod` + `@hey-api/sdk` plugins, zod request validation, output → `src/lib/generated/`)
4. Writes shadcn CLI fallback config: `components.json`, shadcn-compatible `src/index.css` (OKLCH theme vars, `@theme inline`, `tw-animate-css`, `.dark` class variant, plus `@source` lines pointing at `@bmsuisse/ui`'s and `@bmsuisse/datagrid`'s `dist/` so Tailwind v4 picks up their compiled class names from `node_modules`), patches `tsconfig.json` + `tsconfig.app.json` with `@/*` path alias
5. Adds `bun run generate-api` script → runs `openapi-ts` against the local `frontend/openapi.json` (see step 7's `dump_openapi.py`)
6. **Backend**: `uv init --python 3.14` at **project root** (the unused `main.py` stub is deleted), adds `fastapi`, `granian`, `pydantic-settings`, `pgdevkit[cli,db]`, plus `pytest`/`pytest-asyncio`/`ruff`/`ty` as dev deps
7. Writes `backend/main.py` (lifespan-managed `pgdevkit.db.PgPool`, CORS for `localhost:5173` (and `GRANIAN_HOST`'s address), `/health` with `operation_id="health"` for a clean generated name, plus a `StaticFiles` mount at `/` for `frontend/dist` — added last so `/health` and other routes still match first — active only once a build exists, i.e. under `just agent-preview`), `backend/db.py` (`PgPool(env_prefix="APP_POSTGRES_")`), `backend/config.py` (pydantic-settings, CORS only), `backend/dump_openapi.py` (imports `backend.main.app` directly and writes `app.openapi()` to `frontend/openapi.json` — no running server or DB needed) — all imports use `from backend.xxx import ...`
8. Adds `dev = "backend.scripts:dev"` and `start = "backend.scripts:start"` to root `pyproject.toml`; granian target is `backend.main:app`, port overridable via `BACKEND_PORT` (falls back to the seeded default — see `backend/scripts.py`); adds `[tool.pgdevkit]` (`env_prefix = "APP_"`) and `[tool.pytest.ini_options]` (`asyncio_mode = "auto"`), plus the full `[tool.ruff]` / `[tool.ruff.lint]` config — strict selects (`ANN`, `UP`, `B`, `PERF`, `SIM`, `ASYNC`, `FAST`, `N`, `PTH`, `TID`, `RET`, `T20`, `DTZ`, …), `ANN401` ignored (warned by prek instead), relative imports banned, `.worktrees` and `.claude` excluded from ruff and `ty` via `[tool.ruff] extend-exclude` / `[tool.ty.src] exclude` (so `ruff check --fix .` at the root never rewrites sibling git worktrees or copied skills, and `ty check` ignores their copies of the code), and `sqlalchemy`/`uvicorn`/`sse_starlette` banned via `flake8-tidy-imports`. The scaffold finishes by running `ruff format` + `ruff check --fix` so a fresh project starts lint-clean
9. Writes `docker-compose.yml` with a single `db` service (Postgres 17) + named volume — this is the **dev** database; pgdevkit's `pgdb testdb` manages a separate, per-branch database for tests
10. Writes `database/.gitkeep` (schema-as-code root — see [pgdevkit's skill](https://github.com/bmsuisse/pgdevkit) for the layer/object-type folder convention) and `tests/conftest.py` + `tests/test_health.py` wired to pgdevkit's `ensure_testdb()` fixture
11. Writes `scripts/agent_preview.py` — `start`/`status`/`stop` subcommands for the isolated, parallel-safe preview described above (provisions a pgdevkit test DB via `ensure_testdb()`, builds the frontend if missing/`--rebuild`, launches `granian` directly on an OS-picked or `--port`-pinned port, polls `/health`, tracks the running instance in a `/tmp/<project>-agent-preview-<db>.json` state file keyed by the pgdevkit workspace DB name so concurrent worktrees never clash)
12. Writes a root `justfile` (`install`, `db-up`, `db-down`, `backend`, `frontend`, `dev`, `agent-preview`, `agent-preview-status`, `agent-preview-stop`, `generate-api`, `test`, `update-secrets-baseline`, `check-secrets`) as the project's task runner — `generate-api` runs `backend/dump_openapi.py` then `bun run generate-api`; `install`, `frontend` and `agent-preview` run `uv run bdt translate` first
13. Writes root `biome.json` — strict lint rules (`noExplicitAny`, `noNonNullAssertion`, `noConsole`, `noForEach`, `useImportType`, `useConsistentTypeDefinitions`, type-aware `noFloatingPromises`, …), 4-space/double-quote/120-col formatting, import sorting; `generated/`, `routeTree.gen.ts` and `openapi.json` are excluded. The scaffold finishes with `biome check --write` + a verifying `biome check` so the frontend starts lint-clean
14. Translations: `translations.toml` + `[tool.bdt.translate]` (flat keys, git-ignored `frontend/src/locales/*.json`, generated by a final `bdt translate`), `src/lib/i18n.ts` (language store, `useTranslate()`, sets `<html lang>`), and `index.html` with `translate="no"`/`notranslate` so browsers don't machine-translate the UI. Also writes `.env.example` (frontend + backend, `APP_POSTGRES_*` vars), root `.gitignore` (includes the throwaway-test patterns `test*_temp.py`/`.ts`/`.tsx` — see `testing-strategy` — and `.claude/skills/`, `.agents/skills/`, `.agent/skills/` — skillup-managed, see Step 3; does **not** ignore `frontend/openapi.json` or `frontend/src/lib/generated/` — both are committed), `README.md` with startup steps including the agent-preview workflow

After running:

```bash
cd <project-name>
just install                      # uv sync + bun install
just db-up                        # start Postgres
just generate-api                 # dump OpenAPI schema + generate the typed client (needed before frontend builds)
just dev                          # FastAPI (:8000) + Vite (:5173) together
```

If multiple worktrees or agents might run dev/screenshot work on this machine at once, use `just agent-preview` instead of `just dev` — see the "Agent preview" bullet above; it never touches another process's port or database.

## Step 2: Set up code formatting with prek

After scaffolding, run `/prek` to configure formatters for the whole project.
This writes `prek.toml` and `scripts/check_files.py` (a file-size + forbidden-pattern
guard, always included), updates root `pyproject.toml`, adds `biome.json`, installs
the git pre-commit hook, and formats all existing files. The project has both
Python (`backend/`) and TypeScript (`frontend/`) so prek will configure both
ruff and biome automatically.
The scaffold has already written `[tool.ruff.lint]` (including `FAST` and the
stack-specific banned imports) and the root `biome.json`; prek must keep those and
only add what is missing — notably the non-blocking `ruff-warn-any` hook for `ANN401`.

`/prek` also adds the always-on secret hooks (`detect-secrets` with a reviewed `.secrets.baseline`, and
`detect-private-key`) and generates the baseline; the scaffolded `justfile` already has the matching
`update-secrets-baseline` / `check-secrets` recipes. The scaffold has no pipeline of its own: when the project gets an
Azure DevOps pipeline that validates PRs, add the "Secret detection (prek)" step from the prek skill's
`references/secret-detection.md` (PR builds scan changed files, nightly/manual builds everything), and make sure the target
branch has a Build validation policy, otherwise no PR build ever runs it.

## Step 3: Install companion skills with skillup

Use [`skillup`](https://github.com/bmsuisse/skillup) — not the plugin marketplace, not `npx skills add` — to give the agent deep, versioned knowledge of the stack:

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
- `pgdevkit` — the Postgres conventions this scaffold's backend already follows (`pgdevkit.db`'s psycopg CRUD helpers, the `database/` schema-as-code folder, `pgdb testdb` for tests). **Always install this one whenever the project touches Postgres** — `backend/db.py` and `database/` are built directly on it, not a loose suggestion.
- `bmsdna-devtools` — the `bdt` CLI (PR status/create, worktrees, commits, Azure logs); prefer it over raw `git`/`az`/`gh` once installed

**Only if the app has AI/LLM features** (chat, agents, extraction, summarisation, tool calling), also add Pydantic's skills — skip this for apps without them:

```bash
skillup add pydantic/skills --skill building-pydantic-ai-agents --skill pydantic-ai-harness
```

- `building-pydantic-ai-agents` — [Pydantic AI](https://pydantic.dev/docs/ai/overview/coding-agent-skills/) agents, tools, structured output, streaming, testing
- `pydantic-ai-harness` — [Pydantic AI Harness](https://github.com/pydantic/skills/tree/main/plugins/pydantic-ai-harness) capabilities (memory, context management, delegation/planning, Code Mode, safety controls); only needed once the agent uses `capabilities=[...]`

`skillup add` writes real copies into `.claude/skills/`, `.agents/skills/`, and `.agent/skills/` (one per agent runtime) and pins commit SHAs in `.agents/skills.lock.json`. The scaffold's `.gitignore` already excludes the three `skills/` directories — commit only the lock file, and run `skillup sync` to restore on a new machine.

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
- AI/LLM features (only when the app needs them — the scaffold adds none): use **[Pydantic AI](https://github.com/pydantic/pydantic-ai)**, not LangChain or a raw provider SDK. Add it with `uv add "pydantic-ai-slim[<provider>]"` (e.g. `openai`, `anthropic`), plus `uv add pydantic-ai-harness` only if you use harness capabilities. Load the `building-pydantic-ai-agents` / `pydantic-ai-harness` skills from Step 3 first. Keep agents in the backend; stream responses to the frontend via SSE (see [`references/fastapi-sse.md`](references/fastapi-sse.md)) and test with Pydantic AI's `TestModel`/`FunctionModel` instead of calling a real model.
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
