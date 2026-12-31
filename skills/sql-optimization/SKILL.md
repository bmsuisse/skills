---
name: sql-optimization
plugin: sql
description: >
  Use when tuning slow SQL queries, designing indexes, or analyzing execution
  plans across MySQL, PostgreSQL, SQL Server, Oracle, or Databricks. For BME
  naming and style conventions, see coding-guidelines-sql.
---

# SQL Performance Optimization

Optimize SQL for `${selection}` (or the full project) using database-portable tuning patterns. Before rewriting any SQL or Python, read project config (`pyproject.toml`, `.sqlfmt.toml`, `ruff.toml`, `setup.cfg`, `.editorconfig`) and match its formatter and `line_length` settings.

## Methodology

1. **Identify** slow queries with database slow-log / stats views.
2. **Analyze** execution plans (`explain`, `explain analyze`, `explain cost`) for full scans, high row counts, shuffles, or missing indexes.
3. **Optimize** using the rules below (and database-specific patterns in the references).
4. **Verify** with realistic data volumes and re-inspect the plan.
5. **Monitor** regression metrics and index usage over time.

## High-Leverage Rules

- **Explicit columns:** Never `select *`; alias-prefix every column with meaningful aliases (`ord.id`, `cust.name`).
- **Push filters early:** Avoid wrapping indexed columns in functions (`year(col)`, `lower(col)`). Use half-open ranges (`>=` / `<`) instead of `between` on timestamps; use Databricks collations (`collate utf8_lcase`) for case/accent-insensitive filters.
- **CTEs & windows over subqueries:** Replace correlated subqueries and `row_number()` wrappers with CTEs + `qualify`; use `group by all` where supported.
- **NULL-safe anti-joins & existence:** Prefer `not exists` / left anti-join over `not in`; prefer `exists` over `count(*) > 0`.
- **Pagination & writes:** Use cursor pagination over large `offset`; batch multi-row inserts/updates.
- **Indexes & clustering:** Design selective composite, covering, and partial indexes (OLTP); Z-ORDER / Liquid Clustering (Databricks Delta).

## Reference Files

- [`references/tuning-playbook.md`](references/tuning-playbook.md) — Before/after SQL rewrites for joins, pagination, `group by all`, `qualify`, collations, `or` vs `union all`, batching, indexes, and correctness patterns.
- [`references/execution-plans.md`](references/execution-plans.md) — Monitoring queries (MySQL, PostgreSQL, SQL Server, Databricks) and the full optimization checklist.
