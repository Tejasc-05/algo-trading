import type { ReactNode } from 'react'
export function PageIntro({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: ReactNode }) {
  return <div className="page-intro"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p className="text-sm text-muted-foreground mt-2 max-w-2xl">{description}</p></div>{children && <div className="page-actions">{children}</div>}</div>
}
