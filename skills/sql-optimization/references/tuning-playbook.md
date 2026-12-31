# SQL Optimization — Tuning Playbook & Examples

## Query Performance Analysis

```sql
-- bad: select *, function on column breaks index, IN subquery
select *
from orders
where year(created_at) = 2024
    and customer_id in (select id from customers where status = 'active');

-- good: explicit columns, meaningful aliases, CTE, range predicate
with active_customers as (
    select cust.id
    from customers as cust
    where cust.status = 'active'
),
orders_2024 as (
    select
        ord.id,
        ord.customer_id,
        ord.total_amount,
        ord.created_at,
    from orders as ord
    inner join active_customers as cust on ord.customer_id = cust.id
    where ord.created_at >= '2024-01-01'
        and ord.created_at < '2025-01-01'
)
select
    ord.id,
    ord.customer_id,
    ord.total_amount,
    ord.created_at,
from orders_2024 as ord;
-- indexes: orders(created_at), customers(status), orders(customer_id)
```

## CTE over Correlated Subquery

```sql
-- bad: correlated subquery re-executes per row
select prod.product_name, prod.price
from products as prod
where prod.price > (
    select avg(p2.price) from products as p2 where p2.category_id = prod.category_id
);

-- good: CTE + window function (single pass)
with products_with_avg as (
    select
        prod.product_name,
        prod.price,
        avg(prod.price) over (partition by prod.category_id) as avg_category_price,
    from products as prod
)
select pwa.product_name, pwa.price
from products_with_avg as pwa
where pwa.price > pwa.avg_category_price;
```

## JOIN Optimization

```sql
-- bad: select *, left joins where inner suffices, late filter
select o.*, c.name, p.product_name
from orders o
left join customers c on o.customer_id = c.id
left join order_items oi on o.id = oi.order_id
left join products p on oi.product_id = p.id
where o.created_at > '2024-01-01' and c.status = 'active';

-- good: explicit columns, meaningful aliases, filter pushed into CTE
with recent_orders as (
    select ord.id, ord.total_amount, ord.customer_id
    from orders as ord
    where ord.created_at > '2024-01-01'
)
select ord.id, ord.total_amount, cust.name, prod.product_name
from recent_orders as ord
inner join customers as cust on ord.customer_id = cust.id and cust.status = 'active'
inner join order_items as items on ord.id = items.order_id
inner join products as prod on items.product_id = prod.id;
```

## Pagination Optimization

```sql
-- bad: offset scans and discards rows
select prod.id, prod.name, prod.created_at
from products as prod
order by prod.created_at desc
limit 20 offset 10000;

-- good: cursor-based seek
select prod.id, prod.name, prod.created_at
from products as prod
where prod.created_at < '2024-06-15 10:30:00'
order by prod.created_at desc
limit 20;
```

## Aggregation — GROUP BY ALL

```sql
-- Databricks SQL, DuckDB, Spark SQL 3.4+
select
    ord.status,
    cust.region,
    cust.segment,
    count(*) as order_count,
    sum(ord.total_amount) as revenue,
    avg(ord.total_amount) as avg_order_value,
from orders as ord
inner join customers as cust on ord.customer_id = cust.id
group by all;
```

## QUALIFY over ROW_NUMBER Wrapper CTE

```sql
-- Databricks SQL, DuckDB, BigQuery, Snowflake, Spark SQL 3.4+
select ord.id, ord.customer_id, ord.created_at, ord.total_amount
from orders as ord
qualify row_number() over (partition by ord.customer_id order by ord.created_at desc) = 1;

select prod.id, prod.category_id, prod.name, prod.price
from products as prod
qualify rank() over (partition by prod.category_id order by prod.price asc) <= 3;
```

## Collations (Databricks / Spark SQL)

**Up to 22× faster** than `lower()` wrappers — enables Delta file-skipping and Photon optimization (GA since DBR 17.3; preview from DBR 13.3+).

```sql
alter table customers alter column name type string collate utf8_lcase;
analyze table customers compute statistics for columns name;

select cust.id, cust.name, cust.email
from customers as cust
where cust.name = 'john smith';
```

Codes: `utf8_lcase` (English CI), `unicode` (CS), `de`/`fr`/`el`/`ru`/`zh`, `<lang>_ai` (accent-insensitive). Run `select * from collations();` to list all.

Generic DB alternative: `create index idx_orders_email on orders(lower(customer_email));`.

## OR vs UNION ALL

```sql
with electronics as (
    select prod.id, prod.name, prod.category, prod.price
    from products as prod
    where prod.category = 'electronics' and prod.price < 1000
),
books as (
    select prod.id, prod.name, prod.category, prod.price
    from products as prod
    where prod.category = 'books' and prod.price < 50
)
select electronics.id, electronics.name, electronics.category, electronics.price from electronics
union all
select books.id, books.name, books.category, books.price from books;
```

## Batch Operations & CTEs over Temp Tables

```sql
-- single batch insert instead of N round-trips
insert into products (name, price)
values ('Product 1', 10.00), ('Product 2', 15.00), ('Product 3', 20.00);
```

Prefer inline CTEs (`with ... as (...)`) over `create temporary table` to avoid DDL side-effects and let the optimizer push predicates through.

## Z-ORDER, Liquid Clustering & Index Design

```sql
-- Databricks Delta
optimize my_table zorder by (customer_id, event_date);
alter table my_table cluster by (customer_id, event_date);  -- DBR 13.3+

-- Composite, covering & partial indexes (OLTP)
create index idx_users_email_created on users(email, created_at);
create index idx_orders_covering on orders(customer_id, created_at) include (total_amount, status); -- SQL Server
create index idx_orders_active on orders(created_at) where status in ('pending', 'processing');
```

## Correctness & Clarity Patterns

- **`filter (where ...)` over `count(case when ... end)`:** ANSI SQL:2003, concise conditional aggregation.
  ```sql
  select
      count(*) filter (where ord.status = 'pending') as pending_count,
      sum(ord.total_amount) filter (where ord.priority = 'high') as high_priority_revenue,
  from orders as ord;
  ```
- **`not exists` / left-join anti-pattern over `not in`:** `not in` returns 0 rows if the subquery contains any `NULL`.
- **Explicit `nulls last` / `nulls first`** in `order by` (null ordering differs across Postgres, SQL Server, etc.).
- **Half-open intervals (`>=` / `<`) over `between`** for timestamps (avoids dropping fractional-second end-of-day rows).
- **Direct boolean predicates:** `where ord.is_paid and not ord.is_cancelled` (no `= true` / `= false`), and `(ord.total_amount > 1000) as is_high_value` (no redundant `case when`).
- **`exists` over `count(*) > 0`:** stops at the first matching row.
- **Identifier quoting:** backticks (`` evt.`order` ``) in Databricks/Spark SQL/MySQL; double quotes (`evt."order"`) in ANSI SQL/Postgres/SQL Server/DuckDB; single quotes for string literals only.
