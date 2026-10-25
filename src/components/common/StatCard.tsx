import { cn } from '@/utils/cn'
interface StatCardProps {
  title: string; value: string; change?: string; changeType?: 'positive' | 'negative' | 'neutral'; icon?: React.ReactNode; className?: string; delay?: number
}
export function StatCard({ title, value, change, changeType = 'neutral', className }: StatCardProps) {
  const parts = value.match(/^(.*) ([A-Z]{2,8})$/)
  return <div className={cn('stat-cell', className)}><p className="stat-label">{title}</p><p className="stat-value">{parts ? <>{parts[1]} <span className="stat-unit">{parts[2]}</span></> : value}</p>{change && <p className={cn('stat-change', changeType === 'positive' ? 'text-success' : changeType === 'negative' ? 'text-destructive' : 'text-muted-foreground')}>{change}</p>}</div>
}
