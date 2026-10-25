from datetime import timedelta
import pytest
from app.core.exceptions import AppError
from tests.test_live_risk import NOW

pytestmark=pytest.mark.asyncio


async def test_shared_budget_blocks_until_next_window_or_provider_cooldown(db_session):
    from app.live.read_budget import spend,cooldown
    await spend(db_session,'fapi',5,limit=10,now=NOW)
    await spend(db_session,'fapi',5,limit=10,now=NOW)
    with pytest.raises(AppError): await spend(db_session,'fapi',1,limit=10,now=NOW)
    await db_session.rollback()
    await spend(db_session,'fapi',1,limit=10,now=NOW+timedelta(minutes=1))
    await cooldown(db_session,'fapi',60,now=NOW+timedelta(minutes=1))
    with pytest.raises(AppError): await spend(db_session,'fapi',1,limit=10,now=NOW+timedelta(seconds=90))
    await db_session.rollback()
    await spend(db_session,'fapi',1,limit=10,now=NOW+timedelta(minutes=2))
