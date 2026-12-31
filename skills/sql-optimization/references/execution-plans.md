# SQL Optimization — Execution Plans, Monitoring & Checklists

## Performance Monitoring Queries

```sql
-- MySQL
select sl.query_time, sl.lock_time, sl.rows_sent, sl.rows_examined, sl.sql_text
from mysql.slow_log as sl
order by sl.query_time desc;

-- PostgreSQL
select pss.query, pss.calls, pss.total_time, pss.mean_time
from pg_stat_statements as pss
order by pss.total_time desc;

-- SQL Server
with query_stats as (
    select
        qs.total_elapsed_time / qs.execution_count as avg_elapsed_time,
        qs.execution_count,
        qs.sql_handle,
        qs.statement_start_offset,
        qs.statement_end_offset,
    from sys.dm_exec_query_stats as qs
)
select
    qs.avg_elapsed_time,
    qs.execution_count,
    substring(
        qt.text,
        (qs.statement_start_offset / 2) + 1,
        (
            (case qs.statement_end_offset when -1 then datalength(qt.text) else qs.statement_end_offset end
                - qs.statement_start_offset) / 2
        ) + 1
    ) as query_text,
from query_stats as qs
cross apply sys.dm_exec_sql_text(qs.sql_handle) as qt
order by qs.avg_elapsed_time desc;

-- Databricks / Spark SQL
explain cost
select ord.customer_id, count(*) as order_count from orders as ord group by all;
```

## Full Review Checklists

### Query Structure
- [ ] No `select *` — explicit alias-prefixed columns (`ord.id`, `cust.name`)
- [ ] Meaningful table aliases (not `a`, `b`, `c`)
- [ ] CTEs instead of nested subqueries / derived tables
- [ ] `qualify` instead of `row_number()` wrapper CTEs (where supported)
- [ ] `group by all` for clean aggregations (where supported)
- [ ] Filters pushed as early as possible; no functions wrapping indexed columns in `where`
- [ ] `filter (where ...)` for conditional aggregation
- [ ] `not exists` / left-join anti-pattern instead of `not in` (NULL safety)
- [ ] Explicit `nulls last` / `nulls first` on nullable `order by` columns
- [ ] Half-open `>=` / `<` intervals instead of `between` for timestamp ranges
- [ ] Direct boolean predicates (no `= true` / `= false`, no boolean `case when`)
- [ ] `exists` instead of `count(*) > 0`

### Index Strategy
- [ ] Indexes on frequently filtered/joined columns
- [ ] Composite indexes ordered by selectivity (most selective first)
- [ ] No over-indexing (write amplification cost)
- [ ] Covering indexes for hot read paths
- [ ] Partial indexes for selective predicates

### Data Types & Schema
- [ ] Appropriate storage types; normalized OLTP / denormalized OLAP
- [ ] Constraints helping the optimizer; large tables partitioned appropriately
- [ ] (Databricks) Collations on case/accent-insensitive string columns

### Query Patterns & Performance Testing
- [ ] `limit`/`top` bounding results; cursor pagination instead of `offset`
- [ ] Batch inserts/updates; no N+1 queries; prepared/parameterized statements
- [ ] Tested at realistic data volumes with execution plans reviewed (`explain`, `explain analyze`, `explain cost`)
- [ ] Slow-query monitoring, alerts, and index usage tracked over time
