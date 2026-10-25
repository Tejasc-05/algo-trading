import { cn } from '@/utils/cn'

export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  return <span className={cn('brand inline-flex items-center gap-2.5', className)}>
    <svg aria-hidden="true" width="31" height="31" viewBox="0 0 32 32" fill="none"><path d="M3 23 11 7h8l-8 16H3Zm13 2 8-16h5l-8 16h-5Z" fill="currentColor" /><path d="m14 16 5 0" stroke="var(--color-background)" strokeWidth="2" /></svg>
    {!compact && <span className="brand-word">Algo<span className="text-primary">Flow</span><span className="brand-period">.</span></span>}
  </span>
}
