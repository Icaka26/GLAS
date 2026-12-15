import os
import asyncpg

pool: asyncpg.Pool | None = None

async def connect() -> None:
    global pool
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is required")
    pool = await asyncpg.create_pool(url, min_size=1, max_size=10)

async def close() -> None:
    global pool
    if pool is not None:
        await pool.close()
        pool = None

def get_pool() -> asyncpg.Pool:
    if pool is None:
        raise RuntimeError("Database pool is not initialized")
    return pool
