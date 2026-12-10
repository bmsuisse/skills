# pgqueuer: schema, grants, upgrades, deployment, tests

Verified with pgqueuer 2.3.1 and OneSales (OneSales PR 41401, Database PR 41402).

## Install migration

```bash
uvx --python 3.14 --from pgqueuer==<locked version> --with asyncpg pgq sql install > database/NNNN_pgqueuer.sql
```

Prints plain DDL, no DB connection. Pin the CLI to the version in `uv.lock`, so the schema matches the library. It is **not idempotent** (`CREATE TYPE/TABLE/INDEX`): if the migration runner can
replay files, wrap it in `do $$ begin if to_regclass('public.pgqueuer') is null then ... end if; end $$;`. Also commit
`pgq sql autovac` (idempotent `ALTER TABLE ... SET (autovacuum_...)`, the queue table is high-churn) and note the
pgqueuer version in a comment.

## Grants

The migration runs as an admin, so give the app and worker roles explicit grants. A missing grant shows up in
production as a 500 or a dead worker, not in tests as the owner:

```sql
grant select, insert, update, delete on
    public.pgqueuer, public.pgqueuer_log, public.pgqueuer_schedules, public.pgqueuer_statistics
to app_role;
grant usage, select on sequence
    public.pgqueuer_id_seq, public.pgqueuer_log_id_seq, public.pgqueuer_schedules_id_seq,
    public.pgqueuer_statistics_id_seq
to app_role;
grant execute on function public.fn_pgqueuer_changed() to app_role;
```

## Upgrading

1. Commit `pgq sql upgrade` (pinned CLI, new version) as a migration: it re-states everything behind `IF NOT EXISTS`,
   so it is safe to replay and fits every environment. Add grants if a new table or sequence appears.
2. To see what a given database actually needs, run `pgq upgrade --plan` against it (prints the DDL, applies
   nothing). It is computed from that catalog only: use it to review the migration, not as the migration.
3. Apply the migration **before** deploying the new version, then restart workers.

2.3 delta: column `pgqueuer.cancel_requested`; index `pgqueuer_ep_prio_id_idx` is now
`(entrypoint, priority desc, execute_after, id)`; new indexes `pgqueuer_picked_heartbeat_idx` and
`pgqueuer_statistics_created`. Rebuilding the `ep_prio_id` index holds a SHARE lock (blocks writes to `pgqueuer`)
for the build: pick a quiet window on a big queue.

## Worker deployment (Azure)

- Own process: a second App Service slot/app or Container App from the same image with the worker command
  (`pgq run backend.queue:factory`, an `@asynccontextmanager` yielding the `PgQueuer`, or your own `asyncio.run`), not a background process inside the web server.
- Connect to Postgres directly (port 5432), not through PgBouncer, and use TLS (`PGSSLMODE=require`).
- Several worker processes are fine (`FOR UPDATE SKIP LOCKED`). `concurrency_limit` on an entrypoint is per process.
- On SIGTERM set `pgq.shutdown` and let running jobs finish within the platform's grace period.
- Run the schema migration once per deployment (pipeline step), not on every replica.
- Inspect with `pgq backlog | stale | failed | workers | dashboard`.

## Testing against a scratch DB

Use the pgdevkit test database (`pgdb testdb`, see the `pgdevkit` skill), apply the same migration files the
deployment uses, then run a real worker briefly:

```python
async def test_job_runs(conn: psycopg.AsyncConnection) -> None:  # autocommit connection, scratch DB
    done = asyncio.Event()
    pgq = PgQueuer.from_psycopg_connection(conn)

    @pgq.entrypoint("ping")
    async def ping(job: Job) -> None:
        done.set()

    await Queries.from_psycopg_connection(conn).enqueue("ping", b"{}")
    runner = asyncio.create_task(pgq.run())
    try:
        await asyncio.wait_for(done.wait(), 15)
    finally:
        pgq.shutdown.set()
        await runner
```

Also connect as the app role and run `select 1 from pgqueuer` plus one `enqueue` to prove the grants.
Quick check of a fresh install: `createdb scratch && pgq install && pgq upgrade --plan` says "already up to date".
