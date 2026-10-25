import { Bell, Circle, ChevronRight } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { GlobalSearch } from '@/components/layout/GlobalSearch'
import { useAppStore } from '@/store/useAppStore'
import { cn } from '@/utils/cn'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useState } from 'react'
import * as PopoverDialog from '@radix-ui/react-dialog'
import { Link, useLocation } from 'react-router-dom'
import { Brand } from '@/components/common/Brand'
import { redirectToLogin } from '@/lib/session'

interface TopNavbarProps {
  title?: string
}

export function TopNavbar({ title }: TopNavbarProps) {
  const { sidebarCollapsed, marketOpen, user, notifications } = useAppStore()
  const unreadCount = notifications.filter((n) => !n.read).length
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  const location = useLocation()
  const live = location.pathname === '/live-trading'
  return (
    <header
      className={cn(
        'workspace-topbar',
        sidebarCollapsed ? 'left-[72px]' : 'left-[228px]',
        'max-lg:left-0'
      )}
    >
      <div className="flex items-center gap-4"><h1 className="sr-only">{title}</h1>
        <Link to="/" className="lg:hidden" aria-label="AlgoFlow home"><Brand compact /></Link><span className="hidden lg:flex items-center gap-3 text-xs text-muted-foreground">Workspace <ChevronRight size={13} /><span className="text-foreground">{title}</span></span>
        <div role="status" className="flex items-center gap-2" aria-label={live ? 'Production disabled' : marketOpen ? 'Paper environment' : 'Feed disconnected'}>
          <Circle className={cn('h-2 w-2 fill-current', live ? 'text-warning' : marketOpen ? 'text-primary' : 'text-muted-foreground')} />
          <span className="text-xs text-muted-foreground hidden md:inline">
            {live ? 'Production disabled' : marketOpen ? 'Paper environment' : 'Feed disconnected'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <GlobalSearch />
        <Button variant="ghost" size="sm" disabled={signingOut} onClick={async () => {
          setSigningOut(true); setSignOutError('')
          try { await api.auth.logout(); useAppStore.getState().logout(); redirectToLogin() }
          catch { setSignOutError('Sign out failed. Try again.'); setSigningOut(false) }
        }}>{signingOut ? 'Signing out…' : 'Sign out'}</Button>
        {signOutError && <span role="alert" className="text-xs text-destructive">{signOutError}</span>}

        <PopoverDialog.Root><PopoverDialog.Trigger className="icon-control relative" aria-label={`Notifications, ${unreadCount} unread`}><Bell size={18} />{unreadCount > 0 && <span className="notification-dot" />}</PopoverDialog.Trigger><PopoverDialog.Portal><PopoverDialog.Overlay className="dialog-overlay" /><PopoverDialog.Content className="notification-panel"><PopoverDialog.Title className="font-semibold">Activity inbox</PopoverDialog.Title><PopoverDialog.Description className="text-sm text-muted-foreground mt-1">Workspace notifications</PopoverDialog.Description><div className="py-6 space-y-3">{notifications.length ? notifications.map(n => <p key={n.id} className="text-sm border-b border-border pb-3">{n.message}</p>) : <p className="text-sm text-muted-foreground">Notifications are not connected yet. View trading updates on the Paper trading page.</p>}</div><PopoverDialog.Close asChild><Button variant="outline" className="w-full">Close inbox</Button></PopoverDialog.Close></PopoverDialog.Content></PopoverDialog.Portal></PopoverDialog.Root>

        <div className="flex items-center gap-2 pl-2 border-l border-border">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="text-xs">
              {user.name.split(' ').map((n) => n[0]).join('')}
            </AvatarFallback>
          </Avatar>
          <div className="hidden lg:block">
            <p className="text-sm font-medium leading-none">{user.name}</p>
            <Badge variant="default" className="mt-1 text-[10px] px-1.5 py-0">
              {user.plan.toUpperCase()}
            </Badge>
          </div>
        </div>
      </div>
    </header>
  )
}
