"""Print the DATABASE_URL of this worktree's own Postgres database.

pgdevkit starts the shared test container if needed, creates a database for this project + git branch and applies the
`database/` folder to it. Run via `just test-db-url` (needs uv; pgdevkit is only a dev tool here, not a dependency).
"""

from pgdevkit.testdb import ensure_testdb

env = ensure_testdb()
print(
    f"postgres://{env['APP_POSTGRES_USER']}:{env['APP_POSTGRES_PASSWORD']}"
    f"@{env['APP_POSTGRES_HOST']}:{env['APP_POSTGRES_PORT']}/{env['APP_POSTGRES_DB']}"
)
