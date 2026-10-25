import { PageIntro } from '@/components/common/PageIntro'
import { useLocation } from 'react-router-dom'
import { StrategyCanvas } from '@/features/strategy-builder/StrategyCanvas'

export function StrategyBuilderPage() {
  const location = useLocation()
  return (
    <div className="space-y-4">
      <PageIntro eyebrow="WORKSPACE / STRATEGY STUDIO" title="Build your edge." description="Connect a signal to a decision. Define the action. Set the boundaries." />
      <StrategyCanvas key={location.key} />
    </div>
  )
}
