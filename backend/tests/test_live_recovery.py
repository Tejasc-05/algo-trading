from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select
from app.database.models.live import LiveOrder
from tests.test_live_risk import initialized,observation,NOW,POLICY
from tests.test_live_ledger import FakeExchange
from app.live.ledger import prepare_intent,send_once

pytestmark=pytest.mark.asyncio


class RecoveryExchange(FakeExchange):
    can_write=True
    def __init__(self,account):
        super().__init__()
        self.account=account
        self.positions=[]
        self.open_orders=[]
        self.queries={}
        self.canceled=[]
    async def query_order(self,row): return self.queries.get(row.client_id)
    async def query_triggered(self,row): return None
    async def snapshot(self,run):
        from app.live.recovery import AccountSnapshot
        equity=observation().model_copy(update={'total_exposure':sum((abs(Decimal(p['quantity']))*Decimal(p['mark_price']) for p in self.positions),Decimal(0))})
        return AccountSnapshot(account_identity=self.account.account_identity,equity=equity,
            positions=self.positions,open_orders=self.open_orders,mode_valid=True)
    async def cancel_order(self,row):
        self.canceled.append(row.client_id)
        if row.role=='ENTRY':
            return {'orderId':123,'clientOrderId':row.client_id,'status':'CANCELED','executedQty':str(row.filled_quantity)}
        return {'algoId':row.result['algoId'],'clientAlgoId':row.client_id,'algoStatus':'CANCELED'}


async def filled(db,client):
    account,run,guard=await initialized(db,client)
    entry=await prepare_intent(db,guard,run.id,'ENTRY','bar-1',
        {'symbol':'BTCUSDT','side':'BUY','type':'MARKET','quantity':'0.001','positionSide':'BOTH'})
    await send_once(db,guard,entry.id,FakeExchange(),entries_allowed=True)
    exchange=RecoveryExchange(account)
    exchange.positions=[{'symbol':'BTCUSDT','quantity':'0.001','mark_price':'100','isolated':True,'leverage':1}]
    return account,run,guard,entry,exchange


async def test_paused_partial_fill_without_protection_gets_one_reduce_only_close(client,db_session):
    from app.live.recovery import reconcile_account
    _,run,guard,entry,exchange=await filled(db_session,client)
    entry.state='CANCELED';entry.filled_quantity=Decimal('0.0005')
    run.status='paused'
    exchange.positions[0]['quantity']='0.0005'
    class CloseExchange(RecoveryExchange):
        async def submit(self,params,conditional=False):
            self.calls.append(params)
            return {'orderId':999,'clientOrderId':params['newClientOrderId'],'status':'FILLED','executedQty':'0.0005'}
    closer=CloseExchange(exchange.account);closer.positions=exchange.positions
    await db_session.commit()
    await reconcile_account(db_session,guard,closer,POLICY,now=NOW+timedelta(seconds=5))
    assert len(closer.calls)==1 and closer.calls[0]['reduceOnly']=='true' and closer.calls[0]['side']=='SELL'
    closer.positions=[]
    await reconcile_account(db_session,guard,closer,POLICY,now=NOW+timedelta(seconds=5))
    assert len(closer.calls)==1 and run.active_entry_id is None and run.status=='paused'


async def test_unknown_close_never_retries_and_keeps_existing_protection(client,db_session):
    from app.live.recovery import reconcile_account
    _,run,guard,_,exchange=await filled(db_session,client)
    exchange.ambiguous=True
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    closes=list((await db_session.execute(select(LiveOrder).where(LiveOrder.role=='CLOSE'))).scalars())
    assert len(exchange.calls)==1 and len(closes)==1 and closes[0].state=='UNKNOWN'
    assert exchange.canceled==[] and run.active_entry_id


async def test_external_position_is_never_adopted_or_liquidated(client,db_session):
    from app.live.recovery import reconcile_account
    _,run,guard,_,exchange=await filled(db_session,client)
    exchange.positions[0]['quantity']='0.002'
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert exchange.calls==[] and exchange.canceled==[] and run.status=='needs_attention'


async def test_observation_mode_persists_action_required_without_sending(client,db_session):
    from app.live.recovery import reconcile_account
    from app.database.models.live_risk import LiveAlert,LiveMonitor
    _,run,guard,_,exchange=await filled(db_session,client)
    exchange.can_write=False
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert exchange.calls==[]
    codes=list((await db_session.execute(select(LiveAlert.code))).scalars())
    assert 'RECOVERY_WRITE_DISABLED' in codes and 'PROTECTION_MISSING' in codes
    monitor=await db_session.get(LiveMonitor,guard.account_id)
    assert monitor.entry_blocked and monitor.success_at


async def test_flat_snapshot_cannot_clear_an_unknown_entry(client,db_session):
    from app.live.recovery import reconcile_account
    account,run,guard=await initialized(db_session,client)
    entry=await prepare_intent(db_session,guard,run.id,'ENTRY','bar-1',
        {'symbol':'BTCUSDT','side':'BUY','type':'MARKET','quantity':'0.001','positionSide':'BOTH'})
    entry.state='UNKNOWN';run.status='stopping'
    await db_session.commit()
    exchange=RecoveryExchange(account)
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert run.active_entry_id==entry.id and run.status!='stopped' and exchange.calls==[]


async def test_triggered_stop_records_only_its_linked_child_fill(client,db_session):
    from app.live.recovery import observe_child
    _,run,guard,entry,_=await filled(db_session,client)
    stop=await prepare_intent(db_session,guard,run.id,'STOP','stop',{
        'algoType':'CONDITIONAL','symbol':'BTCUSDT','side':'SELL','type':'STOP_MARKET',
        'positionSide':'BOTH','triggerPrice':'95','closePosition':'true','workingType':'MARK_PRICE'})
    stop.state='TRIGGERED';stop.result={'actualOrderId':'789','algoId':456}
    await db_session.commit()
    data={'orderId':999,'symbol':'BTCUSDT','side':'SELL','positionSide':'BOTH','status':'FILLED','origQty':'0.001','executedQty':'0.001'}
    await observe_child(db_session,guard,stop.id,data)
    assert stop.state=='TRIGGERED' and stop.filled_quantity==0
    await observe_child(db_session,guard,stop.id,{**data,'orderId':789})
    assert stop.state=='FILLED' and stop.filled_quantity==Decimal('0.001')


async def protected(db,run,guard,exchange):
    for index,(role,kind,price) in enumerate((('STOP','STOP_MARKET','95'),('TP','TAKE_PROFIT_MARKET','105'))):
        row=await prepare_intent(db,guard,run.id,role,role.lower(),{'algoType':'CONDITIONAL',
            'symbol':'BTCUSDT','side':'SELL','type':kind,'positionSide':'BOTH','triggerPrice':price,
            'closePosition':'true','workingType':'MARK_PRICE'})
        row.state='NEW';row.result={'algoId':456+index}
        exchange.open_orders.append({'client_id':row.client_id,'symbol':'BTCUSDT','side':'SELL',
            'order_type':kind,'conditional':True,'close_position':True,'position_side':'BOTH',
            'working_type':'MARK_PRICE','trigger_price':price})
    await db.commit()


async def test_valid_protection_is_retained_while_entries_are_paused(client,db_session):
    from app.live.recovery import reconcile_account
    _,run,guard,_,exchange=await filled(db_session,client)
    await protected(db_session,run,guard,exchange)
    run.status='paused';await db_session.commit()
    monitor=await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert exchange.calls==[] and exchange.canceled==[] and monitor.reasons==['ENTRIES_PAUSED']


async def test_confirmed_loss_closes_managed_exposure_then_cleans_protection(client,db_session):
    from app.live.recovery import reconcile_account,AccountSnapshot
    _,run,guard,_,exchange=await filled(db_session,client)
    await protected(db_session,run,guard,exchange)
    original=exchange.snapshot
    async def loss_snapshot(run):
        snap=await original(run)
        return snap.model_copy(update={'equity':snap.equity.model_copy(update={'equity':Decimal('80')})})
    exchange.snapshot=loss_snapshot
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert len(exchange.calls)==1 and exchange.canceled==[]
    exchange.positions=[]
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert len(exchange.canceled)==2 and run.active_entry_id is None and run.status=='paused'


async def test_pending_partial_entry_is_canceled_before_recovery_close(client,db_session):
    from app.live.recovery import reconcile_account
    _,run,guard,entry,exchange=await filled(db_session,client)
    entry.state='PARTIALLY_FILLED';entry.filled_quantity=Decimal('0.0005')
    exchange.positions[0]['quantity']='0.0005'
    await db_session.commit()
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert exchange.calls==[] and exchange.canceled==[entry.client_id] and entry.state=='CANCELED'


async def test_failed_reads_persist_backoff_and_do_not_hide_other_accounts(client,db_session):
    from app.live.recovery import reconcile_account
    from app.database.models.live_risk import LiveAlert
    _,run,guard,_,exchange=await filled(db_session,client)
    async def fail(_): raise RuntimeError('untrusted-provider-response')
    exchange.snapshot=fail
    for _ in range(2):
        monitor=await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert monitor.failures==2 and monitor.entry_blocked and monitor.success_at is None
    assert monitor.next_poll_at>monitor.checked_at+timedelta(seconds=5)
    assert monitor.reasons==['RECONCILIATION_FAILED'] and exchange.calls==[]
    assert len(list((await db_session.execute(select(LiveAlert))).scalars()))==1


async def test_definitive_close_rejections_allow_only_bounded_new_attempts(client,db_session):
    from app.live.recovery import reconcile_account
    from app.live.ledger import SubmissionFailure
    _,run,guard,_,exchange=await filled(db_session,client)
    async def reject(params,conditional=False):
        exchange.calls.append(params)
        raise SubmissionFailure(ambiguous=False)
    exchange.submit=reject
    for _ in range(5):
        monitor=await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert len(exchange.calls)==3 and 'CLOSE_RETRY_EXHAUSTED' in monitor.reasons
    assert len({row['newClientOrderId'] for row in exchange.calls})==3
    assert exchange.canceled==[] and run.active_entry_id


async def test_confirmed_partial_close_retries_only_the_remaining_managed_quantity(client,db_session):
    from app.live.recovery import reconcile_account
    _,run,guard,_,exchange=await filled(db_session,client)
    async def partial(params,conditional=False):
        exchange.calls.append(params)
        return {'orderId':999,'clientOrderId':params['newClientOrderId'],'status':'CANCELED','executedQty':'0.0004'}
    exchange.submit=partial
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    exchange.positions[0]['quantity']='0.0006'
    async def remainder(params,conditional=False):
        exchange.calls.append(params)
        return {'orderId':1000,'clientOrderId':params['newClientOrderId'],'status':'FILLED','executedQty':'0.0006'}
    exchange.submit=remainder
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert len(exchange.calls)==2 and Decimal(exchange.calls[1]['quantity'])==Decimal('0.0006')
    exchange.positions=[]
    await reconcile_account(db_session,guard,exchange,POLICY,now=NOW+timedelta(seconds=5))
    assert run.active_entry_id is None
