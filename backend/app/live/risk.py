"""Account-serialized Decimal risk accounting. No exchange writes or defaults."""
from datetime import datetime, timezone
from decimal import Decimal, ROUND_CEILING
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, AwareDatetime, BeforeValidator, model_validator
from sqlalchemy import select

from app.auth.sessions import utc
from app.core.exceptions import AppError
from app.database.models.live import LiveRun, LiveOrder
from app.database.models.live_risk import LiveRiskDay, LiveRunRisk, LiveMonitor, LiveRiskReservation
from app.live.ledger import assert_guard


def financial(value):
    if isinstance(value, (bool, float)):
        raise ValueError('Use an exact decimal string for financial values.')
    return value


Money = Annotated[Decimal, BeforeValidator(financial), Field(allow_inf_nan=False, ge=Decimal('-1000000000000000'), le=Decimal('1000000000000000'), decimal_places=12)]
Positive = Annotated[Money, Field(gt=0)]
Nonnegative = Annotated[Money, Field(ge=0)]


class Contract(BaseModel):
    model_config = ConfigDict(extra='forbid', frozen=True)


class RiskPolicy(Contract):
    max_order_notional: Positive
    max_exposure: Positive
    daily_loss_limit: Positive
    session_loss_limit: Positive
    max_daily_entries: Annotated[int, Field(strict=True, ge=1, le=10000)]


class CashFlow(Contract):
    id: Annotated[str, Field(min_length=1, max_length=128)]
    at: AwareDatetime
    amount: Money


class EquityObservation(Contract):
    observed_at: AwareDatetime
    equity: Money  # Margin equity includes unrealized P&L, commissions and funding.
    flows_start: AwareDatetime
    flows_end: AwareDatetime
    flows: Annotated[list[CashFlow], Field(max_length=10000)]
    total_exposure: Nonnegative
    flows_complete: StrictBool

    @model_validator(mode='after')
    def complete_interval(self):
        if self.flows_end < self.flows_start or len({item.id for item in self.flows}) != len(self.flows):
            raise ValueError('Invalid or duplicate transfer evidence.')
        if any(not self.flows_start <= item.at <= self.flows_end for item in self.flows):
            raise ValueError('Transfer outside the reconciled interval.')
        return self


class RiskDecision(Contract):
    entries_allowed: bool
    must_close: bool
    reasons: list[str]
    daily_loss: Decimal | None = None
    session_loss: Decimal | None = None


def notional_value(quantity,price):
    return (abs(quantity)*price).quantize(Decimal('0.000000000001'),rounding=ROUND_CEILING)


async def owned_run(db, guard, run_id):
    account = await assert_guard(db, guard)
    run = await db.get(LiveRun, run_id, populate_existing=True)
    if run is None or run.account_id != account.id or run.user_id != account.user_id:
        raise AppError('LIVE_RUN_NOT_FOUND', 'Live run not found for this account.', 404)
    return run


async def record_opening(db, guard, run_id, at, equity, *, daily):
    """Trusted reconciler input, never public: daily evidence must be UTC midnight.

    Historical opening equity cannot be inferred from current balance. Caller
    must possess independently evidenced equity for the exact opening instant.
    """
    run = await owned_run(db, guard, run_id)
    at = utc(AwareDatetimeAdapter(at))
    value = EquityValue(equity)
    if daily:
        if at.hour or at.minute or at.second or at.microsecond:
            raise AppError('LIVE_INVALID_BASELINE', 'Daily opening equity requires UTC midnight evidence.', 422)
        row = await db.get(LiveRiskDay, (guard.account_id, at.date()))
    else:
        row = await db.get(LiveRunRisk, run.id)
        if row is None and await db.scalar(select(LiveOrder.id).where(LiveOrder.run_id == run.id).limit(1)):
            raise AppError('LIVE_BASELINE_TOO_LATE', 'Run baseline must precede its first intent.', 409)
    if row:
        if utc(row.opened_at) != at or row.opening_equity != value:
            raise AppError('LIVE_BASELINE_IMMUTABLE', 'Opening equity cannot be replaced.', 409)
    elif daily:
        db.add(LiveRiskDay(account_id=guard.account_id, day=at.date(), opened_at=at, opening_equity=value))
    else:
        db.add(LiveRunRisk(run_id=run.id, opened_at=at, opening_equity=value))
    await db.commit()


# Small typed adapters keep the same contract for database service arguments.
from pydantic import TypeAdapter
AwareDatetimeAdapter = TypeAdapter(AwareDatetime).validate_python
EquityValue = TypeAdapter(Money).validate_python


async def assess(db, guard, run_id, observation, operator_caps, *, now=None, proposed_notional=None, reserved_order_id=None, commit=True):
    run = await owned_run(db, guard, run_id)
    observation = EquityObservation.model_validate(observation)
    now = utc(now or datetime.now(timezone.utc))
    reasons = []
    policy = None
    try:
        policy = RiskPolicy.model_validate(run.policy)
        caps = RiskPolicy.model_validate(operator_caps) if operator_caps is not None else None
        if caps is None:
            reasons.append('OPERATOR_CAPS_MISSING')
        else:
            policy = RiskPolicy.model_validate({key:min(getattr(policy,key),getattr(caps,key)) for key in RiskPolicy.model_fields})
    except ValueError:
        reasons.append('RISK_POLICY_INVALID')
    age = (now - utc(observation.observed_at)).total_seconds()
    fresh = 0 <= age <= 30
    if not fresh:
        reasons.append('STALE_EQUITY')
    day = await db.get(LiveRiskDay, (guard.account_id, now.date()), populate_existing=True)
    session = await db.get(LiveRunRisk, run.id, populate_existing=True)
    monitor = await db.get(LiveMonitor, guard.account_id, populate_existing=True)
    if monitor is None:
        monitor = LiveMonitor(account_id=guard.account_id, breach_latched=False)
        db.add(monitor)
    if day is None: reasons.append('DAILY_BASELINE_MISSING')
    if session is None: reasons.append('SESSION_BASELINE_MISSING')
    required = min((utc(row.opened_at) for row in (day,session) if row), default=now)
    complete = (observation.flows_complete and observation.flows_start <= required
        and observation.flows_end >= observation.observed_at
        and all(utc(row.opened_at)<=observation.observed_at for row in (day,session) if row))
    if not complete: reasons.append('INCOMPLETE_TRANSFERS')
    daily_loss = session_loss = None
    if fresh and complete and policy:
        for row, name in ((day,'DAILY'),(session,'SESSION')):
            if row is None: continue
            transfers = sum((flow.amount for flow in observation.flows if utc(row.opened_at) < flow.at <= observation.observed_at), Decimal(0))
            loss = max(Decimal(0), row.opening_equity + transfers - observation.equity)
            if name == 'DAILY': daily_loss = loss
            else: session_loss = loss
            limit = policy.daily_loss_limit if name == 'DAILY' else policy.session_loss_limit
            if loss >= limit:
                row.breached = True
                monitor.breach_latched = True
                reasons.append(name+'_LOSS_LIMIT')
        reservation = await db.get(LiveRiskReservation, reserved_order_id) if reserved_order_id else None
        own_reservation = bool(reservation and reservation.account_id == guard.account_id and reservation.day == now.date())
        if day and day.entries_reserved - int(own_reservation) >= policy.max_daily_entries:
            reasons.append('DAILY_ENTRY_LIMIT')
        if proposed_notional is not None:
            notional = TypeAdapter(Positive).validate_python(proposed_notional)
            if notional > policy.max_order_notional: reasons.append('ORDER_NOTIONAL_LIMIT')
            if observation.total_exposure + notional > policy.max_exposure: reasons.append('PROJECTED_EXPOSURE_LIMIT')
    if fresh and policy and observation.total_exposure > policy.max_exposure:
        monitor.breach_latched = True
        reasons.append('EXPOSURE_LIMIT')
    if monitor.breach_latched or any(row and row.breached for row in (day,session)):
        monitor.breach_latched = True
        reasons.append('RISK_LATCHED')
    if run.status != 'running': reasons.append('ENTRIES_PAUSED')
    monitor.entry_blocked = bool(reasons)
    monitor.reasons = sorted(set(reasons))
    if commit:
        await db.commit()
    return RiskDecision(entries_allowed=not reasons, must_close=bool(monitor.breach_latched),
        reasons=monitor.reasons, daily_loss=daily_loss, session_loss=session_loss)


async def reserve_entry(db, guard, order_id, observation, operator_caps, *, mark_price, now=None):
    """Count a risk-approved attempt before sending; ambiguity never refunds it.

    This books risk capacity, not authority to send. The future orchestrator
    must revalidate fresh account/market state immediately before a write.
    """
    await assert_guard(db, guard)
    row = await db.get(LiveOrder, order_id, populate_existing=True)
    if row is None or row.account_id != guard.account_id or row.role != 'ENTRY' or row.state != 'READY':
        raise AppError('LIVE_RISK_ORDER_INVALID', 'Only a pending entry can reserve risk capacity.', 409)
    run = await owned_run(db, guard, row.run_id)
    if run.active_entry_id != row.id:
        raise AppError('LIVE_CYCLE_CHANGED', 'The entry cycle changed.', 409)
    now = utc(now or datetime.now(timezone.utc))
    price = TypeAdapter(Positive).validate_python(mark_price)
    quantity = TypeAdapter(Positive).validate_python(row.params['quantity'])
    notional = notional_value(quantity,price)
    prior = await db.get(LiveRiskReservation, row.id)
    if prior and (prior.day != now.date() or prior.notional != notional):
        raise AppError('LIVE_RISK_RESERVATION_CONFLICT', 'A risk reservation cannot change its day or notional.', 409)
    decision = await assess(db, guard, row.run_id, observation, operator_caps, now=now,
        proposed_notional=notional, reserved_order_id=row.id, commit=False)
    if not decision.entries_allowed:
        await db.commit()
        raise AppError('LIVE_RISK_BLOCKED', 'Risk evidence or configured limits block this entry.', 409)
    if prior is None:
        day = await db.get(LiveRiskDay, (guard.account_id, now.date()))
        day.entries_reserved += 1
        db.add(LiveRiskReservation(order_id=row.id,account_id=guard.account_id,day=now.date(),notional=notional))
    await db.commit()
