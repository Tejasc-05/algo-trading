import { Activity, BarChart3, ChevronLeft, LayoutDashboard, Newspaper, Settings, Workflow, Zap, MoreHorizontal, X, ArrowUpRight } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import { cn } from '@/utils/cn'
import { useAppStore } from '@/store/useAppStore'
import { useApi } from '@/hooks/useApi'
import { api } from '@/lib/api'
import { Brand } from '@/components/common/Brand'

const navItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Overview', short: 'Overview' },
  { to: '/strategy-builder', icon: Workflow, label: 'Strategy builder', short: 'Build' },
  { to: '/paper-trading', icon: Activity, label: 'Paper trading', short: 'Paper' },
  { to: '/live-trading', icon: Zap, label: 'Live trading', short: 'Live' },
  { to: '/sentiment', icon: Newspaper, label: 'Market sentiment', short: 'Sentiment' },
  { to: '/portfolio', icon: BarChart3, label: 'Portfolio analytics', short: 'Portfolio' },
  { to: '/settings', icon: Settings, label: 'Settings', short: 'Settings' },
]
export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useAppStore()
  const usage = useApi(() => api.paperTrading.getUsage())
  return <aside className={cn('workspace-sidebar', sidebarCollapsed && 'is-collapsed')}>
    <Link to="/" className="sidebar-brand" aria-label="AlgoFlow home"><Brand compact={sidebarCollapsed} /></Link>
    {!sidebarCollapsed && <div className="workspace-switch"><span className="workspace-avatar">P</span><div><strong>Personal workspace</strong><span>Trading environment</span></div></div>}
    <nav aria-label="Main navigation" className="sidebar-links">
      {navItems.map((item, i) => <div key={item.to}>
        {!sidebarCollapsed && (i === 0 || i === 4) && <p className="nav-group">{i === 0 ? 'WORKSPACE' : 'INTELLIGENCE'}</p>}
        <NavLink to={item.to} aria-label={item.label} title={sidebarCollapsed ? item.label : undefined} className={({ isActive }) => cn('sidebar-link', isActive && 'active')}>
          <item.icon aria-hidden="true" size={18} />{!sidebarCollapsed && <><span>{item.label}</span>{item.to === '/live-trading' && <span className="nav-mini">BETA</span>}</>}
        </NavLink>
      </div>)}
    </nav>
    <div className="sidebar-bottom">
      {!sidebarCollapsed && <div className="sandbox-note"><Activity size={17} className="text-primary" /><p><strong>Build. Test. Refine.</strong><span>{usage.error ? 'Paper status unavailable' : usage.data ? `${usage.data.active_bots} active paper bots` : 'Checking paper environment…'}</span></p><Link to="/paper-trading" aria-label="Open paper trading"><ArrowUpRight size={17} /></Link></div>}
      <button onClick={toggleSidebar} className="collapse-button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}><ChevronLeft size={16} className={cn(sidebarCollapsed && 'rotate-180')} />{!sidebarCollapsed && <span>Collapse sidebar</span>}</button>
      {!sidebarCollapsed && <p className="sidebar-version">ALGOFLOW <span>WORKSPACE / 01</span></p>}
    </div>
  </aside>
}
export function MobileNav() {
  const [open, setOpen] = useState(false)
  return <>
    <nav aria-label="Mobile navigation" className="mobile-nav">
      {navItems.slice(0, 4).map(item => <NavLink key={item.to} to={item.to} className={({ isActive }) => cn('mobile-nav-link', isActive && 'active')}><item.icon size={19} aria-hidden="true" /><span>{item.short}</span></NavLink>)}
      <Dialog.Root open={open} onOpenChange={setOpen}><Dialog.Trigger className={cn('mobile-nav-link', navItems.slice(4).some(item => item.to === window.location.pathname) && 'active')}><MoreHorizontal size={20} /><span>More</span></Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="mobile-menu"><div className="flex items-center justify-between"><Dialog.Title className="font-semibold">Your workspace</Dialog.Title><Dialog.Close aria-label="Close navigation" className="icon-control"><X size={20} /></Dialog.Close></div><Dialog.Description className="text-sm text-muted-foreground mb-4">Navigate AlgoFlow</Dialog.Description>{navItems.map(item => <NavLink onClick={() => setOpen(false)} key={item.to} to={item.to} className={({ isActive }) => cn('sidebar-link', isActive && 'active')}><item.icon size={18} />{item.label}</NavLink>)}</Dialog.Content></Dialog.Portal></Dialog.Root>
    </nav>
  </>
}
