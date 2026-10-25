import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Brain,
  GitBranch,
  GripVertical,
  ShieldAlert,
  Target,
  TrendingUp,
} from 'lucide-react'
import { cn } from '@/utils/cn'
import { paletteItems } from '@/features/strategy-builder/nodes/StrategyNodes'

const iconMap: Record<string, React.ElementType> = {
  rsi: Activity,
  macd: TrendingUp,
  movingAverage: TrendingUp,
  sentiment: Brain,
  condition: GitBranch,
  buy: ArrowUpCircle,
  sell: ArrowDownCircle,
  stopLoss: ShieldAlert,
  takeProfit: Target,
  openLong: ArrowUpCircle,
  openShort: ArrowDownCircle,
  closePosition: ShieldAlert,
}

const colorMap: Record<string, string> = {
  rsi: 'text-primary',
  macd: 'text-primary',
  movingAverage: 'text-primary',
  sentiment: 'text-primary',
  condition: 'text-warning',
  buy: 'text-success',
  sell: 'text-destructive',
  stopLoss: 'text-warning',
  takeProfit: 'text-primary',
  openLong: 'text-success',
  openShort: 'text-destructive',
  closePosition: 'text-warning',
}

interface NodePaletteProps {
  onAdd: (nodeType: string, label: string, params: Record<string, string | number>) => void
  disabled?: boolean
  onDragStart: (event: React.DragEvent, nodeType: string, label: string, params: Record<string, string | number>) => void
}

export function NodePalette({ onDragStart, onAdd, disabled }: NodePaletteProps) {
  return (
    <div className="builder-library">
      <div className="p-4 border-b border-border">
        <h3 className="text-sm font-semibold">Node Library</h3>
        <p className="text-xs text-muted-foreground mt-1">Click to add, or drag to place</p>
      </div>
      <div className="p-3 space-y-2">
        {paletteItems.map((item) => {
          const Icon = iconMap[item.type]
          return (
            <button
              type="button"
              disabled={disabled}
              aria-label={`Add ${item.label} node`}
              onClick={() => onAdd(item.type, item.label, { ...item.params })}
              key={item.type}
              draggable={!disabled}
              onDragStart={(e) => onDragStart(e, item.type, item.label, { ...item.params })}
              className={cn(
                'flex items-center gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2.5',
                'cursor-grab active:cursor-grabbing hover:bg-secondary/60 hover:border-primary/20 transition-all'
              )}
            >
              <GripVertical className="h-3 w-3 text-muted-foreground shrink-0" />
              <Icon className={cn('h-4 w-4 shrink-0', colorMap[item.type])} />
              <span className="text-xs font-medium">{item.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
