"""Independent account recovery; production adapters remain read-only."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field, StrictBool
from sqlalchemy import select

from app.auth.sessions import utc
from app.core.exceptions import AppError
from app.database.models.live import LiveRun, LiveOrder
from app.database.models.live_risk import LiveMonitor, LiveAlert
from app.live.ledger import assert_guard, observe, prepare_intent, send_once, amount, event, UNSETTLED, TERMINAL
from app.live.risk import Contract, Money, Positive, Nonnegative, EquityObservation, assess, notional_value


class Position(Contract):
    symbol: Annotated[str, Field(min_length=1,max_length=16)]
    quantity: Money
    mark_price: Positive
    isolated: StrictBool
    leverage: Annotated[int, Field(strict=True,ge=1)]


class OpenOrder(Contract):
    client_id: Annotated[str, Field(min_length=1,max_length=128)]
    symbol: Annotated[str, Field(min_length=1,max_length=16)]
    side: Literal['BUY','SELL']
    order_type: Annotated[str, Field(max_length=40)]
    conditional: StrictBool
    close_position: StrictBool = False
    reduce_only: StrictBool = False
    position_side: Literal['BOTH','LONG','SHORT']
    working_type: str = ''
    trigger_price: Nonnegative = Decimal(0)


class AccountSnapshot(Contract):
    account_identity: Annotated[str, Field(min_length=64,max_length=64)]
    equity: EquityObservation
    positions: Annotated[list[Position], Field(max_length=1000)]
    open_orders: Annotated[list[OpenOrder], Field(max_length=2000)]
    mode_valid: StrictBool


async def alert(db, account_id, run_id, code, now):
    key = (run_id or 'account') + ':' + code
    row = await db.scalar(select(LiveAlert).where(LiveAlert.account_id==account_id,LiveAlert.dedup_key==key))
    if row is None:
        db.add(LiveAlert(account_id=account_id,dedup_key=key,code=code,first_seen_at=now,last_seen_at=now,occurrences=1))
    else:
        row.last_seen_at=now
        row.occurrences+=1
        row.resolved_at=None


async def observe_child(db, guard, order_id, result):
    """A triggered conditional links a distinct resulting order, never a new submit."""
    await assert_guard(db,guard)
    row=await db.get(LiveOrder,order_id,populate_existing=True)
    if row is None or row.account_id!=guard.account_id or row.role not in {'STOP','TP'}:
        raise AppError('LIVE_ORDER_NOT_FOUND','Managed protection not found.',404)
    entry=await db.get(LiveOrder,row.cycle_entry_id)
    try:
        if row.state!='TRIGGERED' or entry is None or not isinstance(result,dict): raise ValueError
        linked=(row.result or {}).get('actualOrderId')
        if not str(linked).isdigit() or int(linked)<=0 or str(result.get('orderId'))!=str(linked): raise ValueError
        if (result.get('symbol')!=row.params['symbol'] or result.get('side')!=row.params['side']
                or result.get('positionSide')!='BOTH' or row.params['side']==entry.params['side']): raise ValueError
        filled=amount(result.get('executedQty'))
        original=amount(result.get('origQty'))
        state=result.get('status')
        if (filled<amount(row.filled_quantity) or filled>original or original>amount(entry.filled_quantity)
                or original<=0 or state not in {'NEW','PARTIALLY_FILLED','FILLED','CANCELED','EXPIRED','REJECTED'}
                or state=='FILLED' and filled!=original): raise ValueError
        row.filled_quantity=filled
        row.result={**(row.result or {}),'childStatus':state,'childExecutedQty':str(filled)}
        if state in TERMINAL: row.state=state
        event(db,row,'PROTECTION_CHILD_OBSERVED',{'state':row.state})
    except (ValueError,TypeError,AppError):
        event(db,row,'INVALID_CHILD_OBSERVATION')
    await db.commit()


async def _finish(db,guard,run,monitor,codes,now,*,success=True):
    await assert_guard(db,guard)
    monitor.checked_at=now
    monitor.next_poll_at=now+timedelta(seconds=30)
    if success:
        monitor.success_at=now
        monitor.failures=0
    monitor.entry_blocked=bool(codes) or bool(monitor.breach_latched) or run is None or run.status!='running'
    monitor.reasons=sorted(set(codes))
    for code in monitor.reasons:
        await alert(db,guard.account_id,run.id if run else None,code,now)
    active=list((await db.execute(select(LiveAlert).where(LiveAlert.account_id==guard.account_id,
        LiveAlert.resolved_at.is_(None)))).scalars())
    for row in active:
        if ((run and row.dedup_key.startswith(run.id+':') and row.code not in monitor.reasons)
                or success and row.dedup_key=='account:RECONCILIATION_FAILED'):
            row.resolved_at=now
    await db.commit()
    return monitor


async def _cancel_known(db,guard,row,exchange,codes):
    if not getattr(exchange,'can_write',False):
        codes.append('RECOVERY_WRITE_DISABLED')
        return False
    await assert_guard(db,guard)
    row.state='CANCELING'
    event(db,row,'CANCEL_REQUESTED')
    await db.commit()
    try:
        result=await exchange.cancel_order(row)
    except Exception:
        await assert_guard(db,guard)
        await db.refresh(row)
        if row.state not in TERMINAL: row.state='UNKNOWN'
        event(db,row,'CANCEL_UNCONFIRMED')
        await db.commit()
        return False
    await observe(db,row.id,result)
    return row.state in TERMINAL


def protection_matches(opened,row,entry):
    return (opened.conditional and opened.close_position and opened.position_side=='BOTH'
        and opened.symbol==row.params['symbol'] and opened.side==row.params['side']
        and opened.side!=entry.params['side'] and opened.working_type=='MARK_PRICE'
        and opened.order_type==row.params['type'] and opened.trigger_price==amount(row.params['triggerPrice']))


async def _tick(db,guard,exchange,operator_caps,now):
    account=await assert_guard(db,guard)
    run=await db.scalar(select(LiveRun).where(LiveRun.account_id==guard.account_id,LiveRun.status!='stopped'))
    monitor=await db.get(LiveMonitor,guard.account_id,populate_existing=True)
    if monitor is None:
        monitor=LiveMonitor(account_id=guard.account_id,breach_latched=False)
        db.add(monitor)
        await db.flush()
    pending=list((await db.execute(select(LiveOrder).where(LiveOrder.account_id==guard.account_id,
        LiveOrder.state.in_(UNSETTLED)).limit(201))).scalars())
    if len(pending)>200: raise AppError('LIVE_RECONCILIATION_CAP','Too many unresolved orders.',503)
    await db.commit()
    # Query persisted identities; a missing response is never permission to send.
    for row in pending:
        response=await exchange.query_order(row)
        if response is not None: await observe(db,row.id,response)
        if row.state=='TRIGGERED' and str((row.result or {}).get('actualOrderId','')).isdigit():
            child=await exchange.query_triggered(row)
            if child is not None: await observe_child(db,guard,row.id,child)
    if run is None:
        return await _finish(db,guard,None,monitor,['ORPHANED_ORDER'],now or datetime.now(timezone.utc),success=False)
    snapshot=AccountSnapshot.model_validate(await exchange.snapshot(run))
    now=utc(now or datetime.now(timezone.utc))
    if (snapshot.account_identity!=account.account_identity or not snapshot.mode_valid
            or not 0 <= (now-utc(snapshot.equity.observed_at)).total_seconds() <=30):
        raise AppError('LIVE_SNAPSHOT_INVALID','Account identity, mode or freshness could not be established.',503)
    positions=[position for position in snapshot.positions if position.quantity]
    if (len({position.symbol for position in snapshot.positions})!=len(snapshot.positions)
            or len({order.client_id for order in snapshot.open_orders})!=len(snapshot.open_orders)
            or sum((notional_value(position.quantity,position.mark_price) for position in positions),Decimal(0))!=snapshot.equity.total_exposure):
        raise AppError('LIVE_SNAPSHOT_INVALID','Account exposure is inconsistent.',503)
    monitor.exposure={position.symbol:str(position.quantity) for position in positions}
    decision=await assess(db,guard,run.id,snapshot.equity,operator_caps,now=now)
    codes=list(decision.reasons)
    await assert_guard(db,guard)
    await db.refresh(run)
    rows=list((await db.execute(select(LiveOrder).where(LiveOrder.account_id==guard.account_id,
        LiveOrder.cycle_entry_id==run.active_entry_id).limit(201))).scalars()) if run.active_entry_id else []
    if len(rows)>200: raise AppError('LIVE_RECONCILIATION_CAP','Too many cycle orders.',503)
    entry=next((row for row in rows if row.role=='ENTRY' and row.id==run.active_entry_id),None)
    known={row.client_id:row for row in rows}
    external=any(position.symbol!=run.symbol or not position.isolated or position.leverage!=1 for position in positions)
    external=external or any(order.client_id not in known for order in snapshot.open_orders)
    for opened in snapshot.open_orders:
        saved=known.get(opened.client_id)
        if saved and (opened.symbol!=saved.params['symbol'] or opened.side!=saved.params['side']
                or opened.order_type!=saved.params['type'] or opened.conditional!=(saved.role in {'STOP','TP'})):
            external=True
    if any(row.run_id!=run.id for row in pending): external=True
    if external or run.active_entry_id and entry is None:
        run.status='needs_attention'
        return await _finish(db,guard,run,monitor,codes+['EXTERNAL_ACCOUNT_ACTIVITY'],now)
    position=next((position for position in positions if position.symbol==run.symbol),None)
    exits=sum((amount(row.filled_quantity) for row in rows if row.role in {'CLOSE','STOP','TP'}),Decimal(0))
    expected=amount(entry.filled_quantity)-exits if entry else Decimal(0)
    actual=position.quantity if position else Decimal(0)
    signed=expected if entry and entry.params['side']=='BUY' else -expected
    if expected<0 or actual!=signed:
        run.status='needs_attention'
        return await _finish(db,guard,run,monitor,codes+['POSITION_MISMATCH'],now)
    if (entry and entry.state in {'SENDING','UNKNOWN','CANCELING'}
            or any(row.role=='CLOSE' and row.state in UNSETTLED
                or row.role in {'STOP','TP'} and row.state in UNSETTLED-{'NEW'} for row in rows)):
        return await _finish(db,guard,run,monitor,codes+['ORDER_OUTCOME_UNKNOWN'],now)
    if not actual:
        if entry and entry.state in {'NEW','PARTIALLY_FILLED'}:
            if run.status=='stopping': await _cancel_known(db,guard,entry,exchange,codes)
            return await _finish(db,guard,run,monitor,codes+['ENTRY_PENDING'],now)
        # READY proves no send occurred; never resume a crashed entry automatically.
        if entry and entry.state=='READY' and run.status!='stopping':
            run.status='paused'
            codes.append('UNSENT_ENTRY_ABANDONED')
        for row in rows:
            if row.state=='READY': row.state='ABANDONED'
        await db.commit()
        for row in rows:
            if row.role in {'STOP','TP'} and row.state=='NEW':
                await _cancel_known(db,guard,row,exchange,codes)
        await assert_guard(db,guard)
        await db.refresh(run)
        if any(row.state not in TERMINAL for row in rows):
            return await _finish(db,guard,run,monitor,codes+['PROTECTION_CLEANUP_REQUIRED'],now)
        run.active_entry_id=None
        if run.status=='stopping': run.status='stopped'
        elif run.status=='closing' or decision.must_close: run.status='paused'
        return await _finish(db,guard,run,monitor,codes,now)
    valid_protection=set()
    for opened in snapshot.open_orders:
        row=known[opened.client_id]
        if row.role in {'STOP','TP'} and row.state=='NEW' and protection_matches(opened,row,entry):
            valid_protection.add(row.role)
        elif row.role not in {'ENTRY','CLOSE'}:
            run.status='needs_attention'
            return await _finish(db,guard,run,monitor,codes+['PROTECTION_MISMATCH'],now)
    missing=valid_protection!={'STOP','TP'}
    close_needed=missing or decision.must_close or run.status in {'stopping','closing'}
    if missing: codes.append('PROTECTION_MISSING')
    if not close_needed:
        return await _finish(db,guard,run,monitor,codes,now)
    if entry.state in {'NEW','PARTIALLY_FILLED'}:
        await _cancel_known(db,guard,entry,exchange,codes)
        return await _finish(db,guard,run,monitor,codes+['ENTRY_CANCEL_BEFORE_CLOSE'],now)
    if run.status!='stopping': run.status='closing'
    closes=[row for row in rows if row.role=='CLOSE']
    ready=next((row for row in closes if row.state=='READY'),None)
    if ready and (amount(ready.params['quantity'])!=abs(actual) or ready.params['side']!=('SELL' if actual>0 else 'BUY')):
        ready.state='ABANDONED'
        event(db,ready,'STALE_CLOSE_ABANDONED')
        ready=None
    attempts=sum(row.state not in {'READY','ABANDONED'} for row in closes)
    if ready is None and attempts>=3:
        run.status='needs_attention'
        return await _finish(db,guard,run,monitor,codes+['CLOSE_RETRY_EXHAUSTED'],now)
    await db.commit()
    close=ready or await prepare_intent(db,guard,run.id,'CLOSE','recovery-'+str(len(closes)+1),{'symbol':run.symbol,
        'side':'SELL' if actual>0 else 'BUY','type':'MARKET','quantity':str(abs(actual)),
        'positionSide':'BOTH','reduceOnly':'true'})
    if close.state=='READY' and getattr(exchange,'can_write',False):
        try: await send_once(db,guard,close.id,exchange)
        except AppError as exc:
            if exc.code!='LIVE_SUBMISSION_UNCONFIRMED': raise
            codes.append('CLOSE_OUTCOME_UNKNOWN')
    elif close.state=='READY': codes.append('RECOVERY_WRITE_DISABLED')
    else: codes.append('CLOSE_RECONCILIATION_REQUIRED')
    return await _finish(db,guard,run,monitor,codes,now)


async def record_failure(db,guard,*,now=None):
    now=now or datetime.now(timezone.utc)
    await db.rollback()
    await assert_guard(db,guard)
    monitor=await db.get(LiveMonitor,guard.account_id,populate_existing=True)
    if monitor is None:
        monitor=LiveMonitor(account_id=guard.account_id,failures=0)
        db.add(monitor)
    monitor.failures+=1
    monitor.checked_at=now
    monitor.next_poll_at=now+timedelta(seconds=min(300,5*2**min(monitor.failures,6)))
    monitor.entry_blocked=True
    monitor.reasons=['RECONCILIATION_FAILED']
    await alert(db,guard.account_id,None,'RECONCILIATION_FAILED',now)
    await db.commit()
    return monitor


async def reconcile_account(db,guard,exchange,operator_caps,*,now=None):
    now=utc(now) if now else None
    try:
        return await _tick(db,guard,exchange,operator_caps,now)
    except Exception as exc:
        now=now or datetime.now(timezone.utc)
        await db.rollback()
        if isinstance(exc,AppError) and exc.code=='LIVE_WORKER_REPLACED': raise
        return await record_failure(db,guard,now=now)
