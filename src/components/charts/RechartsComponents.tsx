import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useId } from 'react'
import { cn } from '@/utils/cn'

const tooltipStyle = {
  contentStyle: {
    backgroundColor: 'rgba(24, 30, 34, 0.98)',
    border: '1px solid rgba(148, 163, 184, 0.12)',
    borderRadius: '8px',
    fontSize: '12px',
  },
  labelStyle: { color: '#e8edf5' },
}

interface EquityChartProps {
  data: { date: string; value: number }[]
  className?: string
}

export function EquityChart({ data, className }: EquityChartProps) {
  const gradientId = useId()
  return (
    <div className={cn('w-full h-[270px] min-h-[240px]', className)}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7de4e5" stopOpacity={0.12} />
              <stop offset="100%" stopColor="#7de4e5" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.08)" />
          <XAxis dataKey="date" tickFormatter={value => /^\d{4}-\d{2}-\d{2}T/.test(String(value)) ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : String(value)} tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} width={70} />
          <Tooltip {...tooltipStyle} />
          <Area isAnimationActive={false} type="monotone" dataKey="value" stroke="#7de4e5" fill={`url(#${gradientId})`} strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function DrawdownChart({ data, className }: { data: { date: string; drawdown: number }[]; className?: string }) {
  return (
    <div className={cn('w-full h-full min-h-[200px]', className)}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fa8190" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#fa8190" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.08)" />
          <XAxis dataKey="date" tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} width={50} />
          <Tooltip {...tooltipStyle} />
          <Area isAnimationActive={false} type="monotone" dataKey="drawdown" stroke="#fa8190" fill="url(#ddGrad)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function MiniLineChart({ data, color = '#7de4e5' }: { data: { date: string; value: number }[]; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={60}>
      <LineChart data={data.slice(-14)}>
        <Line isAnimationActive={false} type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function DistributionPie({ data }: { data: { name: string; value: number; color: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie isAnimationActive={false} data={data} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip {...tooltipStyle} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function MonthlyReturnsChart({ data }: { data: { month: string; return: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.08)" />
        <XAxis dataKey="month" tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
        <Tooltip {...tooltipStyle} />
        <Bar isAnimationActive={false} dataKey="return" radius={[4, 4, 0, 0]}>
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.return >= 0 ? '#8bd6b5' : '#fa8190'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function DualAssetChart({ data }: { data: { date: string; btc: number; eth: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data.slice(-30)}>
        <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.08)" />
        <XAxis dataKey="date" tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis yAxisId="btc" tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
        <YAxis yAxisId="eth" orientation="right" tick={{ fill: '#9aa6ad', fontSize: 11 }} axisLine={false} tickLine={false} width={50} />
        <Tooltip {...tooltipStyle} />
        <Line isAnimationActive={false} yAxisId="btc" type="monotone" dataKey="btc" stroke="#f59e0b" strokeWidth={2} dot={false} name="BTC" />
        <Line isAnimationActive={false} yAxisId="eth" type="monotone" dataKey="eth" stroke="#b2c4cd" strokeWidth={2} dot={false} name="ETH" />
      </LineChart>
    </ResponsiveContainer>
  )
}
