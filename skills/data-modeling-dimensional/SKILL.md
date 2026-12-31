---
name: data-modeling-dimensional
description: >
  Use when designing or reviewing Fabricks fact/dimension tables, choosing
  SCD1/SCD2, placing logic across bronze/silver/gold/semantic layers, or
  defining business/surrogate keys and bridge tables.
---

# Dimensional Data Modeling — Fabricks Platform

Production conventions traced from the Fabricks.Runtime `sales_order` pipeline.

## Pipeline Architecture

Every entity flows strictly forward — never introduce backward dependencies:

```text
Source System (SQL Server / ERP)
  -> bronze/staging/     Extract to ADLS Delta (_config.<source>.yml)
  -> silver/raw/         Register Delta tables with CDC metadata (scd1)
  -> gold/transf/        scd2/ | merger/ (union+rename+enrich) | fact/ (heavy math) | dim/
  -> gold/core/          Conformed dims (__identity, __key, __is_current) & facts (*_sk)
  -> semantic/semantic/  BI-only renames, filters, display UDFs, partitioning
```

## Where Logic Belongs

Put logic in the **earliest layer where all required data is available**. A non-key join in `core/` usually belongs in `transf/fact/`.

| Task | Layer |
|---|---|
| Source extraction config | `bronze/staging/` |
| Registering a new source table | `silver/raw/` |
| Full attribute history (SCD2) | `gold/transf/scd2/` |
| Union variants / rename raw columns | `gold/transf/merger/` |
| Reference enrichment | `gold/transf/merger/` (simple) or `gold/transf/fact/` (complex) |
| Margins, costs, dates, status flags | `gold/transf/fact/` |
| Lightweight current-state lookup | `gold/transf/dim/` |
| Conformed dims & surrogate keys (`*_sk`) | `gold/core/dim/`, `gold/core/fact/` |
| Display names, BI filters, partitioning | `semantic/semantic/` |

## Core Key Rules

- **Business key (`_key` / `_bk`):** Natural ID from source (composite via `udf_key()`).
- **Surrogate key (`_sk` / `__identity`):** Always generate with `udf_identity_v2(key, table)` — never compute manually.
- **Historized key (`_hsk`):** Temporal FK into `dim_*_hist` (SCD2).
- **Sentinels:** `-1` = NULL source BK, `-2` = missing dim match (via `udf_sentinel()`).

## Reference Files

- [`references/layer-conventions.md`](references/layer-conventions.md) — Layer-by-layer contracts, `_config.*.yml` examples, metadata columns, and semantic layer rules.
- [`references/patterns.md`](references/patterns.md) — Key ranges, fact/SCD1/SCD2/bridge/degenerate dim design, temporal joins, and common UDF table.
