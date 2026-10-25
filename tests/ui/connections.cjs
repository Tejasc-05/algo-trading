const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const dockerStack = process.env.UI_STACK === 'docker';
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173';
const output = process.env.UI_OUTPUT || '/tmp/algoflow-connections';
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(dockerStack ? 60000 : 12000);
  const requests = [], errors = [], frames = [], checks = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', response => {
    if (new URL(response.url()).pathname.startsWith('/api/')) requests.push({ method: response.request().method(), path: new URL(response.url()).pathname, status: response.status() });
  });
  page.on('websocket', socket => { if (new URL(socket.url()).pathname === '/ws') socket.on('framereceived', frame => frames.push(String(frame.payload))); });
  async function check(name, run) { await run(); checks.push(name); console.log('PASS', name); }
  const email = `browser-${Date.now()}@example.com`, password = dockerStack ? randomUUID() : 'isolated-test-password';
  let testUserId;
  page.on('response', async response => {
    if (dockerStack && new URL(response.url()).pathname === '/api/auth/browser/register' && response.status() === 201) {
      testUserId = (await response.json()).user.id;
      fs.writeFileSync(output + '/test-account.json', JSON.stringify({ id: testUserId, email }));
    }
  });
  try {
    await check('Browser registration, cookie session and protected navigation', async () => {
      await page.goto(base + '/signup');
      await page.getByLabel('Full Name', { exact: true }).fill('Integration Test');
      await page.getByLabel('Email', { exact: true }).fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Create Account', exact: true }).click();
      await page.waitForURL('**/dashboard');
      await page.getByText('Your trading, in focus.', { exact: true }).waitFor();
    });
    if (dockerStack) await check('Real public ticker and candle services', async () => {
      for (const path of ['/api/market/ticker?symbol=BTC%2FUSDT', '/api/market/ohlcv?symbol=BTC%2FUSDT&timeframe=1h&limit=100']) {
        const response = await page.request.get(base + path, { timeout: 60000 });
        requests.push({ method: 'GET', path, status: response.status() });
        assert.equal(response.status(), 200);
        const data = await response.json();
        if (Array.isArray(data)) assert.equal(data.length, 100);
        else assert.ok(data.price > 0);
      }
    });
    await check('Strategy graph validation, persistence and reload', async () => {
      await page.goto(base + '/strategy-builder');
      await page.getByRole('button', { name: 'Save Strategy', exact: true }).click();
      await page.getByRole('dialog').getByLabel('Strategy name', { exact: true }).fill('Integration strategy');
      await page.getByRole('dialog').getByRole('button', { name: 'Save strategy', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.reload();
      await page.locator('.builder-sources > summary').click();
      await page.getByLabel('My Saved Strategies', { exact: true }).selectOption({ label: 'Integration strategy' });
      await page.getByRole('button', { name: 'Open Strategy', exact: true }).click();
      await page.getByText('Opened: Integration strategy (v1)', { exact: true }).waitFor();
      assert.equal(await page.locator('.react-flow__node').count(), 7);
    });
    await check('Strategy execution connects to the real evaluator', async () => {
      const response = page.waitForResponse(r => /\/strategies\/[^/]+\/execute$/.test(r.url()));
      await page.getByRole('button', { name: 'Test Run', exact: true }).click();
      assert.equal((await response).status(), 200);
      await page.getByText('Signal Output', { exact: true }).waitFor();
    });
    await check('Global search opens saved graphs and prefills paper symbols', async () => {
      await page.goto(base + '/dashboard');
      await page.keyboard.press('ControlOrMeta+k');
      const search = page.getByRole('combobox', { name: 'Search strategies, pairs and pages' });
      await search.fill('Integration strategy');
      await page.getByRole('option').filter({ hasText: 'Integration strategy' }).waitFor();
      await search.press('Enter');
      await page.waitForURL('**/strategy-builder');
      assert.equal(await page.getByLabel('Strategy name', { exact: true }).inputValue(), 'Integration strategy');
      await page.keyboard.press('ControlOrMeta+k');
      await search.fill('ETH/USDT');
      await search.press('Enter');
      await page.waitForURL('**/paper-trading?symbol=*');
      await page.waitForFunction(() => [...document.querySelectorAll('input')].some(input => input.value === 'ETH/USDT'));
      assert.equal(await page.getByLabel('Symbol', { exact: true }).inputValue(), 'ETH/USDT');
    });
    await check('Paper account creation and account-scoped reads', async () => {
      await page.goto(base + '/paper-trading');
      await page.getByLabel('Saved strategy', { exact: true }).selectOption({ label: 'Integration strategy' });
      const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/paper-trading/start');
      await page.getByRole('button', { name: 'Start new paper account', exact: true }).click();
      assert.equal((await response).status(), 201);
      await page.getByRole('button', { name: 'Pause trading', exact: true }).waitFor();
      await page.screenshot({ path: output + '/paper-real-api.png', fullPage: true });
    });
    await check('Paper evaluation, WebSocket event and pause/resume', async () => {
      const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/paper-trading/tick');
      await page.getByRole('button', { name: 'Check strategy now', exact: true }).click();
      assert.equal((await response).status(), 200);
      await page.getByRole('button', { name: 'Pause trading', exact: true }).click();
      await page.getByRole('button', { name: 'Resume trading', exact: true }).click();
      await page.getByRole('button', { name: 'Pause trading', exact: true }).waitFor();
      assert.ok(frames.some(frame => /portfolio_update|bot_status|paper_order/.test(frame)), 'Real authenticated WebSocket receives a backend event');
    });
    await check('All protected route API reads and production gates', async () => {
      for (const route of ['/dashboard', '/portfolio', '/settings', '/live-trading', '/sentiment']) {
        await page.goto(base + route);
        await page.waitForLoadState('networkidle');
        assert.equal(await page.getByText('Unexpected Application Error!', { exact: true }).count(), 0);
        await page.screenshot({ path: output + route + '.png', fullPage: true });
      }
      await page.goto(base + '/live-trading');
      assert.equal(await page.getByRole('button', { name: 'Production disabled', exact: true }).isDisabled(), true);
    });
    await check('Logout revokes access; login restores saved data', async () => {
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await page.waitForURL('**/login');
      await page.goto(base + '/dashboard');
      await page.waitForURL('**/login');
      await page.getByLabel('Email', { exact: true }).fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign In', exact: true }).click();
      await page.waitForURL('**/dashboard');
      await page.getByText('Integration strategy', { exact: true }).waitFor();
    });
    const unexpected = requests.filter(r => r.status >= 400 && !(r.status === 401 && r.path === '/api/auth/browser/session') && !(r.status === 503 && r.path.startsWith('/api/sentiment/')));
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
  } catch (error) {
    await page.screenshot({ path: output + '/failure.png', fullPage: true });
    throw error;
  } finally {
    fs.writeFileSync(output + '/report.json', JSON.stringify({ notice: dockerStack ? 'Actual Docker API, PostgreSQL, Redis and public market/news services. Temporary test account; no exchange credentials or real orders.' : 'Real HTTP/API/auth/graph/paper logic; disposable SQLite, fake Redis and injected candles. No exchange or email service.', checks, requests, errors, websocketEvents: frames.length }, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
