from datetime import datetime,timezone
import pytest
from httpx import AsyncClient,ASGITransport
from app.main import app
from app.database.models.live_risk import LiveMonitor,LiveAlert
from tests.test_live_ledger import ledger_fixture
from tests.test_browser_sessions import register
from tests.test_account_security import csrf_headers

pytestmark=pytest.mark.asyncio


async def test_monitor_status_is_owned_and_does_not_invent_health(client,db_session):
    account,run=await ledger_fixture(db_session,client)
    response=await client.get('/api/live/accounts/'+account.id+'/risk')
    assert response.status_code==200
    assert response.json()['monitor_fresh'] is False and response.json()['entries_enabled'] is False
    db_session.add(LiveMonitor(account_id=account.id,checked_at=datetime.now(timezone.utc),
        success_at=datetime.now(timezone.utc),reasons=['PROTECTION_MISSING'],exposure={'BTCUSDT':'0.001'}))
    db_session.add(LiveAlert(account_id=account.id,dedup_key='test',code='PROTECTION_MISSING',
        last_seen_at=datetime.now(timezone.utc)))
    await db_session.commit()
    response=await client.get('/api/live/accounts/'+account.id+'/risk')
    assert response.json()['monitor_fresh'] and response.json()['alerts'][0]['code']=='PROTECTION_MISSING'
    async with AsyncClient(transport=ASGITransport(app=app),base_url='http://test') as other:
        await register(other,'other-monitor@example.com')
        assert (await other.get('/api/live/accounts/'+account.id+'/risk')).status_code==404
    # Control is sensitive even if a normal login can inspect monitoring.
    response=await client.post('/api/live/runs/'+run.id+'/control',headers=await csrf_headers(client),json={'action':'stop'})
    assert response.status_code==403 and run.status=='running'


async def test_stop_control_requires_current_mfa_and_never_claims_exchange_completion(client,db_session):
    from app.database.models.account_security import AccountSecurity
    from app.database.models.browser_session import BrowserSession
    from app.auth.sessions import digest
    from app.core.security import encrypt_secret
    account,run=await ledger_fixture(db_session,client)
    db_session.add(AccountSecurity(user_id=account.user_id,email_verified_at=datetime.now(timezone.utc),
        mfa_secret_encrypted=encrypt_secret('JBSWY3DPEHPK3PXP')))
    session=await db_session.get(BrowserSession,digest(client.cookies.get('algoflow_session')))
    session.mfa_at=datetime.now(timezone.utc)
    await db_session.commit()
    response=await client.post('/api/live/runs/'+run.id+'/control',headers=await csrf_headers(client),json={'action':'stop'})
    assert response.status_code==200 and response.json()['status']=='stopping'
    assert response.json()['exchange_action_completed'] is False
    response=await client.post('/api/live/runs/'+run.id+'/control',headers=await csrf_headers(client),json={'action':'pause'})
    assert response.json()['status']=='stopping'
