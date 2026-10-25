from datetime import datetime,timezone,timedelta
from types import SimpleNamespace
import hashlib

import pytest
from httpx import AsyncClient,MockTransport,Response
from app.core.security import encrypt_secret
from app.core.exceptions import AppError

pytestmark=pytest.mark.asyncio


def connection():
    return SimpleNamespace(exchange_name='binanceusdm',is_testnet=False,is_active=True,
        api_key_encrypted=encrypt_secret('fixture'),api_secret_encrypted=encrypt_secret('fixture'))


async def test_recovery_adapter_only_reads_fixed_host_and_bounds_incomplete_transfers():
    from app.live.binance_recovery import BinanceRecoveryReader
    calls=[];weights=[]
    now=datetime.now(timezone.utc)
    start=now.replace(hour=0,minute=0,second=0,microsecond=0)
    async def budget(weight): weights.append(weight)
    async def backoff(seconds): pass
    def handler(request):
        calls.append(request)
        assert request.method=='GET' and request.url.host=='fapi.binance.com'
        path=request.url.path
        if path=='/fapi/v1/time': return Response(200,json={'serverTime':int(datetime.now(timezone.utc).timestamp()*1000)})
        assert request.url.params.get('signature') and request.headers['X-MBX-APIKEY']=='fixture'
        data={'/fapi/v3/account':{'assets':[{'asset':'USDT','marginBalance':'100','walletBalance':'100'}]},
            '/fapi/v3/balance':[{'asset':'USDT','accountAlias':'fixture-alias'}],
            '/fapi/v1/accountConfig':{'canTrade':True,'dualSidePosition':False,'multiAssetsMargin':False},
            '/fapi/v1/symbolConfig':[], '/fapi/v3/positionRisk':[],
            '/fapi/v1/openAlgoOrders':[], '/fapi/v1/openOrders':[], '/fapi/v1/income':[]}
        if path=='/fapi/v1/order': return Response(400,json={'code':-2013})
        return Response(200,json=data[path])
    async with AsyncClient(transport=MockTransport(handler)) as http:
        adapter=BinanceRecoveryReader(connection(),http=http,budget=budget,backoff=backoff,flows_start=start)
        snap=await adapter.snapshot(None)
        assert snap.account_identity==hashlib.sha256(b'binance_usdm:fixture-alias').hexdigest()
        assert snap.equity.equity==100 and snap.equity.flows_start==start
        assert not adapter.can_write and not hasattr(adapter,'submit')
        row=SimpleNamespace(role='ENTRY',params={'symbol':'BTCUSDT'},client_id='afl_fixture')
        assert await adapter.query_order(row) is None
    assert len(calls)>5 and sum(weights)>100


async def test_recovery_adapter_redacts_provider_errors_and_shares_rate_backoff():
    from app.live.binance_recovery import BinanceRecoveryReader
    seconds=[]
    async def budget(weight): pass
    async def backoff(value): seconds.append(value)
    def handler(request):
        if request.url.path.endswith('/time'): return Response(200,json={'serverTime':int(datetime.now(timezone.utc).timestamp()*1000)})
        return Response(429,headers={'Retry-After':'120'},json={'msg':'sensitive-fixture-data'})
    async with AsyncClient(transport=MockTransport(handler)) as http:
        reader=BinanceRecoveryReader(connection(),http=http,budget=budget,backoff=backoff,flows_start=datetime.now(timezone.utc))
        with pytest.raises(AppError) as exc: await reader.snapshot(None)
        assert 'sensitive' not in str(exc.value) and seconds==[120]
