"""Isolated real-API server for browser integration checks; no external services.
Run from backend: .venv/bin/python ../tests/ui/backend_server.py
Uses disposable SQLite, fake Redis, injected candles and no email/news credentials.
"""
import os
import sys
import tempfile
from pathlib import Path
from contextlib import asynccontextmanager

import uvicorn
import pytest
from cryptography.fernet import Fernet

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
os.environ.update(ENVIRONMENT='test', DEBUG='false',
    DATABASE_URL='postgresql+asyncpg://test:test@localhost:5432/test',
    JWT_SECRET='browser-integration-only-secret-with-at-least-32-bytes',
    ENCRYPTION_KEY=Fernet.generate_key().decode(), CORS_ORIGINS='http://127.0.0.1:5173,http://localhost:5173',
    ENABLE_LIVE_TRADING='false', SENTIMENT_NEWS_PROVIDER='newsapi',
    SENTIMENT_INFERENCE_MODE='hosted', NEWSAPI_API_KEY='', HF_TOKEN='', SMTP_HOST='')

from tests import conftest as fixtures
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from sqlalchemy import event
from app.database.models import Base
from app.database import database
from app.redis import pubsub

scratch = tempfile.TemporaryDirectory(prefix='algoflow-browser-')
engine = create_async_engine(f'sqlite+aiosqlite:///{scratch.name}/browser.db')
sessions = async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
fixtures.TestSessionLocal = sessions
database.AsyncSessionLocal = sessions

@event.listens_for(engine.sync_engine, 'connect')
def foreign_keys(connection, _):
    connection.execute('PRAGMA foreign_keys=ON')

async def subscribe(channel):
    async with fixtures._fake_redis.pubsub() as subscription:
        await subscription.subscribe(channel)
        async for message in subscription.listen():
            if message['type'] == 'message':
                yield message['data']

async def publish(user_id, event_name, data):
    import json
    from fastapi.encoders import jsonable_encoder
    await fixtures._fake_redis.publish(f'user:{user_id}', json.dumps(jsonable_encoder({'event': event_name, 'data': data})))

@asynccontextmanager
async def lifespan(_):
    patch = pytest.MonkeyPatch()
    await fixtures.offline_market.__wrapped__(patch)
    patch.setattr(pubsub, 'subscribe', subscribe)
    patch.setattr(pubsub, 'publish_user_event', publish)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    yield
    patch.undo()
    await engine.dispose()
    scratch.cleanup()

fixtures.app.router.lifespan_context = lifespan
if __name__ == '__main__':
    uvicorn.run(fixtures.app, host='127.0.0.1', port=8000, log_level='warning', access_log=False)
