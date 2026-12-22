import { PageIntro } from '@/components/common/PageIntro'
import { motion } from 'framer-motion'
import { Award, BarChart3, Percent, TrendingDown } from 'lucide-react'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  EquityChart,
} from '@/components/charts/RechartsComponents'
import { useApi } from '@/hooks/useApi'
import { api } from '@/lib/api'

function EmptyState({ message }: { message: string }) {
  return <p className="text-sm text-muted-foreground text-center py-10">{message}</p>
}

export function PortfolioPage() {
  const { data: portfolio, loading, error } = useApi(() => api.portfolio.get())
  const { data: performance, loading: perfLoading, error: performanceError } = useApi(() => api.portfolio.performance())

  const stats = portfolio ? { ...portfolio, win_rate: performance?.win_rate_pct,
    sharpe_ratio: performance?.sharpe_ratio, max_drawdown: performance?.max_drawdown_pct } : null
  const equityData = performance?.equity_curve ?? []

  return (
    <div className="space-y-6 portfolio-screen">
      {(error || performanceError) && <p role="alert" className="text-sm text-destructive">{error || performanceError}</p>}
      <PageIntro eyebrow="INTELLIGENCE / PERFORMANCE" title="Know your performance." description="The returns you earned. The risk you took. Your paper portfolio, in perspective."><span className="outline-label">PAPER PORTFOLIO</span></PageIntro>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Win Rate"
          value={stats?.win_rate != null ? `${stats.win_rate.toFixed(2)}%` : '—'}
          change={stats?.win_rate != null ? 'Based on your trades' : 'No data yet'}
          changeType="neutral"
          icon={<Percent className="h-5 w-5" />}
        />
        <StatCard
          title="Sharpe Ratio"
          value={stats?.sharpe_ratio != null ? stats.sharpe_ratio.toFixed(2) : '—'}
          change={stats?.sharpe_ratio == null ? 'Not reported' : 'Risk-adjusted return'}
          changeType={stats?.sharpe_ratio == null ? 'neutral' : stats.sharpe_ratio >= 0 ? 'positive' : 'negative'}
          icon={<Award className="h-5 w-5" />}
          delay={0.1}
        />
        <StatCard
          title="Max Drawdown"
          value={stats?.max_drawdown != null ? `${stats.max_drawdown.toFixed(2)}%` : '—'}
          change={stats?.max_drawdown != null ? 'Historical peak-to-trough' : 'No data yet'}
          changeType="neutral"
          icon={<TrendingDown className="h-5 w-5" />}
          delay={0.2}
        />
        <StatCard
          title="Total Return"
          value={stats?.total_return_pct != null ? `${stats.total_return_pct > 0 ? '+' : ''}${stats.total_return_pct.toFixed(2)}%` : '—'}
          change="All-time"
          changeType={stats?.total_return_pct == null ? 'neutral' : stats.total_return_pct >= 0 ? 'positive' : 'negative'}
          icon={<BarChart3 className="h-5 w-5" />}
          delay={0.3}
        />
      </div>

      <Card className="portfolio-equity">
        <CardHeader>
          <CardTitle className="text-base">Realized equity curve</CardTitle>
        </CardHeader>
        <CardContent>
          {loading || perfLoading ? (
            <div className="h-[300px] flex items-center justify-center text-muted-foreground text-sm">Loading…</div>
          ) : performanceError ? (
            <EmptyState message="Equity history is unavailable. Try again later." />
          ) : equityData.length > 1 ? (
            <EquityChart data={equityData} className="min-h-[300px]" />
          ) : (
            <EmptyState message="No equity data yet. Start paper trading to build your equity curve." />
          )}
        </CardContent>
      </Card>

      <div className="portfolio-details grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Monthly Returns</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState message="Monthly return reporting is not available yet." />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Risk Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            {stats ? (
              <div className="space-y-4">
                {[
                  { label: 'Win Rate', value: stats.win_rate != null ? `${stats.win_rate.toFixed(2)}%` : '—', desc: 'Profitable trades / total trades' },
                  { label: 'Sharpe Ratio', value: stats.sharpe_ratio ?? '—', desc: 'Risk-adjusted return' },
                  { label: 'Max Drawdown', value: stats.max_drawdown != null ? `${stats.max_drawdown.toFixed(2)}%` : '—', desc: 'Largest peak-to-trough drop' },
                  { label: 'Total Return', value: stats.total_return_pct != null ? `${stats.total_return_pct.toFixed(2)}%` : '—', desc: 'All-time return' },
                ].map((metric, i) => (
                  <motion.div
                    key={metric.label}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center justify-between py-3 border-b border-border last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium">{metric.label}</p>
                      <p className="text-xs text-muted-foreground">{metric.desc}</p>
                    </div>
                    <span className="text-sm font-mono font-semibold text-primary">{String(metric.value)}</span>
                  </motion.div>
                ))}
              </div>
            ) : (
              <EmptyState message="No risk metrics available yet. Make some trades to see analytics." />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
