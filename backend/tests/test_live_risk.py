from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from pydantic import ValidationError

from tests.test_live_ledger import ledger_fixture
from app.live.ledger import Guard

pytestmark = pytest.mark.asyncio
NOW = datetime(2026, 10, 22, 0, 0, 0, tzinfo=timezone.utc)
POLICY = {'max_order_notional':'100','max_exposure':'200','daily_loss_limit':'10',
    'session_loss_limit':'15','max_daily_entries':3}


def observation(at=NOW+timedelta(seconds=5),equity='100',flows=(),**changes):
    from app.live.risk import EquityObservation
    return EquityObservation(observed_at=at,equity=equity,flows_start=NOW,flows_end=at,
        flows=list(flows),total_exposure='0',flows_complete=True,**changes)


async def initialized(db,client):
    from app.live.risk import record_opening
    account,run=await ledger_fixture(db,client)
    run.policy=POLICY
    await db.commit()
    guard=Guard(account.id,'worker-a')
    await record_opening(db,guard,run.id,NOW,Decimal('100'),daily=True)
    await record_opening(db,guard,run.id,NOW,Decimal('100'),daily=False)
    return account,run,guard


async def test_risk_adjusts_transfers_and_latches_loss_across_restart(client,db_session):
    from app.live.risk import assess
    account,run,guard=await initialized(db_session,client)
    flow={'id':'deposit-1','at':NOW+timedelta(seconds=1),'amount':'50'}
    safe=await assess(db_session,guard,run.id,observation(equity='145',flows=[flow]),POLICY,now=NOW+timedelta(seconds=5))
    assert safe.daily_loss==Decimal('5') and safe.entries_allowed
    breached=await assess(db_session,guard,run.id,observation(equity='139',flows=[flow]),POLICY,now=NOW+timedelta(seconds=5))
    assert not breached.entries_allowed and breached.must_close and 'DAILY_LOSS_LIMIT' in breached.reasons
    run_id=run.id
    db_session.expire_all()
    recovered=await assess(db_session,guard,run_id,observation(equity='200',flows=[flow]),POLICY,now=NOW+timedelta(seconds=5))
    assert not recovered.entries_allowed and recovered.must_close and 'RISK_LATCHED' in recovered.reasons


async def test_withdrawals_are_not_losses_but_equity_includes_fees_and_funding(client,db_session):
    from app.live.risk import assess
    _,run,guard=await initialized(db_session,client)
    flow={'id':'withdrawal-1','at':NOW+timedelta(seconds=1),'amount':'-40'}
    result=await assess(db_session,guard,run.id,observation(equity='58',flows=[flow]),POLICY,now=NOW+timedelta(seconds=5))
    assert result.daily_loss==Decimal('2') and result.session_loss==Decimal('2') and result.entries_allowed


async def test_stale_incomplete_and_midday_missing_baselines_block_entries(client,db_session):
    from app.live.risk import assess
    _,run,guard=await initialized(db_session,client)
    stale=await assess(db_session,guard,run.id,observation(),POLICY,now=NOW+timedelta(minutes=2))
    assert not stale.entries_allowed and not stale.must_close and 'STALE_EQUITY' in stale.reasons
    missing=observation().model_copy(update={'flows_start':NOW+timedelta(seconds=1)})
    result=await assess(db_session,guard,run.id,missing,POLICY,now=NOW+timedelta(seconds=5))
    assert not result.entries_allowed and 'INCOMPLETE_TRANSFERS' in result.reasons
    tomorrow=NOW+timedelta(days=1)
    result=await assess(db_session,guard,run.id,observation(at=tomorrow,equity='100'),POLICY,now=tomorrow)
    assert not result.entries_allowed and 'DAILY_BASELINE_MISSING' in result.reasons


async def test_missing_caps_and_invalid_policy_never_enable_entries(client,db_session):
    from app.live.risk import assess,RiskPolicy
    _,run,guard=await initialized(db_session,client)
    result=await assess(db_session,guard,run.id,observation(),None,now=NOW+timedelta(seconds=5))
    assert not result.entries_allowed and 'OPERATOR_CAPS_MISSING' in result.reasons
    for update in ({'daily_loss_limit':'NaN'},{'max_daily_entries':True},{'session_loss_limit':'0'},{'unexpected':'1'}):
        with pytest.raises(ValidationError): RiskPolicy.model_validate({**POLICY,**update})


async def test_baselines_are_immutable_and_not_invented_midday(client,db_session):
    from app.live.risk import record_opening
    from app.core.exceptions import AppError
    _,run,guard=await initialized(db_session,client)
    run_id=run.id
    with pytest.raises(AppError): await record_opening(db_session,guard,run_id,NOW,Decimal('200'),daily=True)
    await db_session.rollback()
    with pytest.raises(AppError): await record_opening(db_session,guard,run_id,NOW+timedelta(hours=12),Decimal('100'),daily=True)


async def test_entry_reservations_are_durable_idempotent_and_capped(client,db_session):
    from app.live.risk import reserve_entry
    from app.live.ledger import prepare_intent
    from app.database.models.live_risk import LiveRiskDay
    from app.core.exceptions import AppError
    _,run,guard=await initialized(db_session,client)
    run.policy={**POLICY,'max_daily_entries':1}
    await db_session.commit()
    params={'symbol':'BTCUSDT','side':'BUY','type':'MARKET','quantity':'0.001','positionSide':'BOTH'}
    entry=await prepare_intent(db_session,guard,run.id,'ENTRY','bar-1',params)
    for _ in range(2):
        await reserve_entry(db_session,guard,entry.id,observation(),POLICY,mark_price='100',now=NOW+timedelta(seconds=5))
    day=await db_session.get(LiveRiskDay,(guard.account_id,NOW.date()))
    assert day.entries_reserved==1
    entry.state='REJECTED';run.active_entry_id=None
    await db_session.commit()
    second=await prepare_intent(db_session,guard,run.id,'ENTRY','bar-2',params)
    with pytest.raises(AppError) as exc:
        await reserve_entry(db_session,guard,second.id,observation(),POLICY,mark_price='100',now=NOW+timedelta(seconds=5))
    assert exc.value.code=='LIVE_RISK_BLOCKED'
    await db_session.refresh(day)
    assert day.entries_reserved==1


async def test_notional_rounding_is_conservative_and_exact():
    from app.live.risk import notional_value
    assert notional_value(Decimal('0.00000001'),Decimal('0.12345678'))==Decimal('0.000000001235')


async def test_exposure_breach_is_independent_of_cashflow_completeness(client,db_session):
    from app.live.risk import assess
    _,run,guard=await initialized(db_session,client)
    snapshot=observation().model_copy(update={'flows_complete':False,'total_exposure':Decimal('201')})
    result=await assess(db_session,guard,run.id,snapshot,POLICY,now=NOW+timedelta(seconds=5))
    assert result.must_close and 'EXPOSURE_LIMIT' in result.reasons


async def test_session_opening_after_snapshot_cannot_establish_loss_evidence(client,db_session):
    from app.live.risk import assess
    from app.database.models.live_risk import LiveRunRisk
    _,run,guard=await initialized(db_session,client)
    row=await db_session.get(LiveRunRisk,run.id)
    row.opened_at=NOW+timedelta(hours=1)
    await db_session.commit()
    result=await assess(db_session,guard,run.id,observation(),POLICY,now=NOW+timedelta(seconds=5))
    assert not result.entries_allowed and 'INCOMPLETE_TRANSFERS' in result.reasons


async def test_transfer_completeness_must_be_explicit():
    from app.live.risk import EquityObservation
    data=observation().model_dump()
    data.pop('flows_complete')
    with pytest.raises(ValidationError): EquityObservation.model_validate(data)
