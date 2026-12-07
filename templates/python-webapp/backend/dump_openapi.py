"""Dump the FastAPI OpenAPI schema to frontend/openapi.json."""

import json
from pathlib import Path

from backend.main import app

out = Path(__file__).resolve().parents[1] / "frontend" / "openapi.json"
out.write_text(json.dumps(app.openapi(), indent=2), encoding="utf-8")
print(f"OpenAPI schema written to {out}")
