# Fabricks Dimensional Modeling — Layer Conventions, Config & Metadata

## What Each Layer Does

### Bronze / Staging (`bronze/staging/`)
- Databricks notebooks extract source data (SQL Server, APIs) to ADLS Delta files.
- Config-driven: one `_config.<source>.yml` per source system, one entry per source table.
- Raw/abbreviated column names as emitted by the source; no SQL table definitions yet.

### Silver / Raw (`silver/raw/`)
- Config-driven registration as Delta tables (`change_data_capture: scd1`); no hand-written `CREATE TABLE`.
- Framework CDC metadata columns added automatically: `__valid_from`, `__valid_to`, `__is_current`, `__is_deleted`, `__key`.
- No column renaming or business logic yet.

### Gold / Transf / SCD2 (`gold/transf/scd2/`)
- Joins header + line tables using temporal validity windows to capture full attribute history.
- Adds `__operation` (`upsert`/`delete`) and preserves `__valid_from`/`__valid_to`.
- Output: `transf.scd2_<entity>` (consumed by `merger/`, not directly by `core/`).

### Gold / Transf / Merger (`gold/transf/merger/`)
- `UNION ALL` of source variants; adds `__source` (`"sws"`, `"onprem"`, `"calenso"`).
- Renames abbreviations to business names (`ordnr` → `order_id`).
- Enriches with 40+ reference joins and derived flags (`is_transport`, `is_special_order`, `is_direct_order`).
- Business IDs only — **no surrogate keys yet**.

### Gold / Transf / Fact (`gold/transf/fact/`)
- Multi-CTE heavy business calculations (450+ lines for `sales_order`): stock transfer, liquidation, date corrections, account profit/loss assignment, standard cost/margin, working-day due dates, backlog/invoiced flags.
- Business IDs only — **no surrogate keys yet**.

### Gold / Transf / Dim (`gold/transf/dim/`)
- Lightweight current-state lookups using `QUALIFY row_number() over (...) = 1`.

### Gold / Core / Dim (`gold/core/dim/`)
- Conformed dimensions with `__identity` (via `udf_identity_v2()`) and `__key` (composite business key string).
- SCD2 splits into `dim_<entity>` (`__is_current = true`) and `dim_<entity>_hist` (all versions).

### Gold / Core / Fact (`gold/core/fact/`)
- Joins `transf.fact_<entity>` to conformed dimensions, converting `*_id` → `*_sk` via `udf_identity_v2()` and applying temporal joins for SCD2 dims.
- Validated by `min_rows:` in config.

### Semantic / Semantic (`semantic/semantic/`)
Pure BI presentation layer — **zero business logic**:
- **Does:** rename to display names (backtick-quoted spaces), filter rows (e.g., invoiced only), apply display UDFs (`udf_combi_field`, `udf_partition_from_date_sk_v2`), filter SCD2 dims to `__is_current = true`, conditionally null inapplicable keys (`if(is_invoiced, sales_date_sk, null)`), declare `partition_by` and `parents`.
- **Does NOT:** join to other tables, calculate measures, or apply business rules.

## Config Files (`_config.*.yml`)

```yaml
# gold/transf/merger/_config.merger.yml
- job:
    step: transf
    topic: merger
    item: sales_order
    options:
      mode: complete
    check_options:
      post_run: true

# gold/core/fact/_config.fact.yml
- job:
    step: core
    topic: fact
    item: sales_order
    options:
      mode: complete
    tags: [sales_order]
    check_options:
      post_run: true
      min_rows: 68818365

# semantic/semantic/fact/_config.fact.yml
- job:
    step: semantic
    topic: fact
    item: sales_order
    tags: [sqlai_sales]
    options:
      mode: complete
      parents:
        - core.fact_sales_order_invoiced
    check_options:
      post_run: true
      min_rows: 100000
    table_options:
      partition_by: [partition_year, _partition_v2]
```

| Option | Values | When to use |
|---|---|---|
| `mode: complete` | full rebuild | Fact tables, most dims |
| `mode: update` | incremental merge | Large SCD2 tables with CDC |
| `change_data_capture: scd1` / `scd2` | merge current / insert versions | Type 1 / Type 2 dims |
| `tags` | string list | Dependency ordering across jobs |
| `parents` | table list | Explicit upstream dependency |
| `min_rows` | integer | Fail job on unexpected row drop |
| `post_run` | bool | Run `<item>.post_run.sql` after load |

## Metadata Columns

| Column | Type | Meaning |
|---|---|---|
| `__key` | string | Business key (`*` separator) |
| `__identity` | bigint | Surrogate key |
| `__valid_from` / `__valid_to` | timestamp | SCD2 validity window |
| `__is_current` | boolean | Active SCD2 version |
| `__is_deleted` | boolean | Soft-delete from source CDC |
| `__operation` | string | `upsert` or `delete` |
| `__source` | string | Source system (`"sws"`, `"onprem"`) |
| `_metadata` | struct | Framework audit metadata — never overwrite |
