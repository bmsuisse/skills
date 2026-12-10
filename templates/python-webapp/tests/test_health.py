from backend.db import pool


async def test_db_connection() -> None:
    await pool.open()
    try:
        async with pool.connection() as conn:
            cur = await conn.execute("SELECT 1 AS ok")
            row = await cur.fetchone()
        assert row is not None
        assert row[0] == 1
    finally:
        await pool.close()
