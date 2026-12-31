```ansi
 ██████╗ ███╗   ███╗███████╗    ███████╗██╗  ██╗██╗██╗     ██╗     ███████╗
 ██╔══██╗████╗ ████║██╔════╝    ██╔════╝██║ ██╔╝██║██║     ██║     ██╔════╝
 ██████╔╝██╔████╔██║███████╗    ███████╗█████╔╝ ██║██║     ██║     ███████╗
 ██╔══██╗██║╚██╔╝██║╚════██║    ╚════██║██╔═██╗ ██║██║     ██║     ╚════██║
 ██████╔╝██║ ╚═╝ ██║███████║    ███████║██║  ██╗██║███████╗███████╗███████║
 ╚═════╝ ╚═╝     ╚═╝╚══════╝    ╚══════╝╚═╝  ╚═╝╚═╝╚══════╝╚══════╝╚══════╝
```

> Reusable AI agent skills for our engineering team — composable instructions that extend coding agents (Claude Code, Cursor, Codex CLI, etc.) with company-specific workflows and best practices.

> **Skills are a last resort.** Anything that can be enforced deterministically — a lint rule, a formatter setting, a pre-commit hook, a CLI check — belongs in linters or tooling, not in a skill. Put it in [bmsuisse/devtools](https://github.com/bmsuisse/devtools) (`bdt lint`, `bdt pr`, …) so it is checked automatically instead of relying on an agent to remember it. Write a skill only for judgment, conventions and context that tooling cannot express, and link to the matching devtools check where one exists.

---

## Available Skills

<!-- SKILLS_TABLE_START -->
| Skill | Description |
|---|---|
| [agent-coordinator](./skills/agent-coordinator/) | Use when running multiple coding agents in parallel on one repo, partitioning work across worktrees, or fanning out a… |
| [aiochannel-python](./skills/aiochannel-python/) | Use when using aiochannel, Channel[T], or building async producer/consumer pipelines passing items between Python asy… |
| [autoresearch](./skills/autoresearch/) | Use when running an autonomous iterative optimization loop against a measurable metric (Python runtime, SQL latency,… |
| [azure-cost](./skills/azure-cost/) | Use when querying, forecasting, or reducing Azure spend, analyzing Cost Management bills/spikes, hunting orphaned res… |
| [bms](./skills/bms/) | Use when invoking /bms, /bms sql, /bms python, /bms data, or activating bmsuisse platform coding guidelines. |
| [bms-code-review](./skills/bms-code-review/) | Use when reviewing any BMS repo diff or PR (/bms-code-review, 'review my changes', dev-workflow step 5/8). Satisfies… |
| [bms-frontend-design](./skills/bms-frontend-design/) | Use when building or restyling internal BMS web app UIs with @bmsuisse/ui, @bmsuisse/datagrid, BMS brand tokens, side… |
| [bms-plan-review](./skills/bms-plan-review/) | Review an implementation plan before any code is written: checks it against BMS conventions and the existing skills (… |
| [bms-ui-review](./skills/bms-ui-review/) | Whole-app UI review of a BMS web app: static checks on the source (shared package versions, wording, tokens, componen… |
| [bmsapp-native](./skills/bmsapp-native/) | Use when a web app or FastAPI backend should talk to the BMS iOS app (`@bmsuisse/app-native`, `bmsdna-app-native`). T… |
| [bmsui](./skills/bmsui/) | Pick the right shared component from `@bmsuisse/ui` / `@bmsuisse/datagrid` before writing a local one: dialogs, forms… |
| [branching-strategy](./skills/branching-strategy/) | Use when setting up or auditing a repo's dev -> test -> main branching, build policies, per-area test labels, or nigh… |
| [catch-up](./skills/catch-up/) | Resume old work from open draft PRs and issues. Use for "catch up", "finish PR N", "what is still open". |
| [clean-code](./skills/clean-code/) | Use when writing, refactoring, or reviewing code readability, naming, function size, nesting, or duplication. Defers… |
| [clockify](./skills/clockify/) | Use when querying Clockify timesheets, workspaces, users, or projects, or logging/updating Jira-tagged time entries v… |
| [code-comments](./skills/code-comments/) | Use when writing, reviewing, or cleaning up comments and docstrings in Python, JS, TS, or React code, or before finis… |
| [codebase-design](./skills/codebase-design/) | Use when designing module boundaries, seams, adapters, or deep modules, or when editing CONTEXT.md / ADRs needing sha… |
| [codeunit-analyzer](./skills/codeunit-analyzer/) | Use when analyzing Classic Microsoft Dynamics NAV (C-AL) codeunits, tables, or pages for performance bottlenecks, loc… |
| [coding-guidelines-python](./skills/coding-guidelines-python/) | Use when writing or reviewing Python files (alongside clean-code) for typing, ty, dataclasses, enums, mutable state,… |
| [coding-guidelines-sql](./skills/coding-guidelines-sql/) | Use when writing, reviewing, or refactoring SQL for the BME data platform (Databricks/Spark SQL, sqlfmt, naming, CTEs… |
| [coding-guidelines-typescript](./skills/coding-guidelines-typescript/) | Use when writing, reviewing, or refactoring .ts/.tsx files (alongside clean- code) for strict typing, no-any, interfa… |
| [consolidate-tests](./skills/consolidate-tests/) | Shrink a pytest suite to fewer, clearer tests with the same behavioural strength: parametrize copy-paste variants, me… |
| [cross-repo-discovery](./skills/cross-repo-discovery/) | Use when looking for existing functionality, libraries, or services across other local or Azure DevOps repos before a… |
| [data-modeling-dimensional](./skills/data-modeling-dimensional/) | Use when designing or reviewing Fabricks fact/dimension tables, choosing SCD1/SCD2, placing logic across bronze/silve… |
| [databricks-cli](./skills/databricks-cli/) | Use when running Databricks CLI operations: auth, profiles, clusters, Unity Catalog exploration, bundles, SQL executi… |
| [databricks-sql-autotuner](./skills/databricks-sql-autotuner/) | Use when optimizing, benchmarking, or fixing slow or broken Databricks / Spark SQL queries. Triggers: "/databricks-sq… |
| [dead-code-audit](./skills/dead-code-audit/) | Use when auditing Python or JS/TS/Vue/React repos for unused code, exports, files, stale/vulnerable dependencies, or… |
| [design-review](./skills/design-review/) | Use when reviewing a single web page or change for visual design quality, layout, spacing, typography, contrast, or p… |
| [deslop](./skills/deslop/) | Use when removing AI-generated code slop, redundant comments, or defensive clutter from diffs and pull requests befor… |
| [dev-cleanup](./skills/dev-cleanup/) | Use when freeing workstation disk space: podman/docker storage, uv/bun/npm/pip/cargo/NuGet/gradle caches, stale workt… |
| [dev-workflow](./skills/dev-workflow/) | End-to-end workflow for non-trivial coding tasks: worktree, draft PR early, implement, review, test, publish. Trigger… |
| [duckdb](./skills/duckdb/) | Use when running DuckDB CLI/SQL queries, reading CSV/Parquet/JSON/Excel, loading extensions (httpfs, etc.), or queryi… |
| [ducklake](./skills/ducklake/) | Use when working with DuckLake (DuckDB open lakehouse format pairing a SQL metadata catalog with Parquet storage), sn… |
| [fabricks-devops-issues](./skills/fabricks-devops-issues/) | Use when listing, triaging, assigning, reporting on, or diagnosing Azure DevOps 'Issue' work items in Fabricks.Runtim… |
| [fabricks-devops-issues-resolver](./skills/fabricks-devops-issues-resolver/) | Use when resolving Fabricks.Runtime DevOps issues already diagnosed and fixed locally by fabricks-devops-issues (bran… |
| [fabricks-glossary](./skills/fabricks-glossary/) | Use this skill whenever company-specific jargon, acronyms, or domain terminology is needed to answer correctly. |
| [fabricks-sql-analyzer](./skills/fabricks-sql-analyzer/) | Use when analyzing SQL dependency DAGs, table row counts, EXPLAIN COST plans, or performance warnings across the Fabr… |
| [fastapi-azure-auth](./skills/fastapi-azure-auth/) | Azure Entra ID SSO for FastAPI using cookie-based sessions (MSAL, /login → /callback → session). Trigger on: Azure AD… |
| [fastapi-guideline](./skills/fastapi-guideline/) | Use when building or reviewing FastAPI apps, routes, project structure, dependencies, error handling, validation, or… |
| [history-lessons](./skills/history-lessons/) | Use when mining a repo's git history (reverts, root-cause fixes, refactors, hot files, PR comments) to derive evidenc… |
| [improve-codebase-architecture](./skills/improve-codebase-architecture/) | Use when reviewing a repo for architectural friction, shallow modules, pass- through layers, or hard-to-test seams. F… |
| [init-app-stack](./skills/init-app-stack/) | Scaffold a new BMS project from a Copier template — web app (FastAPI or Axum backend + React/TanStack/@bmsuisse/ui fr… |
| [inter-without-ai-slop](./skills/inter-without-ai-slop/) | Use Inter as a UI typeface in data-dense B2B apps (dashboards, tables, cockpits) without triggering the "generic AI d… |
| [issue-triage](./skills/issue-triage/) | Use when triaging business users' Azure DevOps work items to decide readiness for agents or tag needs-business / need… |
| [kull-generic-backend](./skills/kull-generic-backend/) | Use when working with Kull.GenericBackend ASP.NET Core middleware (NuGet, DB-stored-procedure REST endpoints, OData/f… |
| [maintenance](./skills/maintenance/) | Use when running periodic BMS repo upkeep (/maintenance <mode>): dead-code, bump, lint, audit, prod, nightly, warning… |
| [mockup-to-spec](./skills/mockup-to-spec/) | Turn a UI mock-up (clickable HTML, screenshots) plus requirement decks into a spec and screenshot-backed PRs for an e… |
| [monorepo](./skills/monorepo/) | Use when building or extracting reusable full-stack feature modules in uv and Bun monorepos. |
| [pdf-typst](./skills/pdf-typst/) | Use when generating server-side PDFs (invoices, reports, letters, labels) from data or templates with Typst instead o… |
| [playwright-python](./skills/playwright-python/) | Use when automating or visually verifying web pages with Playwright in Python: screenshots, DOM dumps, accessibility… |
| [prek](./skills/prek/) | Use when configuring prek (fast Rust pre-commit alternative), prek.toml, formatters (ruff, biome, sqlfmt), or secret… |
| [python-autotuner](./skills/python-autotuner/) | Use when optimizing, benchmarking, simplifying, or fixing slow or broken Python files or functions. Triggers: "/pytho… |
| [python-background](./skills/python-background/) | Background work in Python/FastAPI apps: when a BackgroundTask is enough and when to use a Postgres queue (pgqueuer).… |
| [remove-ai-writing](./skills/remove-ai-writing/) | Use when removing AI writing tells or stiff phrasing from EN/DE/FR/IT prose ('de-slop my text', 'make this more human… |
| [rich-data-tables](./skills/rich-data-tables/) | Use when building a table, list view or dashboard panel of records with amounts, dates or statuses, before rendering… |
| [scientific-revision](./skills/scientific-revision/) | Use when verifying citations, CrossRef/Scholar references, bibliography consistency, and prose quality in academic pa… |
| [spark-connect](./skills/spark-connect/) | Use when running PySpark locally against a remote Databricks cluster via Spark Connect (databricks-connect, get_spark… |
| [sql-optimization](./skills/sql-optimization/) | Use when tuning slow SQL queries, designing indexes, or analyzing execution plans across MySQL, PostgreSQL, SQL Serve… |
| [tanstack-best-practices](./skills/tanstack-best-practices/) | TanStack Query and Router in React: query keys, staleTime, invalidation, mutations, cancelling requests, type-safe ro… |
| [tear](./skills/tear/) | Property-based tests (@anomaly/tear/pbt, tear-pbt) and deterministic concurrency/model tests (tear-host, tear test) w… |
| [testing-strategy](./skills/testing-strategy/) | Use when adding or reviewing tests for a backend endpoint or user-facing flow (HTTP-level and Playwright e2e playbook… |
<!-- SKILLS_TABLE_END -->

---

## Installation

### Claude Code Plugin

Add to `~/.claude/settings.json` to install all plugins:

```json
{
  "extraKnownMarketplaces": {
    "bmsuisse-skills": {
      "source": {
        "source": "github",
        "repo": "bmsuisse/skills"
      }
    }
  },
  "enabledPlugins": {
    "coding@bmsuisse-skills": true,
    "onetrade@bmsuisse-skills": true,
    "databricks@bmsuisse-skills": true,
    "sql@bmsuisse-skills": true,
    "writing@bmsuisse-skills": true,
    "ui@bmsuisse-skills": true,
    "ponytail@bmsuisse-skills": true,
    "azure-deploy@bmsuisse-skills": true,
    "azure-diagnostics@bmsuisse-skills": true
  }
}
```

| Plugin                             | Contents                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `coding@bmsuisse-skills`           | Python, FastAPI, testing, scaffolding, and general coding skills          |
| `ui@bmsuisse-skills`               | Frontend: bmsui/datagrid, BMS design, TanStack, TypeScript, data tables, design/QA review |
| `onetrade@bmsuisse-skills`         | C-AL / Classic NAV codeunit analysis                                      |
| `databricks@bmsuisse-skills`       | Databricks CLI, Spark Connect, Fabricks (framework skills as dependency)  |
| `sql@bmsuisse-skills`              | SQL style + tuning, dimensional modeling, DuckDB, pgdevkit (dependency)   |
| `writing@bmsuisse-skills`          | Scientific and academic writing revision                                  |
| `bms@bmsuisse-skills`              | `/bms` router; installs `coding`, `ui`, `sql`, `databricks`, `nanolize`, `ponytail` as dependencies |
| `ponytail@bmsuisse-skills`         | Lazy senior dev mode: simplest solution that works (DietrichGebert)       |
| `azure-deploy@bmsuisse-skills`     | Azure deployments via azd/terraform/az with validation and RBAC checks    |
| `azure-diagnostics@bmsuisse-skills`| Azure production diagnostics via AppLens, Monitor, and resource health    |
| `nanolize@bmsuisse-skills`         | Rewrite a repo to much less code, verified by behavior checks (NVlabs; needs its CLI) |

Then run these commands in Claude Code to apply the configuration:

```bash
# Add the marketplace (one-time setup — alternative to editing settings.json manually)
/plugin marketplace add bmsuisse/skills

# Install the plugins you want (or install all of them, as below)
/plugin install coding@bmsuisse-skills
/plugin install ui@bmsuisse-skills
/plugin install onetrade@bmsuisse-skills
/plugin install databricks@bmsuisse-skills
/plugin install sql@bmsuisse-skills
/plugin install writing@bmsuisse-skills
/plugin install bms@bmsuisse-skills
/plugin install ponytail@bmsuisse-skills
/plugin install azure-deploy@bmsuisse-skills
/plugin install azure-diagnostics@bmsuisse-skills
/plugin install nanolize@bmsuisse-skills

# After any config change, reload without restarting
/reload-plugins
```

| Command                                    | Description                                                           |
| ------------------------------------------ | --------------------------------------------------------------------- |
| `/plugin`                                  | Open the interactive plugin manager (browse, install, enable/disable) |
| `/plugin install <name>@bmsuisse-skills`   | Install a specific plugin                                             |
| `/plugin uninstall <name>@bmsuisse-skills` | Remove a plugin                                                       |
| `/plugin enable <name>@bmsuisse-skills`    | Re-enable a disabled plugin                                           |
| `/plugin disable <name>@bmsuisse-skills`   | Disable without uninstalling                                          |
| `/reload-plugins`                          | Reload all active plugins without restarting Claude Code              |

### Using the Plugin

Once installed, skills are available as **slash commands** in Claude Code. Type `/` to see all available commands, or invoke them directly:

```
/coding-guidelines-python      # activate Python coding standards
/fastapi-guideline             # load FastAPI best practices
/init-app-stack                # new project from a Copier template: web app (FastAPI or Axum + React) or CLI (Typer or clap)
/databricks-cli                # Databricks CLI operations
/autoresearch                  # start an autonomous research loop
/deslop                        # clean AI slop from code or PRs
```

Skills also **auto-trigger** based on context — if a skill's description matches what you're doing, Claude Code may load it automatically without a slash command.

#### Hooks (automatic tool remapping)

The plugin ships with **PreToolUse hooks** that automatically rewrite shell commands to use preferred tooling:

| You type                    | Gets remapped to                    |
| --------------------------- | ----------------------------------- |
| `python script.py`          | `uv run python script.py`           |
| `python -m pytest`          | `uv run -m pytest`                  |
| `pip install foo`           | `uv add foo`                        |
| `pytest`, `ruff`, `ty` | `uv run pytest`, `uv run ruff`, ... |
| `npm install`               | `bun install`                       |
| `npm install foo`           | `bun add foo`                       |
| `npx foo`                   | `bunx foo`                          |
| `yarn add foo`              | `bun add foo`                       |
| `pnpm run dev`              | `bun run dev`                       |

This happens transparently — no config needed. The hooks activate for any plugin that includes them (`coding`, `bms`, etc.).

#### Plugin contents

Each plugin bundles a curated set of skills:

| Plugin             | Skills included                                                                                                                                                                              | Use case                          |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `coding`           | autoresearch, coding-guidelines-python, deslop, fastapi-guideline, init-app-stack, testing-strategy, … (see marketplace.json) | General dev work |
| `ui`               | bmsui, bms-frontend-design, tanstack-best-practices, coding-guidelines-typescript, rich-data-tables, inter-without-ai-slop, design-review, bms-ui-review | Frontend work |
| `onetrade`         | codeunit-analyzer                                                                                                                                                                            | Classic NAV / C-AL analysis       |
| `databricks`       | databricks-cli, spark-connect, databricks-sql-autotuner, fabricks-glossary, fabricks-sql-analyzer, fabricks-devops-issues(-resolver); depends on `fabricks` (fabricks-framework/fabricks) | Databricks & Fabricks |
| `sql`              | coding-guidelines-sql, sql-optimization, data-modeling-dimensional, duckdb; depends on `pgdevkit` (bmsuisse/pgdevkit) | SQL & databases |
| `writing`          | remove-ai-writing, scientific-revision                                                                                                                                                       | Writing & docs                    |
| `bms`              | bms (router only); depends on `coding`, `ui`, `sql`, `databricks`, `nanolize`, `ponytail` | All BMSuisse standards via `/bms` |
| `ponytail`         | ponytail, ponytail-review, … *(vendored from DietrichGebert/ponytail, needs `bun`)* | Less over-engineering |
| `azure-deploy`     | azure-deploy *(from microsoft/azure-skills)*                                                                                                                                                 | Azure deployments                 |
| `azure-diagnostics`| azure-diagnostics *(from microsoft/azure-skills)*                                                                                                                                           | Azure production diagnostics      |
| `nanolize`         | nanolize, nanolize-run, nanolize-product, simplify-code *(from NVlabs/nanolize)* | Code-size reduction |

---

### Codex CLI Plugin

Codex installs the same plugins from `.agents/plugins/marketplace.json`. Plugin `dependencies` (`bms`, `sql`, `databricks`) are Claude Code only: in Codex install `sql` + `pgdevkit`, `databricks` + `fabricks` and the plugins behind `bms` explicitly:

```bash
codex plugin marketplace add bmsuisse/skills
codex plugin add coding@bmsuisse-skills
```

Skills carry over, and so do the `dev-workflow` hooks (PR-publish gate, worktree-only edits): trust them once in `/hooks` inside `codex`. Not carried over: the command-remapping hooks, the agent files (Codex follows generated dispatch cards in `skills/dev-workflow/references/codex-agents/` instead) and the `bdt-status` mod. See `docs/installation.md`.
`.agents/plugins/marketplace.json` is generated from `.claude-plugin/marketplace.json`: after changing the Claude marketplace or an `agents/*.md` file run `node scripts/sync-codex.mjs`, CI fails when the generated files differ.

### skills CLI

The `skills` CLI reads directly from GitHub — no registration needed.

### Install a specific skill

```bash
# recommended
bun x skills add https://github.com/bmsuisse/skills --skill <skill-name>
# alternative
npx skills add https://github.com/bmsuisse/skills --skill <skill-name>
```

### Install all skills

```bash
# recommended
bun x skills add https://github.com/bmsuisse/skills
# alternative
npx skills add https://github.com/bmsuisse/skills
```

The CLI auto-detects your agent platform and installs into the right directory:

| Platform    | Directory                             |
| ----------- | ------------------------------------- |
| Claude Code | `.claude/skills/`                     |
| Cursor      | `.cursor/rules/`                      |
| Codex CLI   | `~/.codex/skills/`                    |
| Antigravity | `.agents/skills/` or `.agent/skills/` |
| Gemini CLI  | auto-detected                         |

### Browse on skills.sh

```
https://skills.sh/bmsuisse/skills/<skill-name>
```

> Skills appear on the [skills.sh leaderboard](https://skills.sh) automatically based on install telemetry — no manual registration required.

### Verify installation

Start a new session and ask your agent something that should trigger the skill.

---

## BMS Master Skill

`/bms` is a master skill that activates the full bmsuisse coding context in one command. It routes to the relevant sub-skills based on a sub-command.

### Sub-commands

| Command       | Loads                                                                                               | Good for                                    |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `/bms`        | coding-guidelines-sql · coding-guidelines-python · coding-guidelines-typescript · fabricks-glossary | General session — all core standards active |
| `/bms sql`    | coding-guidelines-sql · sql-optimization · fabricks-glossary                                        | SQL authoring, reviews, refactoring         |
| `/bms python` | coding-guidelines-python                                                                            | Python development, PR reviews              |
| `/bms data`   | data-modeling-dimensional · fabricks-glossary                                                       | Designing or reviewing fact/dim tables      |

For deep optimization work, chain with the specialized skills:

- SQL benchmarking → `/databricks-sql-autotuner`
- Python benchmarking → `/python-autotuner`

### How it works

```
/bms sql
  │
  ├─ reads bms/SKILL.md          (master router, ~2.5k chars)
  │
  ├─ runs load_skills.py sql     (helper script)
  │     └─ concatenates:
  │           coding-guidelines-sql/SKILL.md
  │           sql-optimization/SKILL.md
  │           fabricks-glossary/SKILL.md
  │
  └─ applies all rules → "BMS SQL active."
```

The helper script at `skills/bms/scripts/load_skills.py` concatenates the relevant `SKILL.md` files and prints them as combined content. Each sub-skill remains the single source of truth — no duplication.

### Install

**Plugin (recommended)** — installs bms + all sub-skills as a self-contained plugin:

```bash
claude plugin marketplace add bmsuisse/skills
claude plugin install bms@bmsuisse-skills
```

**skills CLI** — installs the bms skill only (sub-skills must already be installed):

```bash
bun x skills add https://github.com/bmsuisse/skills --skill bms  # recommended
npx  skills add https://github.com/bmsuisse/skills --skill bms  # alternative
```

### Plugin path resolution

When installed as a plugin, `load_skills.py` resolves sub-skill paths via the `CLAUDE_PLUGIN_ROOT` environment variable that Claude Code injects at runtime. In the repo, it falls back to the repo-relative path. This means the script works correctly in both contexts without configuration.

---

## Adding a Skill

Use **skill-creator** to guide you through the full lifecycle — drafting, test cases, evaluation, and iteration:

```bash
bun x skills add https://github.com/anthropics/skills --skill skill-creator  # recommended
# npx skills add https://github.com/anthropics/skills --skill skill-creator
```

Then ask your agent: _"Help me create a skill for X"_ and it will walk you through intent capture, writing the `SKILL.md`, running test cases, reviewing results, and iterating until the skill is ready.

Also helpful is the playwright-cli skill, which you can install like this:

```bash
bun install -g @playwright/cli@latest
bunx playwright-cli install --skills
```

You can give a hint to the agent to use playwright cli to query complex web pages with javascript.

### Structure

Each skill lives in its own directory under `skills/`:

```
skills/
└── your-skill-name/
    ├── SKILL.md          ← required: instructions + YAML frontmatter
    ├── scripts/          ← optional: helper scripts
    ├── references/       ← optional: reference documentation
    └── assets/           ← optional: templates, icons, etc.
```

### SKILL.md format

```markdown
---
name: your-skill-name
description: What the skill does and when to trigger it. Be specific — this is how the agent decides whether to use it.
---

# Your Skill

Instructions for the agent to follow...
```

### Workflow

1. Create a branch: `git checkout -b skill/<skill-name>`
2. Create `skills/<skill-name>/SKILL.md`
3. Merge to `main` — CI auto-updates the **Available Skills** table above

---

## Repo Structure

```
.
├── skills/                   ← canonical skill sources
│   └── <skill-name>/
│       ├── SKILL.md
│       ├── scripts/
│       └── references/
├── .agents/plugins/          ← Codex marketplace, generated by scripts/sync-codex.mjs
├── .agents/skills/           ← runtime: Antigravity (git-ignored)
├── .claude/skills/           ← runtime: Claude Code (git-ignored)
├── scripts/update_readme.py  ← auto-generates the skills table in README.md
└── .github/workflows/        ← CI: auto-updates README on push to main
```

> The `Available Skills` table is auto-generated by CI on every push to `main`. Never edit it manually.

---

## Updating Third-Party Skills

```bash
bun x skills update  # recommended / npx skills update
```
