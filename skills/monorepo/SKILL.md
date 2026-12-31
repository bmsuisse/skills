---
name: monorepo
description: >
  Use when building or extracting reusable full-stack feature modules in uv
  and Bun monorepos.
---

# Monorepos with reusable modules

Use one workspace root for uv and Bun, with one lockfile per package manager. Each Python or frontend member declares its direct dependencies. Link local packages with `{ workspace = true }` in `[tool.uv.sources]` and `workspace:*` in Bun. Import frontend modules by package name through their public `exports`.

## Ownership and dependencies

- `apps/<app>/` owns the deployable app, module selection and wiring, app settings, and adapters to app-specific services.
- `modules/<feature>/` owns the feature's backend, frontend, API client, and tests as needed. Keep its schema and migrations, infrastructure, translations, and documentation with the module when it owns them. Each app includes the resources for the modules it enables.
- `packages/` or `core/` holds shared infrastructure and contracts, such as identity dependencies and UI extension points.

Apps depend on their selected modules and shared packages. Modules use shared contracts and receive app-specific implementations through interfaces, dependency injection, or registries. Imports from modules into apps and from shared packages into features violate this direction. Enforce the boundaries with lint rules or architecture tests. Declare any allowed module-to-module dependencies explicitly and keep them acyclic.

## Compose and verify

1. Register the package in the workspace. In each consuming app, mount its API router and UI routes and wire its auth, lifecycle, and adapters. Use the app's identity and access checks on module routes. For optional modules, run slow startup work in the background and gate the feature until it is ready.
2. Generate a frontend client from the module's own OpenAPI schema when needed. Preserve existing URLs and persisted identifiers when extracting a feature.
3. Update CI and deployment packaging to include the selected modules and their runtime assets. Run tests per member and verify the composed feature through a consuming app.

## PostgreSQL with pgdevkit

- For one database assembled from several modules, list the shared, selected module, and app `database/` folders in the app's `[tool.pgdevkit].database_dirs`, with shared definitions first. Include the corresponding migrations in that database's deployment. Keep one owner per database object. [Composing database folders](https://github.com/bmsuisse/pgdevkit/blob/main/docs/database-layout.md#several-folders-and-alter-files)
- For separate databases in the same monorepo, give each database its own pgdevkit project configuration with a distinct `[tool.pgdevkit].name` and the folders for that database. Run `pgdb testdb` from the corresponding project directory to provision isolated test databases per project and worktree. [Test database isolation](https://github.com/bmsuisse/pgdevkit#pgdb-testdb)
