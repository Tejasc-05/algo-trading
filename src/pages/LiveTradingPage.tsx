import { PageIntro } from '@/components/common/PageIntro'
import { Bot, CheckCircle2, Key, Link2, XCircle, Zap } from 'lucide-react'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useApi } from '@/hooks/useApi'
import { api } from '@/lib/api'
import { useEffect, useState } from 'react'
import { FuturesDemoPanel } from '@/features/strategy-builder/FuturesDemoPanel'

export function LiveTradingPage() {
  const connections = useApi(() => api.exchanges.list())
  const exchangeConnections = (connections.data ?? []).map((e: any) => ({
    id: e.id, name: e.label || e.exchange_name, logo: e.exchange_name[0].toUpperCase(),
    connected: e.is_active, isTestnet: e.is_testnet, status: e.is_testnet ? 'Sandbox credentials saved' : 'Production credentials saved' }))
  const demoSessions = useApi(() => api.futuresDemo.list())
  const { refetch: refreshSessions } = demoSessions
  useEffect(() => {
    const timer = window.setInterval(() => { void refreshSessions() }, 15000)
    return () => window.clearInterval(timer)
  }, [refreshSessions])
  const runningCount = demoSessions.data?.filter(session => session.status === 'running').length
  const [orders, setOrders] = useState<{ id: string; symbol: string; role: string; state: string; time: string; price?: string }[]>([])
  const [feedError, setFeedError] = useState(false)
  const performance = useApi(() => api.futuresDemo.performance())
  const { refetch: refreshPerformance } = performance
  useEffect(() => {
    const timer = window.setInterval(() => { void refreshPerformance() }, 15000)
    return () => window.clearInterval(timer)
  }, [refreshPerformance])
  const pnl = performance.data?.estimated_pnl == null ? null : Number(performance.data.estimated_pnl)
  useEffect(() => {
    if (!demoSessions.data) return
    let cancelled = false
    Promise.all(demoSessions.data.map(async session => {
      const rows = await api.futuresDemo.orders(session.id)
      return { orders: rows.map(row => ({ id: row.client_id, symbol: session.symbol, role: row.role,
        state: row.state, time: row.created_at, price: row.result?.avgPrice })) }
    })).then(groups => {
      if (!cancelled) {
        setOrders(groups.flatMap(group => group.orders).sort((a, b) => b.time.localeCompare(a.time)).slice(0, 30))
        setFeedError(false)
      }
    }).catch(() => { if (!cancelled) { setFeedError(true) } })
    return () => { cancelled = true }
  }, [demoSessions.data])

  const [connectError, setConnectError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [environment, setEnvironment] = useState('sandbox')
  const [verification, setVerification] = useState<Record<string, string>>({})
  const [verifying, setVerifying] = useState<string | null>(null)
  return (
    <div className="space-y-6 live-screen">
      <PageIntro eyebrow="EXECUTION / EXCHANGE WORKSPACE" title="Connected. With control." description="Manage exchange connections and explore the futures demo." />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Active Strategies" value={runningCount == null ? '—' : String(runningCount)} change={demoSessions.error ? 'Unable to load strategies' : 'Running sessions'} changeType="neutral" icon={<Bot className="h-5 w-5" />} />
        <StatCard title="Connected Exchanges" value={connections.data ? String(exchangeConnections.length) : '—'} change="Saved connections" changeType="neutral" icon={<Link2 className="h-5 w-5" />} delay={0.1} />
        <StatCard title="Estimated P&L" value={pnl == null ? '—' : `${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USDT`} change={performance.error ? 'Account data unavailable' : 'Account equity change since latest session start'} changeType={pnl == null ? 'neutral' : pnl >= 0 ? 'positive' : 'negative'} icon={<Zap className="h-5 w-5" />} delay={0.2} />
      </div>

      <FuturesDemoPanel />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Strategies</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {demoSessions.loading && <p>Loading strategies…</p>}
            {demoSessions.error && <p role="alert">{demoSessions.error}</p>}
            {demoSessions.data?.filter(s => s.status !== 'stopped').length === 0 && <p className="text-sm text-muted-foreground">No active strategies.</p>}
            {demoSessions.data?.filter(s => s.status !== 'stopped').map(s => (
              <div key={s.id} className="flex items-center justify-between p-4 rounded-lg bg-secondary/30">
                <div className="flex items-center gap-3"><Bot className="h-5 w-5 text-primary" />
                  <div><p className="text-sm font-medium">{s.symbol} · {s.timeframe}</p>
                    <p className="text-xs text-muted-foreground">{s.message}</p></div>
                </div><Badge variant={s.status === 'running' ? 'success' : 'warning'}>{s.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Live Trade Feed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[340px] overflow-y-auto">
            {feedError && <p role="alert">Could not load order activity.</p>}
            {!feedError && !demoSessions.loading && orders.length === 0 && <p className="text-sm text-muted-foreground">No orders yet.</p>}
            {orders.map(order => (
              <div key={order.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/20 border border-border/50">
                <div><p className="text-sm font-medium">{order.symbol} · {order.role}</p>
                  <p className="text-xs text-muted-foreground">{new Date(order.time).toLocaleString()}{order.price ? ' · ' + order.price + ' USDT' : ''}</p></div>
                <Badge variant="outline">{order.state}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connections</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {connections.error && <p role="alert" className="text-destructive text-sm">{connections.error}</p>}
            {exchangeConnections.length === 0 && <p className="text-sm text-muted-foreground">No exchange connections saved.</p>}
            {exchangeConnections.map((exchange) => (
              <div key={exchange.id} className="flex items-center justify-between p-4 rounded-lg bg-secondary/30">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 font-bold text-primary">
                    {exchange.logo}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{exchange.name}</p>
                      <Badge variant="outline">{exchange.isTestnet ? 'Demo' : 'Production'}</Badge>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      {exchange.connected ? (
                        <CheckCircle2 className="h-3 w-3 text-success" />
                      ) : (
                        <XCircle className="h-3 w-3 text-muted-foreground" />
                      )}
                      <span className="text-xs text-muted-foreground capitalize">{exchange.status}</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 text-right">
                  {!exchange.isTestnet && exchange.connected && <Button size="sm" variant="outline" disabled={!!verifying}
                    onClick={async () => {
                      setVerifying(exchange.id)
                      try { const result = await api.live.verify(exchange.id); setVerification(value => ({ ...value, [exchange.id]: result.message })) }
                      catch (error) { setVerification(value => ({ ...value, [exchange.id]: error instanceof Error ? error.message : 'Verification failed.' })) }
                      finally { setVerifying(null) }
                    }}>{verifying === exchange.id ? 'Checking…' : 'Verify account (read only)'}</Button>}
                  <Switch checked={exchange.connected} disabled aria-label={`${exchange.name} connection enabled`} />
                  {verification[exchange.id] && <p role="status" className="text-xs max-w-xs">{verification[exchange.id]}</p>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Key className="h-4 w-4" />
              Add Connection
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={async (e) => {
              e.preventDefault(); const form = e.currentTarget; const fields = new FormData(form)
              setConnecting(true); setConnectError(null)
              try {
                await api.exchanges.connect({ exchange_name: String(fields.get('exchange_name')),
                  api_key: String(fields.get('api_key')), api_secret: String(fields.get('api_secret')), is_testnet: environment === 'sandbox' })
                form.reset(); connections.refetch()
              } catch (error) { setConnectError(error instanceof Error ? error.message : 'Unable to save connection') }
              finally { setConnecting(false) }
            }}>
              <div className="space-y-2">
                <Label htmlFor="connection-environment">Environment</Label>
                <select id="connection-environment" className="w-full rounded-md border border-border bg-background p-2 text-sm"
                  value={environment} onChange={e => setEnvironment(e.target.value)} disabled={connecting}>
                  <option value="sandbox">Demo</option>
                  <option value="production">Production (verification only)</option>
                </select>
                {environment === 'production' && <p className="text-xs text-muted-foreground">Requires verified email and recent authenticator confirmation. Use a dedicated Binance futures key with IP restrictions; disable withdrawals and transfers.</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="exchange-id">Exchange</Label>
                <Input id="exchange-id" name="exchange_name" required placeholder="CCXT exchange id, e.g. binanceusdm" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="exchange-api-key">API Key</Label>
                <Input id="exchange-api-key" name="api_key" required type="password" placeholder="Enter API key" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="exchange-api-secret">API Secret</Label>
                <Input id="exchange-api-secret" name="api_secret" required type="password" placeholder="Enter API secret" />
              </div>
              <Button variant="gradient" className="w-full" disabled={connecting}>{connecting ? "Saving…" : "Save Connection"}</Button>
              {connectError && <p role="alert" className="text-destructive text-sm">{connectError}</p>}
              <p className="text-[11px] text-muted-foreground text-center">
                API credentials are encrypted at rest. Saving credentials does not enable live trading.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
