---
name: python-background
plugin: coding
description: >
  Background work in Python/FastAPI apps: when a BackgroundTask is enough and when to use a Postgres queue
  (pgqueuer). Use for "background job", "queue", "worker", "periodic/cron task", "retry", "pgqueuer".
---

# Python background work

## Which one?

Start with FastAPI's `BackgroundTasks` (or `asyncio.create_task`). Move to **pgqueuer** as soon as one pgqueuer row
applies.

| Need | BackgroundTask | pgqueuer |
| --- | --- | --- |
| Lost on restart / deploy is acceptable (notification, cache warm, audit log) | yes | |
| Must survive restarts and deploys | | yes |
| Retries, backoff | | yes |
| Dedupe / only one job per key | | yes |
| Scheduled or periodic (cron) jobs | | yes |
| Long-running or heavy (would block or starve the web workers) | | yes |
| Status, history, visibility (who started what, did it fail) | | yes |
| Runs in a separate worker process | | yes |
| User-triggered job with progress to show | | yes |

A BackgroundTask runs in the web process after the response, with no retry and no record. Never put work there that
someone would notice missing.

With pgqueuer, prefer a **separate web app for the worker** (same image, worker command): it deploys, restarts and fails independently of the web
app. On the same App Service plan it still shares CPU and memory, so give heavy workloads their own plan.

## pgqueuer

[pgqueuer](https://github.com/janbjorge/pgqueuer) stores jobs in Postgres and wakes workers with `LISTEN/NOTIFY`: no
broker. Enable it in the `python-webapp` template by uncommenting its line in `pyproject.toml`:

```toml
"pgqueuer>=2.3.1,<3",  # background jobs / queue on Postgres
```

Jobs are named **entrypoints** with a `bytes` payload (use JSON). The web app only enqueues; a worker process runs
the `PgQueuer`:

```python
import json
from contextlib import asynccontextmanager
import psycopg
from pgqueuer import PgQueuer, Queries
from pgqueuer.models import Job


@asynccontextmanager
async def factory():  # worker: `pgq run backend.queue:factory`
    async with await psycopg.AsyncConnection.connect(autocommit=True) as conn:  # direct port, see below
        pgq = PgQueuer.from_psycopg_connection(conn)

        @pgq.entrypoint("send_email", concurrency_limit=4)
        async def send_email(job: Job) -> None:
            args = json.loads(job.payload or b"{}")
            ...

        yield pgq


# web app: enqueue through any autocommit connection
await Queries.from_psycopg_connection(conn).enqueue("send_email", json.dumps({"to": to}).encode())
```

- `enqueue(..., dedupe_key=, execute_after=timedelta, priority=, on_conflict="raise"|"skip"|"update_priority")`.
- Retry: raise `pgqueuer.errors.RetryRequested(delay=timedelta(...))`. Any other exception ends the job
  (`on_failure="delete"`; `"hold"` keeps it as `failed` for `pgq failed` / `pgq requeue`).
- Cron: `@pgq.schedule("name", "*/5 * * * *")`; rows live in `pgqueuer_schedules`.
- Handlers must be idempotent: a job whose worker died is re-picked after `--heartbeat-timeout` (default 30 s).
- psycopg and asyncpg both work as driver (`from_psycopg_connection`, `from_asyncpg_pool`). Only the `pgq` CLI needs
  asyncpg; on Python 3.14 run it as `uvx --python 3.14 --from pgqueuer --with asyncpg pgq ...`.
- The worker needs a **session** connection (direct port, not PgBouncer transaction mode) or `LISTEN/NOTIFY` never
  wakes it and it only polls. Enqueueing through a pooler is fine.
- The library never creates its schema at runtime: ship it as a migration and grant the app/worker roles, see
  [`references/pgqueuer.md`](references/pgqueuer.md) (install, grants, upgrades, deployment, tests).
