"""Bounded, signed Binance production reads. No order-writing method exists."""
import hashlib
import hmac
import time
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from urllib.parse import urlencode

import httpx

from app.core.exceptions import AppError
from app.live.binance_readonly import BinanceReadOnly
from app.live.recovery import AccountSnapshot, OpenOrder, Position
from app.live.risk import CashFlow, EquityObservation, EquityValue, notional_value

HOST='https://fapi.binance.com'
WEIGHTS={'/fapi/v3/account':5,'/fapi/v3/balance':5,'/fapi/v1/accountConfig':5,
    '/fapi/v1/symbolConfig':5,'/fapi/v3/positionRisk':5,'/fapi/v1/openAlgoOrders':40,
    '/fapi/v1/openOrders':40,'/fapi/v1/income':30,'/fapi/v1/order':1,'/fapi/v1/algoOrder':1}


class BinanceRecoveryReader(BinanceReadOnly):
    can_write=False

    def __init__(self,connection,*,http,budget,backoff,flows_start):
        super().__init__(connection,http=http)
        self.budget=budget
        self.backoff=backoff
        self.flows_start=flows_start
        self.clock_at=0
        self.offset=0

    async def _read(self,path,params=None,*,missing_ok=False):
        if path not in WEIGHTS: raise AppError('LIVE_READ_UNSUPPORTED','Unsupported exchange read.',503)
        try:
            if time.monotonic()-self.clock_at>15:
                await self.budget(1)
                clock=await self.http.get(HOST+'/fapi/v1/time',follow_redirects=False)
                clock.raise_for_status()
                server=int(clock.json()['serverTime'])
                self.offset=server-int(time.time()*1000)
                if abs(self.offset)>5000: raise ValueError('clock drift')
                self.clock_at=time.monotonic()
            await self.budget(WEIGHTS[path])
            query=urlencode({**(params or {}),'timestamp':int(time.time()*1000)+self.offset,'recvWindow':5000})
            signature=hmac.new(self.secret.encode(),query.encode(),hashlib.sha256).hexdigest()
            response=await self.http.get(HOST+path,params=query+'&signature='+signature,
                headers={'X-MBX-APIKEY':self.key},follow_redirects=False)
            if response.status_code in {418,429}:
                try: delay=int(response.headers.get('Retry-After','60'))
                except ValueError: delay=60
                await self.backoff(max(60,min(delay,3600)))
            data=response.json()
            if missing_ok and response.status_code==400 and isinstance(data,dict) and data.get('code')==-2013:
                return None
            response.raise_for_status()
            if isinstance(data,dict) and int(data.get('code',0))<0: raise ValueError('exchange error')
            return data
        except (httpx.HTTPError,KeyError,TypeError,ValueError,OverflowError):
            raise AppError('LIVE_READ_UNAVAILABLE','Binance account reconciliation is unavailable; entries remain blocked.',503) from None

    async def query_order(self,row):
        if row.role in {'STOP','TP'}:
            return await self._read('/fapi/v1/algoOrder',{'clientAlgoId':row.client_id},missing_ok=True)
        return await self._read('/fapi/v1/order',{'symbol':row.params['symbol'],'origClientOrderId':row.client_id},missing_ok=True)

    async def query_triggered(self,row):
        linked=(row.result or {}).get('actualOrderId')
        if not str(linked).isdigit() or int(linked)<=0: return None
        return await self._read('/fapi/v1/order',{'symbol':row.params['symbol'],'orderId':str(linked)},missing_ok=True)

    async def _flows(self,start,end):
        """Split full time windows; a full unsplittable page is never complete."""
        if start<end-timedelta(days=89): return [],False
        pending=[(int(start.timestamp()*1000),int(end.timestamp()*1000))]
        result=[]
        calls=0
        while pending:
            if calls>=8: return [],False
            lower,upper=pending.pop()
            data=await self._read('/fapi/v1/income',{'startTime':lower,'endTime':upper,'limit':1000})
            calls+=1
            if not isinstance(data,list) or len(data)>1000: raise ValueError('income schema')
            if len(data)==1000:
                if lower>=upper: return [],False
                mid=(lower+upper)//2
                pending.extend(((lower,mid),(mid+1,upper)))
                continue
            for row in data:
                stamp=int(row['time'])
                if not lower<=stamp<=upper or row['asset']!='USDT': return [],False
                if row['incomeType'] in {'TRANSFER','INTERNAL_TRANSFER'}:
                    result.append(CashFlow(id=str(row['incomeType'])+':'+str(row['tranId']),
                        at=datetime.fromtimestamp(stamp/1000,timezone.utc),amount=row['income']))
                elif row['incomeType'] not in {'REALIZED_PNL','COMMISSION','FUNDING_FEE','INSURANCE_CLEAR'}:
                    return [],False
        return result,True

    async def snapshot(self,run):
        started=datetime.now(timezone.utc)
        try:
            config=await self._read('/fapi/v1/accountConfig')
            balance=await self._read('/fapi/v3/balance')
            aliases=[row['accountAlias'] for row in balance if row['asset']=='USDT']
            if len(aliases)!=1 or not isinstance(aliases[0],str) or not 1<=len(aliases[0])<=128: raise ValueError('identity')
            identity=hashlib.sha256(('binance_usdm:'+aliases[0]).encode()).hexdigest()
            account=await self._read('/fapi/v3/account')
            assets=account['assets']
            usdt=[row for row in assets if row['asset']=='USDT']
            if len(usdt)!=1 or any(EquityValue(row['walletBalance'])!=0 for row in assets if row['asset']!='USDT'):
                raise ValueError('unsupported collateral')
            symbol_config=await self._read('/fapi/v1/symbolConfig')
            configs={row['symbol']:row for row in symbol_config}
            raw_positions=await self._read('/fapi/v3/positionRisk')
            positions=[]
            mode=config.get('dualSidePosition') is False and config.get('multiAssetsMargin') is False and config.get('canTrade') is True
            for row in raw_positions:
                quantity=EquityValue(row['positionAmt'])
                if not quantity: continue
                setup=configs[row['symbol']]
                if row.get('positionSide')!='BOTH': mode=False
                positions.append(Position(symbol=row['symbol'],quantity=quantity,mark_price=row['markPrice'],
                    isolated=setup['marginType']=='ISOLATED',leverage=setup['leverage']))
            opened=[]
            for path,conditional in (('/fapi/v1/openOrders',False),('/fapi/v1/openAlgoOrders',True)):
                rows=await self._read(path)
                if not isinstance(rows,list) or len(rows)>1000: raise ValueError('open order schema')
                for row in rows:
                    opened.append(OpenOrder(client_id=row['clientAlgoId' if conditional else 'clientOrderId'],
                        symbol=row['symbol'],side=row['side'],order_type=row['orderType' if conditional else 'type'],
                        conditional=conditional,close_position=row.get('closePosition',False),reduce_only=row.get('reduceOnly',False),
                        position_side=row['positionSide'],working_type=row.get('workingType',''),
                        trigger_price=row.get('triggerPrice','0') if conditional else '0'))
            start=min(self.flows_start,started.replace(hour=0,minute=0,second=0,microsecond=0))
            start=start.replace(microsecond=(start.microsecond//1000)*1000)
            flows,complete=await self._flows(start,started)
            # REST income history has no publication-completeness watermark.
            # An authenticated reconciliation barrier is required before entry.
            equity=EquityObservation(observed_at=started,equity=usdt[0]['marginBalance'],flows_start=start,
                flows_end=started,flows=flows,flows_complete=False,
                total_exposure=sum((notional_value(row.quantity,row.mark_price) for row in positions),Decimal(0)))
            return AccountSnapshot(account_identity=identity,equity=equity,positions=positions,open_orders=opened,mode_valid=mode)
        except (KeyError,ValueError,TypeError,OverflowError):
            raise AppError('LIVE_SNAPSHOT_INVALID','Binance did not return complete supported account evidence.',503) from None
