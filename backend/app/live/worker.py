"""Opt-in independent recovery observer. Never starts or writes on import."""
import argparse
import asyncio
from datetime import datetime,timezone,timedelta

import httpx
from sqlalchemy import select,or_

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import get_logger,configure_logging
from app.database.database import engine,AsyncSessionLocal
from app.database.models.live import LiveAccount,LiveRun,LiveOrder
from app.database.models.live_risk import LiveMonitor,LiveRunRisk
from app.database.models.exchange_connection import ExchangeConnection
from app.live.ledger import account_lock,UNSETTLED
from app.live.risk import RiskPolicy
from app.live.recovery import reconcile_account,record_failure
from app.live.binance_recovery import BinanceRecoveryReader
from app.live.read_budget import spend,cooldown

logger=get_logger(__name__)
ACCOUNT_TIMEOUT=45


class UnavailableReader:
    can_write=False
    async def query_order(self,row):
        raise AppError('LIVE_CONNECTION_UNAVAILABLE','Account credentials are unavailable.',503)
    async def snapshot(self,run):
        raise AppError('LIVE_CONNECTION_UNAVAILABLE','Account credentials are unavailable.',503)


async def due_accounts(db,now,limit=10):
    runs=select(LiveRun.account_id).where(LiveRun.status!='stopped')
    orders=select(LiveOrder.account_id).where(LiveOrder.state.in_(UNSETTLED))
    result=await db.execute(select(LiveAccount.id).outerjoin(LiveMonitor,LiveMonitor.account_id==LiveAccount.id)
        .where(or_(LiveAccount.id.in_(runs),LiveAccount.id.in_(orders)))
        .where(or_(LiveMonitor.next_poll_at.is_(None),LiveMonitor.next_poll_at<=now))
        .order_by(LiveMonitor.checked_at.asc().nulls_first(),LiveAccount.id).limit(limit))
    return list(result.scalars())


async def run_once(*,sessions=AsyncSessionLocal,db_engine=engine,reader_factory=BinanceRecoveryReader):
    settings=get_settings()
    caps=None
    if settings.live_operator_caps:
        try: caps=RiskPolicy.model_validate_json(settings.live_operator_caps).model_dump(mode='json')
        except ValueError:
            logger.error('Invalid operator risk caps; no entry permission can be issued.')
    now=datetime.now(timezone.utc)
    async with sessions() as db:
        ids=await due_accounts(db,now)
    for account_id in ids:
        try:
            async with asyncio.timeout(ACCOUNT_TIMEOUT):
                async with account_lock(account_id,db_engine,sessions) as guard:
                    async with sessions() as db:
                        claimed=datetime.now(timezone.utc)
                        monitor=await db.get(LiveMonitor,account_id)
                        if monitor is None:
                            monitor=LiveMonitor(account_id=account_id)
                            db.add(monitor)
                        monitor.checked_at=claimed
                        monitor.next_poll_at=claimed+timedelta(seconds=45)
                        monitor.entry_blocked=True
                        monitor.reasons=['RECOVERY_IN_PROGRESS']
                        await db.commit()
                        account=await db.get(LiveAccount,account_id)
                        connection=await db.get(ExchangeConnection,account.connection_id) if account.connection_id else None
                        run=await db.scalar(select(LiveRun).where(LiveRun.account_id==account_id,LiveRun.status!='stopped'))
                        baseline=await db.get(LiveRunRisk,run.id) if run else None
                        start=baseline.opened_at if baseline else (run.created_at if run else now)
                        from app.auth.sessions import utc
                        start=utc(start)
                        await db.commit()
                        async def budget(weight):
                            async with sessions() as counter:
                                await spend(counter,'fapi',weight,limit=settings.live_recovery_read_budget)
                        async def backoff(seconds):
                            async with sessions() as counter:
                                await cooldown(counter,'fapi',seconds)
                        async with httpx.AsyncClient(timeout=10,follow_redirects=False) as http:
                            try:
                                if connection is None or connection.user_id!=account.user_id:
                                    raise AppError('LIVE_CONNECTION_UNAVAILABLE','Account credentials unavailable.',503)
                                reader=reader_factory(connection,http=http,budget=budget,backoff=backoff,flows_start=start)
                            except (AppError,ValueError): reader=UnavailableReader()
                            await reconcile_account(db,guard,reader,caps)
        except Exception as exc:
            if isinstance(exc,TimeoutError):
                # Cancellation has closed the previous sessions/lock. A new
                # fence must be acquired before recording timeout evidence.
                try:
                    async with asyncio.timeout(5):
                        async with account_lock(account_id,db_engine,sessions) as guard:
                            async with sessions() as db:
                                await record_failure(db,guard)
                except Exception:
                    pass  # DB/lock failure leaves the committed claim blocked.
            # No URLs, raw provider errors, credentials or account balances.
            logger.warning('Recovery account %s deferred (%s)',account_id,type(exc).__name__)


async def main(once=False):
    configure_logging(debug=False)
    try:
        while True:
            await run_once()
            if once: break
            await asyncio.sleep(5)
    finally:
        await engine.dispose()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Independent Binance recovery observer; all exchange writes disabled.')
    parser.add_argument('--observe',action='store_true',help='Explicitly authorize signed read-only account polling.')
    parser.add_argument('--once',action='store_true')
    args=parser.parse_args()
    if not args.observe: parser.error('--observe is required; this command never enables exchange writes')
    asyncio.run(main(args.once))
