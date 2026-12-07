"""Postgres access via pgdevkit — no ORM, no hand-rolled pool."""

from pgdevkit.db import PgPool

pool = PgPool(env_prefix="APP_POSTGRES_")
