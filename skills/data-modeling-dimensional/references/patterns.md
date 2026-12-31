# Fabricks Dimensional Modeling — Keys, Tables & UDF Patterns

## Key Strategy

### 1. Business Key (`_key` in dim, `_bk` in fact)
Natural identifier from the source system. Keep `<dim>_bk` on the fact for debugging.

```sql
cu.no_ as __key
udf_key(array(fact.article_id::string, fact.row_type_id::string)) as article_key
```

### 2. Surrogate Key (`_sk` / `__identity`)
Always generate via `udf_identity_v2(key, table_name)` — never compute manually.

| Entity | Range | Strategy |
|---|---|---|
| `customer` | 1–150,000 | `udf_identity_numeric(key, 150000)` |
| `article` | 1–4,390,000 | `udf_identity_numeric(key, 4390000)` |
| `date` | YYYYMMDD | `date_format(key, "yyyyMMdd")` |
| `time` | HHmm | `date_format(key, "HHmm")` |
| Default | xxhash64 | `xxhash64(key)` |

### 3. Historized Surrogate Key (`_hsk`)
Points into a `dim_*_hist` SCD2 version rather than the current-state view:
```sql
udf_identity_v2(deh.__identity, 'employee_hist') as employee_hist_sk
```

### Sentinel Values

| Value | Meaning |
|---|---|
| `-1` | Business key was `NULL` in source (unknown/unmatched) |
| `-2` | Surrogate key join failed (dimension record missing) |
| Special positive | Domain-specific (e.g., `business_unit_sk = 5` for transport orders) |

```sql
udf_sentinel(concat(fact.article_id, fact.location_id), asi.__identity) as article_stock_information_sk
```

## Fact Table Design

Define the **grain** before writing SQL (one row = exactly one event, e.g., one sales order line).

| Column type | Example | Notes |
|---|---|---|
| Surrogate keys | `customer_sk`, `article_sk` | One per dim; resolved in `core/fact/` |
| Historized SK | `employee_hist_sk` | Temporal SCD2 FK |
| Business keys | `customer_bk`, `item_bk` | Debugging alongside surrogate |
| Degenerate dims | `row_type_id`, `order_status_id` | Small stable codes (< ~20 values); no dim table |
| Measures | `sales_amount`, `cost_amount` | Additive facts |
| Flags | `is_inter_company`, `is_transfer_order` | Boolean, `is_` prefix |
| Date keys | `sales_date_sk`, `creation_date_sk` | Integer FK to `dim_date` |

Temporal SCD2 join in `core/fact/`:
```sql
left join core.dim_employee_hist deh
    on deh.login = fact.sales_agent_login
    and fact.sales_date between deh.__valid_from and deh.__valid_to
```

## Dimension Table Design

- **SCD Type 1 (`transf/dim/`, `core/dim/`):** Current state only; one row per business key; stable `__identity`.
- **SCD Type 2 (`transf/scd2/`):** Full history (`__key`, `__identity`, `__valid_from`, `__valid_to`, `__is_current`, `__operation`, `__is_deleted`). Validity windows must be **contiguous with no gaps** (insert a dummy row at start date if needed). Semantic views filter `__is_current = true`.

## Bridge Tables (Many-to-Many)

```sql
udf_key(array(fact.article_id::string, fact.location_id::string)) as article_stock_information_key,
udf_sentinel(concat(fact.article_id, fact.location_id), asi.__identity) as article_stock_information_sk,

left join core.dim_article_stock_information asi
    on asi.article_id = fact.article_id
    and asi.location_id = fact.location_id
    and fact.row_type_id = 0
```

## Common UDFs Reference

| UDF | Purpose | Example |
|---|---|---|
| `udf_key(array<string>)` | Composite BK, `*` separator, `-1` nulls | `udf_key(array(article_id::string, row_type_id::string))` |
| `udf_identity_v2(key, table)` | Resolve BK to SK | `udf_identity_v2(customer_id, 'customer')` |
| `udf_sentinel(bk, sk)` | Nullable join: `-1` if BK null, `-2` if SK null | `udf_sentinel(fact.location_id, loc.__identity)` |
| `udf_combi_field(id, name)` | Semantic display `"Name (ID)"` | `udf_combi_field(customer_id, customer_name)` |
| `udf_partition_from_date_sk_v2(date_sk)` | Partition column (semantic only) | `udf_partition_from_date_sk_v2(sales_date_sk)` |
| `udf_time_identity(timestamp)` | Numeric time key | For time dim FK |
