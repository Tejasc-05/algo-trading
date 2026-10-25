"""Database-backed recovery read budget shared across workers, independent of Redis."""
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.auth.sessions import utc
from app.core.exceptions import AppError
from app.database.models.live_risk import LiveReadBudget


async def locked_budget(db,name,now):
    row=await db.scalar(select(LiveReadBudget).where(LiveReadBudget.name==name).with_for_update().execution_options(populate_existing=True))
    if row is None:
        try:
            async with db.begin_nested():
                db.add(LiveReadBudget(name=name,window_at=now.replace(second=0,microsecond=0),used=0))
                await db.flush()
        except IntegrityError:
            pass  # Another worker inserted the singleton; lock its committed row.
        row=await db.scalar(select(LiveReadBudget).where(LiveReadBudget.name==name).with_for_update().execution_options(populate_existing=True))
    return row


async def spend(db,name,weight,*,limit,now=None):
    if name!='fapi' or type(weight) is not int or weight<1 or not 1<=limit<=1200:
        raise AppError('LIVE_READ_BUDGET_INVALID','Invalid recovery read budget.',503)
    now=utc(now or datetime.now(timezone.utc))
    row=await locked_budget(db,name,now)
    window=now.replace(second=0,microsecond=0)
    if row.blocked_until and utc(row.blocked_until)>now:
        raise AppError('LIVE_READ_BACKOFF','Exchange reads are in shared backoff.',503)
    if utc(row.window_at)<window:
        row.window_at=window
        row.used=0
    if row.used+weight>limit:
        raise AppError('LIVE_READ_BUDGET_EXHAUSTED','Recovery read budget exhausted; entries stay blocked.',503)
    row.used+=weight
    await db.commit()


async def cooldown(db,name,seconds,*,now=None):
    now=utc(now or datetime.now(timezone.utc))
    row=await locked_budget(db,name,now)
    until=now+timedelta(seconds=max(60,min(seconds,3600)))
    if row.blocked_until is None or utc(row.blocked_until)<until:
        row.blocked_until=until
    await db.commit()
