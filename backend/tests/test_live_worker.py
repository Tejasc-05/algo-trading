from datetime import datetime,timezone,timedelta
import pytest
from app.database.models.live_risk import LiveMonitor
from tests.test_live_ledger import ledger_fixture

pytestmark=pytest.mark.asyncio


async def test_paused_and_needs_attention_accounts_remain_due_but_backoff_is_respected(client,db_session):
    from app.live.worker import due_accounts
    account,run=await ledger_fixture(db_session,client)
    now=datetime.now(timezone.utc)
    for status in ('running','paused','needs_attention','closing','stopping'):
        run.status=status;await db_session.commit()
        assert await due_accounts(db_session,now)==[account.id]
    db_session.add(LiveMonitor(account_id=account.id,checked_at=now,next_poll_at=now+timedelta(minutes=1)))
    await db_session.commit()
    assert await due_accounts(db_session,now)==[]
    assert await due_accounts(db_session,now+timedelta(minutes=2))==[account.id]


async def test_timeout_is_persisted_and_account_moves_behind_other_due_work(client,db_session,monkeypatch):
    import asyncio
    from contextlib import asynccontextmanager
    from app.live import worker
    from app.live.ledger import Guard
    from tests.conftest import TestSessionLocal
    account,_=await ledger_fixture(db_session,client)
    @asynccontextmanager
    async def lock(account_id,*args): yield Guard(account_id,'worker-a')
    async def slow(*args,**kwargs): await asyncio.Event().wait()
    monkeypatch.setattr(worker,'account_lock',lock)
    monkeypatch.setattr(worker,'reconcile_account',slow)
    monkeypatch.setattr(worker,'ACCOUNT_TIMEOUT',0.03,raising=False)
    await asyncio.wait_for(worker.run_once(sessions=TestSessionLocal),timeout=1)
    monitor=await db_session.get(LiveMonitor,account.id,populate_existing=True)
    assert monitor.failures==1 and monitor.entry_blocked and monitor.checked_at
    assert monitor.next_poll_at>monitor.checked_at and monitor.reasons==['RECONCILIATION_FAILED']
    assert await worker.due_accounts(db_session,datetime.now(timezone.utc))==[]


async def test_worker_cli_requires_explicit_observation_even_with_live_flag():
    import os,subprocess,sys
    from pathlib import Path
    env={**os.environ,'ENABLE_LIVE_TRADING':'true'}
    result=subprocess.run([sys.executable,'-m','app.live.worker','--once'],
        cwd=Path(__file__).resolve().parents[1],env=env,capture_output=True,text=True,timeout=10)
    assert result.returncode==2 and '--observe is required' in result.stderr
