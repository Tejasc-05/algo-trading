import asyncio
from datetime import timedelta
import pytest
from sqlalchemy import select
from app.core.exceptions import AppError
from app.database.database import AsyncSessionLocal
from app.database.models.live_risk import LiveRiskDay,LiveMonitor,LiveReadBudget
from app.live.risk import reserve_entry,assess
from app.live.ledger import prepare_intent
from app.live.read_budget import spend
from tests.test_live_risk import initialized,observation,NOW,POLICY

pytestmark=pytest.mark.asyncio


async def test_postgres_concurrent_same_order_reserves_only_once(client):
    async with AsyncSessionLocal() as db:
        account,run,guard=await initialized(db,client)
        row=await prepare_intent(db,guard,run.id,'ENTRY','bar-1',
            {'symbol':'BTCUSDT','side':'BUY','type':'MARKET','quantity':'0.001','positionSide':'BOTH'})
        row_id=row.id
    async def reserve():
        async with AsyncSessionLocal() as db:
            await reserve_entry(db,guard,row_id,observation(),POLICY,mark_price='100',now=NOW+timedelta(seconds=5))
    await asyncio.gather(reserve(),reserve())
    async with AsyncSessionLocal() as db:
        day=await db.get(LiveRiskDay,(guard.account_id,NOW.date()))
        assert day.entries_reserved==1


async def test_postgres_loss_latch_survives_new_day_and_session_restart(client):
    async with AsyncSessionLocal() as db:
        account,run,guard=await initialized(db,client)
        run_id=run.id
        result=await assess(db,guard,run_id,observation(equity='80'),POLICY,now=NOW+timedelta(seconds=5))
        assert result.must_close
    tomorrow=NOW+timedelta(days=1)
    async with AsyncSessionLocal() as db:
        result=await assess(db,guard,run_id,observation(at=tomorrow,equity='100'),POLICY,now=tomorrow)
        assert result.must_close and not result.entries_allowed and 'RISK_LATCHED' in result.reasons
        assert (await db.get(LiveMonitor,guard.account_id)).breach_latched


async def test_postgres_global_budget_serializes_workers_without_redis():
    async def attempt():
        async with AsyncSessionLocal() as db:
            try:
                await spend(db,'fapi',5,limit=10,now=NOW)
                return True
            except AppError:
                await db.rollback()
                return False
    results=await asyncio.gather(*(attempt() for _ in range(4)))
    assert sum(results)==2
    async with AsyncSessionLocal() as db:
        assert (await db.get(LiveReadBudget,'fapi')).used==10
