"""Test configuration: a SQLite (aiosqlite) database and an in-memory fake
Redis are substituted for the real Postgres/Redis dependencies so the whole
suite (including the FastAPI-integration tests) runs without any external
service — `pytest` alone is enough, no Docker required.

Settings are environment-driven and read at import time by several app
modules, so the test env vars below must be set before *any* `app.*` module
is imported.
"""
import os

from cryptography.fernet import Fernet

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost:5432/test")
os.environ["JWT_SECRET"] = "test-only-signing-secret-with-at-least-32-bytes"
os.environ.setdefault("ENCRYPTION_KEY", Fernet.generate_key().decode())
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("DEBUG", "false")
# Keep unit tests offline even when Docker supplies a configured RSS/model stack.
os.environ["SENTIMENT_NEWS_PROVIDER"] = "newsapi"
os.environ["NEWSAPI_API_KEY"] = ""
os.environ["HF_TOKEN"] = ""
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")

from collections.abc import AsyncGenerator  # noqa: E402

import fakeredis.aioredis  # noqa: E402
import pytest_asyncio  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import event  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.api.dependencies import get_redis  # noqa: E402
from app.database.database import get_db  # noqa: E402
from app.database.models import Base  # noqa: E402
from app.main import app  # noqa: E402

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(
    TEST_DATABASE_URL, connect_args={"check_same_thread": False}, poolclass=StaticPool
)
TestSessionLocal = async_sessionmaker(bind=test_engine, expire_on_commit=False, autoflush=False)


@event.listens_for(test_engine.sync_engine, "connect")
def _enable_sqlite_foreign_keys(dbapi_connection, connection_record) -> None:
    # SQLite ignores FK constraints (and ondelete=CASCADE) unless this is set
    # per-connection — without it, cascade-delete tests would false-green.
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


_fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)


async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
    async with TestSessionLocal() as session:
        yield session


async def _override_get_redis() -> AsyncGenerator[fakeredis.aioredis.FakeRedis, None]:
    yield _fake_redis


app.dependency_overrides[get_db] = _override_get_db
app.dependency_overrides[get_redis] = _override_get_redis


@pytest_asyncio.fixture(autouse=True)
async def _reset_state() -> AsyncGenerator[None, None]:
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _fake_redis.flushall()

    yield

    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def auth_headers(client: AsyncClient) -> dict[str, str]:
    response = await client.post(
        "/api/auth/register", json={"email": "strategy-owner@example.com", "password": "password123"}
    )
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with TestSessionLocal() as session:
        yield session


@pytest_asyncio.fixture(autouse=True)
async def offline_market(monkeypatch):
    from app.market_data.historical import generate_synthetic_ohlcv
    from app.exchanges.base import Ticker
    from datetime import datetime, timezone
    async def latest(symbol, timeframe, limit=100):
        return generate_synthetic_ohlcv(timeframe=timeframe, limit=limit)
    async def history(symbol, timeframe, start, end):
        return generate_synthetic_ohlcv(start=start, end=end, timeframe=timeframe)
    async def ticker(self, symbol):
        return Ticker(symbol=symbol, last_price=100, bid=None, ask=None, high_24h=None, low_24h=None, volume_24h=None, timestamp=datetime.now(timezone.utc))
    async def publish(*args, **kwargs):
        pass
    for module in ('app.api.routes.market', 'app.paper_trading.engine', 'app.market_data.historical'):
        monkeypatch.setattr(f'{module}.fetch_latest_ohlcv', latest)
    for module in ('app.backtesting.vectorbt_engine', 'app.backtesting.backtrader_engine'):
        monkeypatch.setattr(f'{module}.fetch_historical_ohlcv', history)
    monkeypatch.setattr('app.exchanges.ccxt_service.CCXTExchange.fetch_ticker', ticker)
    monkeypatch.setattr('app.redis.pubsub.publish_user_event', publish)
