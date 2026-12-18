import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.config import settings
from backend.db import pool


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
    await pool.open()
    yield
    await pool.close()


# Behind a reverse proxy, preserve the request prefix and set GRANIAN_URL_PATH_PREFIX
# to match VITE_BASE_PATH without its trailing slash. FastAPI uses it for routing and docs.
# Redirect the bare prefix to its trailing-slash URL at the proxy.
app = FastAPI(title="Backend API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HealthResponse(BaseModel):
    status: str
    db: bool


@app.get("/health", operation_id="health")
async def health() -> HealthResponse:
    async with pool.connection() as conn:
        cur = await conn.execute("SELECT 1 AS ok")
        row = await cur.fetchone()
    return HealthResponse(status="ok", db=row is not None and row[0] == 1)


# Mounted last so the API routes always match first.
_frontend_dist = Path(__file__).resolve().parents[1] / "frontend" / os.environ.get("FRONTEND_DIST", "dist")
if _frontend_dist.exists():
    app.mount("/", StaticFiles(directory=_frontend_dist, html=True), name="frontend")
