import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { PageIntro } from '@/components/common/PageIntro'
import { Button } from '@/components/ui/button'
import { ArrowUpRight, Activity, Bot, DollarSign, TrendingDown, TrendingUp, Wallet, Workflow, ShieldCheck } from 'lucide-react'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { EquityChart } from '@/components/charts/RechartsComponents'
import { DashboardSkeleton } from '@/components/common/LoadingSkeleton'
import { formatCurrency, formatPercent } from '@/utils/formatters'
import { cn } from '@/utils/cn'
import { useApi } from '@/hooks/useApi'
import { api } from '@/lib/api'

function EmptyState({ message }: { message: string }) {
  return (
    <p className="text-sm text-muted-foreground text-center py-6">{message}</p>
  )
}

export function DashboardPage() {
  const { data: portfolio, loading: portfolioLoading, error: portfolioError } = useApi(() => api.portfolio.get())
  const { data: strategies, loading: strategiesLoading, error: strategiesError } = useApi(() => api.strategies.list())
  const { data: trades, loading: tradesLoading, error: tradesError } = useApi(() => api.paperTrading.getTrades())

  const { data: performance, loading: performanceLoading, error: performanceError } = useApi(() => api.portfolio.performance())
  const loading = portfolioLoading || strategiesLoading || tradesLoading

  if (loading) return <DashboardSkeleton />

  const stats = portfolio ?? null
  const equityData = performance?.equity_curve ?? []

  return (
    <div className="space-y-6">
      <PageIntro eyebrow="WORKSPACE / OVERVIEW" title="Your trading, in focus." description="A clear view of your strategies, paper performance and next move.">
        <Button asChild variant="outline"><Link to="/paper-trading">Paper accounts</Link></Button><Button asChild><Link to="/strategy-builder"><Workflow size={15} /> Create strategy <ArrowUpRight size={15} /></Link></Button>
      </PageIntro>
      <div className="execution-path"><div className="execution-step"><Workflow size={19} /><div><strong>Your strategy lifecycle</strong><small>From idea to informed decision</small></div></div>{[{to:'/strategy-builder',n:'01',title:'Build the logic',desc:'Compose your algorithm'},{to:'/paper-trading',n:'02',title:'Test with paper',desc:'Virtual funds. Real feedback.'},{to:'/portfolio',n:'03',title:'Review the results',desc:'Measure performance & risk'}].map(step => <Link key={step.n} to={step.to} className="execution-step"><span className="execution-number">{step.n}</span><div><strong>{step.title}</strong><small>{step.desc}</small></div><ArrowUpRight size={12} className="ml-auto text-muted-foreground" /></Link>)}</div>
      {(portfolioError || strategiesError || tradesError || performanceError) && <p role="alert" className="text-sm text-destructive">{portfolioError || strategiesError || tradesError || performanceError}</p>}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <StatCard
          title="Portfolio Value"
          value={stats ? formatCurrency(stats.total_value ?? 0) : '—'}
          change={stats ? formatPercent(stats.daily_pnl_percent ?? 0) : '—'}
          changeType={stats && (stats.daily_pnl_percent ?? 0) >= 0 ? 'positive' : 'negative'}
          icon={<Wallet className="h-5 w-5" />}
          delay={0}
        />
        <StatCard
          title="Daily P&L"
          value={stats ? formatCurrency(stats.daily_pnl ?? 0) : '—'}
          change={stats ? formatPercent(stats.daily_pnl_percent ?? 0) : '—'}
          changeType={stats && (stats.daily_pnl ?? 0) >= 0 ? 'positive' : 'negative'}
          icon={<DollarSign className="h-5 w-5" />}
          delay={0.1}
        />
        <StatCard
          title="Weekly P&L"
          value={stats?.weekly_pnl != null ? formatCurrency(stats.weekly_pnl) : '—'}
          change={stats?.weekly_pnl_percent != null ? formatPercent(stats.weekly_pnl_percent) : '—'}
          changeType={stats && (stats.weekly_pnl ?? 0) >= 0 ? 'positive' : 'negative'}
          icon={<TrendingUp className="h-5 w-5" />}
          delay={0.2}
        />
        <StatCard
          title="Strategies"
          value={strategies ? String(strategies.length) : '—'}
          change={strategies?.length ? `${strategies.length} total` : 'No strategies yet'}
          changeType="neutral"
          icon={<Bot className="h-5 w-5" />}
          delay={0.3}
        />
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 dashboard-equity">
          <CardHeader>
            <div className="panel-heading"><CardTitle className="text-base">Portfolio equity</CardTitle><span className="data-caption">REALIZED PAPER PERFORMANCE</span></div>
          </CardHeader>
          <CardContent>
            {performanceLoading ? <p role="status" className="chart-empty">Loading performance…</p> : performanceError ? <p className="chart-empty">Equity history is unavailable. Try again later.</p> : equityData.length > 1 ? (
              <EquityChart data={equityData} />
            ) : (
              <div className="chart-empty"><Activity size={25} /><p>Your equity story starts with your first paper account.</p><Link to="/paper-trading" className="empty-action">Start paper trading <ArrowUpRight size={14} /></Link></div>
            )}
          </CardContent>
        </Card>

        <div className="dashboard-rail space-y-5">
        <Card>
          <CardHeader>
            <div className="panel-heading"><CardTitle className="text-base">Strategy library</CardTitle><Workflow size={16} className="text-muted-foreground" /></div>
          </CardHeader>
          <CardContent className="space-y-3">
            {!strategies || strategies.length === 0 ? (
              <div className="py-8"><ShieldCheck size={27} className="text-muted-foreground mb-5" /><p className="text-sm mb-2">An idea is a good place to start.</p><p className="text-xs text-muted-foreground">Connect indicators and actions, or start from an editable template.</p><Link to="/strategy-builder" className="empty-action mt-3">Build a strategy <ArrowUpRight size={14} /></Link></div>
            ) : (
              strategies.slice(0, 5).map((s: any) => (
                <div key={s.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div>
                    <p className="text-sm font-medium">{s.name}</p>
                    <p className="text-xs text-muted-foreground">{s.description || 'No description'}</p>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {s.status ?? 'draft'}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      {performance && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap gap-3 items-center justify-between">
            <CardTitle className="text-base">Risk Summary</CardTitle>
            <div className="flex items-center gap-1 text-sm text-destructive">
              <TrendingDown className="h-4 w-4" />
              Drawdown: {performance.max_drawdown_pct == null ? '—' : `${performance.max_drawdown_pct.toFixed(2)}%`}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground text-xs">Win Rate</p>
                <p className="font-mono font-semibold">{performance.win_rate_pct == null ? '—' : `${performance.win_rate_pct}%`}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Sharpe Ratio</p>
                <p className="font-mono font-semibold">{performance.sharpe_ratio ?? '—'}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="panel-heading"><CardTitle className="text-base">Recent paper trades</CardTitle><Link to="/paper-trading" className="text-xs text-muted-foreground hover:text-primary">View accounts ↗</Link></div>
        </CardHeader>
        <CardContent>
          {!trades || trades.length === 0 ? (
            <EmptyState message="No trades yet. Start paper trading to see your history here." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pair</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.slice(0, 10).map((trade: any) => (
                  <TableRow key={trade.id}>
                    <TableCell className="font-medium">{trade.symbol}</TableCell>
                    <TableCell>
                      <Badge variant={trade.side === 'buy' ? 'success' : 'destructive'} className="text-[10px]">
                        {trade.side?.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">{trade.quantity}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(trade.price ?? 0)}</TableCell>
                    <TableCell className={cn('text-right font-mono', trade.pnl == null ? 'text-muted-foreground' : trade.pnl >= 0 ? 'text-success' : 'text-destructive')}>
                      {trade.pnl == null ? '—' : `${trade.pnl >= 0 ? '+' : ''}${formatCurrency(trade.pnl)}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>


    </div>
  )
}
