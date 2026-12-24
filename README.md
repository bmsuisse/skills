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
| [agent-coordinator](./skills/agent-coordinator/) | Coordinate several agents working in parallel on one repo: partition the work, give each agent a worktree off a polic… |
| [aiochannel-python](./skills/aiochannel-python/) | Correct patterns for channel-based asyncio concurrency in Python using the aiochannel library. Use this skill wheneve… |
| [autoresearch](./skills/autoresearch/) | Autonomous iterative optimization loop for Python, SQL, ML, and Spark/Databricks. Define a measurable goal; the skill… |
| [azure-cost](./skills/azure-cost/) | Query, analyze, and reduce Azure spending via the Cost Management REST API and Azure CLI. Covers cost breakdowns by s… |
| [bms](./skills/bms/) | Master skill for the bmsuisse platform — routes to the relevant skills based on sub-command. Use /bms for core guidel… |
| [bms-code-review](./skills/bms-code-review/) | BMS code review that fans out one focused subagent per concern (architecture, duplication, security, correctness, age… |
| [bms-frontend-design](./skills/bms-frontend-design/) | The BMS visual identity for internal web apps, built on the shared `@bmsuisse/ui` (sidebar/nav, form, dialog, and oth… |
| [bms-plan-review](./skills/bms-plan-review/) | Review an implementation plan before any code is written: checks it against BMS conventions and the existing skills (… |
| [bms-ui-review](./skills/bms-ui-review/) | Whole-app UI review of a BMS web app: static checks on the source (shared package versions, wording, tokens, componen… |
| [bmsapp-native](./skills/bmsapp-native/) | Use when a web app or FastAPI backend should talk to the BMS iOS app (`@bmsuisse/app-native`, `bmsdna-app-native`). T… |
| [bmsui](./skills/bmsui/) | Pick the right shared component from `@bmsuisse/ui` / `@bmsuisse/datagrid` before writing a local one: dialogs, forms… |
| [branching-strategy](./skills/branching-strategy/) | Set up or audit a repo's dev -> test -> main branching, build policies, per-area test labels and nightly deploy. |
| [catch-up](./skills/catch-up/) | Resume old work from open draft PRs and issues. Use for "catch up", "finish PR N", "what is still open". |
| [clean-code](./skills/clean-code/) | Language-agnostic, pragmatic clean-code principles for writing and refactoring code at BMS: naming, function size and… |
| [clockify](./skills/clockify/) | Query and log time entries in Clockify via its REST API — check a timesheet, look up the workspace/user/project, crea… |
| [code-comments](./skills/code-comments/) | Write and review code comments so they earn their place instead of adding noise. Use this whenever writing new code (… |
| [codebase-design](./skills/codebase-design/) | Shared vocabulary and principles for designing deep modules (module, interface, depth, seam, adapter, leverage, local… |
| [codeunit-analyzer](./skills/codeunit-analyzer/) | Comprehensive C-AL performance analyzer for Classic Microsoft Dynamics NAV (Navision). Targets Classic NAV anti-patte… |
| [coding-guidelines-python](./skills/coding-guidelines-python/) | Apply and enforce Python-specific coding standards. Use alongside coding-guidelines for any Python file — covers typi… |
| [coding-guidelines-sql](./skills/coding-guidelines-sql/) | SQL and data warehouse coding guidelines for the BME data platform. Use whenever writing, reviewing, or refactoring S… |
| [coding-guidelines-typescript](./skills/coding-guidelines-typescript/) | Apply and enforce TypeScript-specific coding standards. Use alongside coding-guidelines for any TypeScript file — cov… |
| [consolidate-tests](./skills/consolidate-tests/) | Shrink a pytest suite to fewer, clearer tests with the same behavioural strength: parametrize copy-paste variants, me… |
| [cross-repo-discovery](./skills/cross-repo-discovery/) | Find where a repo lives — locally or in the Azure DevOps org — before assuming a piece of functionality doesn't exist… |
| [data-modeling-dimensional](./skills/data-modeling-dimensional/) | Dimensional data modeling guide for the Fabricks platform — covers the full pipeline from staging through raw, transf… |
| [databricks-cli](./skills/databricks-cli/) | Databricks CLI operations: auth, profiles, data exploration, bundles, and notebook execution. Use this skill for ANY… |
| [databricks-sql-autotuner](./skills/databricks-sql-autotuner/) | Databricks SQL query optimizer and error fixer: analyzes a slow or broken SQL query, rewrites it for speed using SQL-… |
| [dead-code-audit](./skills/dead-code-audit/) | Find unused functions, classes, exports, files, stale or unused dependencies, outdated and vulnerable packages, and c… |
| [design-review](./skills/design-review/) | Review a web app or page for visual design quality — layout, spacing, typography, colour/contrast, visual hierarchy,… |
| [deslop](./skills/deslop/) | Remove AI slop from code and pull requests. Use this skill whenever the user wants to clean up AI-generated code, rev… |
| [dev-cleanup](./skills/dev-cleanup/) | Free disk space on a developer workstation: scan podman/docker storage, uv/npm/bun/pnpm/pip/cargo/NuGet/gradle caches… |
| [dev-workflow](./skills/dev-workflow/) | End-to-end workflow for non-trivial coding tasks: worktree, draft PR early, implement, review, test, publish. Trigger… |
| [duckdb](./skills/duckdb/) | Guide for working with DuckDB — CLI usage, SQL execution, reading files (CSV, Parquet, JSON, Excel), extensions (http… |
| [ducklake](./skills/ducklake/) | Guide for working with DuckLake — the open lakehouse format and DuckDB extension that pairs a SQL catalog (metadata,… |
| [fabricks-devops-issues](./skills/fabricks-devops-issues/) | Orchestrates Azure DevOps "Issue" work-item workflows in the Fabricks.Runtime repo — listing open issues so the user… |
| [fabricks-devops-issues-resolver](./skills/fabricks-devops-issues-resolver/) | End-to-end resolver for Fabricks.Runtime DevOps issues that have already been diagnosed and locally fixed by the fabr… |
| [fabricks-glossary](./skills/fabricks-glossary/) | Use this skill whenever company-specific jargon, acronyms, or domain terminology is needed to answer correctly. |
| [fabricks-sql-analyzer](./skills/fabricks-sql-analyzer/) | Analyzes all SQL files in the Fabricks.Runtime repository, builds a dependency DAG, runs performance heuristics, and… |
| [fastapi-azure-auth](./skills/fastapi-azure-auth/) | Azure Entra ID SSO for FastAPI using cookie-based sessions (MSAL, /login → /callback → session). Trigger on: Azure AD… |
| [fastapi-guideline](./skills/fastapi-guideline/) | Use this skill whenever working with FastAPI — building APIs, adding routes, structuring projects, streaming response… |
| [history-lessons](./skills/history-lessons/) | Mine a mature repo's git history (reverts, commits that state a root cause, refactors, repeatedly-fixed files, option… |
| [improve-codebase-architecture](./skills/improve-codebase-architecture/) | Scan a codebase for architectural friction and propose "deepening" refactors that turn many shallow modules into fewe… |
| [init-app-stack](./skills/init-app-stack/) | Scaffold a new BMS project from a Copier template — web app (FastAPI or Axum backend + React/TanStack/@bmsuisse/ui fr… |
| [inter-without-ai-slop](./skills/inter-without-ai-slop/) | Use Inter as a UI typeface in data-dense B2B apps (dashboards, tables, cockpits) without triggering the "generic AI d… |
| [issue-triage](./skills/issue-triage/) | Triage business users' Azure DevOps work items: research, then mark ready for an agent or ask business/technical ques… |
| [kull-generic-backend](./skills/kull-generic-backend/) | Kull.GenericBackend — an ASP.NET Core middleware (Kull-AG/kull-generic-backend, NuGet package Kull.GenericBackend) th… |
| [maintenance](./skills/maintenance/) | Periodic upkeep of BMS uv/bun/Gradle/Cargo/NuGet repos, one mode per run: dead-code, bump, lint, audit, prod, nightly… |
| [mockup-to-spec](./skills/mockup-to-spec/) | Turn a UI mock-up (clickable HTML, screenshots) plus requirement decks into a spec and screenshot-backed PRs for an e… |
| [monorepo](./skills/monorepo/) | Build or extract reusable full-stack feature modules in uv and Bun monorepos. |
| [pdf-typst](./skills/pdf-typst/) | Generate PDFs (invoices, reports, letters, labels) from data or a template with Typst on the server, never with headl… |
| [playwright-python](./skills/playwright-python/) | Browser automation and visual verification with Playwright in Python. Use this whenever the user wants to drive a bro… |
| [prek](./skills/prek/) | Set up code formatting and pre-commit hooks using prek (fast Rust-based alternative to pre-commit) with prek.toml con… |
| [python-autotuner](./skills/python-autotuner/) | Python code optimizer and error fixer: analyzes a Python file or function, rewrites it for speed and quality one chan… |
| [python-background](./skills/python-background/) | Background work in Python/FastAPI apps: when a BackgroundTask is enough and when to use a Postgres queue (pgqueuer).… |
| [remove-ai-writing](./skills/remove-ai-writing/) | "Detect and surgically fix AI writing patterns in English, German, French, or Italian text. Use this skill whenever t… |
| [rich-data-tables](./skills/rich-data-tables/) | Use when building a table, list view or dashboard panel of records with amounts, dates or statuses, before rendering… |
| [scientific-revision](./skills/scientific-revision/) | Use this skill whenever the user wants to verify, revise, or improve a scientific essay, academic paper, or any writt… |
| [spark-connect](./skills/spark-connect/) | Guide for running PySpark code locally against a remote Databricks cluster via Spark Connect (databricks-connect). Us… |
| [sql-optimization](./skills/sql-optimization/) | "Universal SQL performance optimization assistant for comprehensive query tuning, indexing strategies, and database p… |
| [tanstack-best-practices](./skills/tanstack-best-practices/) | TanStack Query and Router in React: query keys, staleTime, invalidation, mutations, cancelling requests, type-safe ro… |
| [tear](./skills/tear/) | Property-based tests (@anomaly/tear/pbt, tear-pbt) and deterministic concurrency/model tests (tear-host, tear test) w… |
| [testing-strategy](./skills/testing-strategy/) | Decide what kind of test to write and in what order for a backend feature: HTTP-level first, then Playwright e2e for… |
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

### Paseo plugin

The `bdt-status` mod also exists as a [Paseo](https://paseo.sh) plugin: the branch's open PRs (title, build state, linked work items) as pills above each agent's composer. `azure-devops` adds a panel with the project's Azure DevOps pull requests, builds and work items, and starts an agent on a work item in one click.

```bash
paseo plugin install git:bmsuisse/skills:paseo/bdt-status
paseo plugin install git:bmsuisse/skills:paseo/azure-devops
```

`bdt-status` needs `bdt` on the daemon's `PATH`, `azure-devops` an Azure DevOps PAT (`AZURE_DEVOPS_EXT_PAT`) or `az login` on the daemon host. Both need plugins enabled in the daemon. See `docs/installation.md`.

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
├── paseo/                    ← Paseo plugins (install with `paseo plugin install git:bmsuisse/skills:paseo/<name>`)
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
