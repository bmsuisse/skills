---
name: monorepo
description: Build or extract reusable feature modules in BMS uv and Bun monorepos using the OneSales and Portal pattern.
---

# BMS monorepos

Use one uv and Bun workspace per product. Find its root from `[tool.uv.workspace]`, `package.json` workspaces, and the `justfile`. Install from there with the repo's `just install` and keep one lockfile per package manager.

## Boundaries

- `apps/<app>/` owns the deployable shell, composition, app settings, branding, and adapters for app-specific services.
- `modules/<feature>/` owns a reusable feature. Put its backend and frontend in workspace members as needed, with its tests, API client, translations, and database objects alongside the owning code where applicable.
- `core/` (OneSales) or `packages/` (Portal) holds shared infrastructure and contracts, such as identity dependencies, host interfaces, and UI registries.

Apps import the modules they select and the shared foundation. The foundation has no app or feature dependencies. Modules use the foundation and stay independent of app code, including shell aliases and generated shell clients. OneSales permits explicit module dependencies declared in `[tool.onesales.module].depends` and `LAYERS.toml`. Portal prohibits sibling module imports. For host-specific behavior, let the app supply an adapter through a typed port, dependency override, or registry.

## Add or extract a module

1. Give each member its own manifest and direct dependencies. Register it in the workspace if the existing globs do not cover it. Use `{ workspace = true }` in `[tool.uv.sources]` and `workspace:*` in Bun. Expose frontend entry points through package `exports` and import by package name.
2. Compose it explicitly in each consuming app. Mount its FastAPI router and wire its lifecycle, required adapters, and frontend routes or contributions through the shell. Generate a module client from its own OpenAPI schema when it has a frontend API. Preserve existing URLs, page keys, and persisted identifiers during extraction.
3. Keep import guards, CI selection, and deployment packaging aware of the new member. Check that the deployable app includes the selected backend packages and their runtime assets. Run backend tests per member, frontend checks for the module, and a composition or smoke check in the consuming app.

## Reference implementations

- **OneSales.** Start in `onesales/docs/agents/modules.md` and `new-opco.md` in the same directory. Use `modules/route-planning` for a full-stack module and `apps/template` for app composition. The shell composes `Module` descriptors and frontend host adapters. Update the module map, layer declarations, and CI path config. Register the module's `database/` in each consuming app's `[tool.pgdevkit].database_dirs` when present. Run `just architecture-check-strict`, `just test-module <name>`, and the relevant app checks. [OneSales repository](https://dev.azure.com/bmeurope/BMS%20%E2%80%93%20MyPage/_git/OneSales)
- **Portal.** Start in `docs/module-contract.md` and `modules/tracktrace`. Require `Depends(portal_core.current_user)` on the module router. The shell supplies the session check, mounts the router, and registers lifespan and status in `apps/portal/backend/application.py`. Start connections and migrations in the background and report `unavailable` until ready. The frontend merges lazy pages through `@portal/app-kit` and gates them by module status. Add backend packages to `apps/portal/backend/deployment/artifact_layout.json` and enforce boundaries with Ruff and Biome. [Portal repository](https://dev.azure.com/bmeurope/BMS%20-%20Data/_git/Portal)
