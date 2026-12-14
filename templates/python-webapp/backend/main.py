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


# Mounted last so the routes above always match first -- serves `bun run
# build`'s output for `just agent-preview` (single process, one port). Not
# present during normal `just dev`, since Vite serves the frontend then and
# frontend/dist won't exist yet.
_frontend_dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if _frontend_dist.exists():
    app.mount("/", StaticFiles(directory=_frontend_dist, html=True), name="frontend")
