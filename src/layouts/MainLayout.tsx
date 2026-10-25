import { Outlet, useLocation } from 'react-router-dom'
import { MobileNav, Sidebar } from '@/components/layout/Sidebar'
import { TopNavbar } from '@/components/layout/TopNavbar'
import { useAppStore } from '@/store/useAppStore'
import { cn } from '@/utils/cn'
import { useRealtime } from '@/hooks/useRealtime'

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/strategy-builder': 'Strategy Builder',
  '/paper-trading': 'Paper Trading',
  '/live-trading': 'Live Trading',
  '/sentiment': 'Sentiment Analysis',
  '/portfolio': 'Portfolio',
  '/settings': 'Settings',
}

export function MainLayout() {
  useRealtime()
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed)
  const location = useLocation()
  const title = pageTitles[location.pathname]

  return (
    <div className="min-h-screen">
      <a href="#workspace-content" className="skip-link">Skip to content</a>
      <Sidebar />
      <TopNavbar title={title} />
      <main id="workspace-content" tabIndex={-1}
        className={cn(
          'workspace-main',
          sidebarCollapsed ? 'lg:ml-[72px]' : 'lg:ml-[228px]'
        )}
      >
        <div key={location.pathname} className="route-content" data-route={location.pathname.slice(1)}><Outlet /></div>
      </main>
      <MobileNav />
    </div>
  )
}
