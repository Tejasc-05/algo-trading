const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    let failPerformance = false;
    let failAccount = true;
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/browser/session') return route.fulfill({ json: { user: { id: 'contract', email: 'contract@example.test' }, csrf_token: 'fixture' } });
      if (path === '/api/portfolio') return route.fulfill({ json: { total_value: 10000, cash_balance: 10000, daily_pnl: 0, daily_pnl_percent: 0, weekly_pnl: 0, weekly_pnl_percent: 0, total_return_pct: 0, positions: [] } });
      if (path === '/api/portfolio/performance') return failPerformance
        ? route.fulfill({ status: 503, json: { detail: 'Performance temporarily unavailable' } })
        : route.fulfill({ json: { equity_curve: [{ date: '2026-10-23T10:00:00Z', value: 10000 }, { date: '2026-10-24T10:00:00Z', value: 9800 }], win_rate_pct: 42.5, sharpe_ratio: null, max_drawdown_pct: 2 } });
      if (path === '/api/exchanges') return route.fulfill({ status: 503, json: { detail: 'Connections unavailable' } });
      if (path === '/api/live/readiness') return route.fulfill({ json: { ready: false, checks: [] } });
      if (path === '/api/paper-trading/accounts') return route.fulfill({ json: [{ id: 'account', name: 'Contract account', is_active: true }] });
      if (path === '/api/paper-trading/account') return failAccount
        ? route.fulfill({ status: 503, json: { detail: 'Account unavailable' } })
        : route.fulfill({ json: { id: 'account', currency: 'USDT', balance: 10000, equity: 10000, is_active: true } });
      if (path === '/api/paper-trading/trades') return route.fulfill({ json: [{ id: 'opening-fill', symbol: 'BTC/USDT', side: 'buy', quantity: 0.01, price: 100, pnl: null }] });
      return route.fulfill({ json: [] });
    });
    await page.routeWebSocket('**/ws', () => {});
    await page.goto(base + '/dashboard');
    await page.getByText('Risk Summary', { exact: true }).waitFor({ timeout: 5000 });
    await page.getByText('42.5%', { exact: true }).waitFor();
    assert.match(await page.getByRole('row').filter({ hasText: 'BTC/USDT' }).innerText(), /—/);
    assert.doesNotMatch(await page.locator('.recharts-xAxis-tick-labels').textContent(), /T10:00/);
    await page.goto(base + '/portfolio');
    assert.equal(await page.getByText('Total Trades', { exact: true }).count(), 0);
    failPerformance = true;
    for (const route of ['/dashboard', '/portfolio']) {
      await page.goto(base + route);
      await page.getByRole('alert').filter({ hasText: 'Performance temporarily unavailable' }).waitFor();
      assert.equal(await page.getByText(/No equity data yet|Your equity story starts/).count(), 0);
    }
    await page.goto(base + '/paper-trading');
    await page.getByText('Unable to load the selected account. Try Refresh status.', { exact: true }).waitFor();
    failAccount = false;
    await page.getByRole('button', { name: 'Refresh status', exact: true }).click();
    await page.getByRole('button', { name: 'Pause trading', exact: true }).waitFor();
    await page.goto(base + '/live-trading');
    await page.getByRole('alert').filter({ hasText: 'Connections unavailable' }).waitFor();
    assert.equal(await page.locator('.stat-cell').filter({ hasText: 'Connected Exchanges' }).locator('.stat-value').textContent(), '—');
    console.log('PASS account retry, connection failure, portfolio API contracts, risk data, unreported P&L, date labels and failure states');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
