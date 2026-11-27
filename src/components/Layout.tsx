import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  Bell,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../contexts/I18nContext'
import { useTheme } from '../contexts/ThemeContext'
import { useNotifications } from '../hooks/useNotifications'
import { cn, prevMonthKey } from '../lib/utils'
import type { TranslationKey } from '../lib/i18n'
import type { AppNotification } from '../types'
import { Logo } from './Logo'
import { NotificationsPanel } from './NotificationsPanel'
import { ReportModal } from './ReportModal'
import { TransactionModal } from './TransactionModal'
import { Avatar, Badge, Button } from './ui'

const NAV: { to: string; key: TranslationKey; icon: typeof LayoutDashboard }[] = [
  { to: '/dashboard', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/transactions', key: 'nav.transactions', icon: ArrowLeftRight },
  { to: '/analytics', key: 'nav.analytics', icon: ChartNoAxesCombined },
  { to: '/budget', key: 'nav.budget', icon: Wallet },
  { to: '/goals', key: 'nav.goals', icon: Target },
  { to: '/settings', key: 'nav.settings', icon: Settings },
]

export function Layout() {
  const { profile, signOut, updateProfile, isDemo, mode } = useAuth()
  const { t } = useI18n()
  const { resolved, setPref } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const notifications = useNotifications()

  const [profileOpen, setProfileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [quickAdd, setQuickAdd] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportMonth, setReportMonth] = useState(prevMonthKey())
  const [query, setQuery] = useState('')
  const [dismissed, setDismissed] = useState<string[]>([])
  const searchRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const dismissKey = profile ? `moneytrack.notifications.${profile.id}` : ''

  useEffect(() => {
    if (!dismissKey) return
    try {
      const raw = localStorage.getItem(dismissKey)
      setDismissed(raw ? (JSON.parse(raw) as string[]) : [])
    } catch {
      setDismissed([])
    }
  }, [dismissKey])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    if (!profileOpen) return
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [profileOpen])

  useEffect(() => {
    setProfileOpen(false)
    setNotifOpen(false)
    setQuery('')
  }, [location.pathname])

  const visibleNotifications = useMemo(
    () => notifications.filter((n) => !dismissed.includes(n.id)),
    [notifications, dismissed],
  )

  const saveDismissed = (ids: string[]) => {
    const merged = Array.from(new Set([...dismissed, ...ids]))
    setDismissed(merged)
    if (dismissKey) {
      try {
        localStorage.setItem(dismissKey, JSON.stringify(merged))
      } catch {
        /* ignore */
      }
    }
  }

  const handleNotificationAction = (item: AppNotification) => {
    saveDismissed([item.id])
    setNotifOpen(false)
    if (item.kind === 'report') {
      setReportMonth(prevMonthKey())
      setReportOpen(true)
      return
    }
    if (item.action === 'budget') navigate('/budget')
    else if (item.action === 'goals') navigate('/goals')
    else if (item.action === 'recurring') navigate('/transactions?tab=recurring')
    else navigate('/analytics')
  }

  const currentLabel = useMemo(() => {
    const match = NAV.find((n) => location.pathname.startsWith(n.to))
    return match ? t(match.key) : t('app.tagline')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, t])

  const toggleTheme = () => {
    const next = resolved === 'dark' ? 'light' : 'dark'
    setPref(next)
    void updateProfile({ theme: next }).catch(() => {})
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    navigate(query.trim() ? `/transactions?q=${encodeURIComponent(query.trim())}` : '/transactions')
    searchRef.current?.blur()
  }

  const budgetAlerts = visibleNotifications.filter((n) => n.tone === 'danger' || n.tone === 'warning').length

  return (
    <div className="app-canvas min-h-dvh">
      {/* Sidebar — desktop */}
      <aside className="pt-safe fixed inset-y-0 left-0 z-50 hidden w-[264px] flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-[76px] items-center px-5">
          <Link to="/dashboard" aria-label="MoneyTrack">
            <Logo />
          </Link>
        </div>

        <div className="px-3">
          <div className="mx-2 mb-3 flex items-center gap-2 rounded-xl border border-line bg-surface2/70 px-3 py-2.5">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span className="truncate text-[11px] font-medium text-muted">
              {isDemo ? t('dash.demoBanner').split(':')[0] : mode === 'supabase' ? t('auth.cloudBadge') : t('auth.localBadge')}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {NAV.map((item) => {
            const active = location.pathname.startsWith(item.to)
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'group relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200',
                  active
                    ? 'bg-brand-soft text-brand-strong dark:bg-brand/10 dark:text-emerald-300'
                    : 'text-muted hover:bg-surface2 hover:text-ink',
                )}
              >
                <span
                  className={cn(
                    'absolute left-0 h-5 w-[3px] rounded-r-full bg-brand transition-all',
                    active ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <Icon className={cn('size-[18px] transition', active ? 'text-brand' : 'text-muted group-hover:text-ink')} />
                {t(item.key)}
                {item.to === '/dashboard' && budgetAlerts > 0 && (
                  <span className="ml-auto size-1.5 rounded-full bg-rose-500" />
                )}
              </Link>
            )
          })}
        </nav>

        <div className="border-t border-line p-3">
          <div className="rounded-xl bg-surface2/70 p-3">
            <div className="flex items-center gap-2.5">
              <Avatar name={profile?.name ?? ''} src={profile?.avatarUrl} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{profile?.name}</p>
                <p className="truncate text-[11px] text-muted">{profile?.email}</p>
              </div>
              {isDemo && <Badge variant="warning">Demo</Badge>}
              <button
                onClick={handleLogout}
                className="rounded-lg p-2 text-muted transition hover:bg-surface hover:text-rose-500"
                title={t('common.logout')}
                aria-label={t('common.logout')}
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
          <p className="mt-2 px-1 text-[10px] text-muted/60">MoneyTrack © 2026 · {mode === 'supabase' ? 'Cloud' : 'Local'}</p>
        </div>
      </aside>

      {/* Main column */}
      <div className="lg:pl-[264px]">
        <header className="pt-safe sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-2 px-4 sm:px-6 lg:h-[76px] lg:px-8">
            <Link to="/dashboard" className="mr-1 lg:hidden" aria-label="MoneyTrack">
              <Logo compact />
            </Link>

            <div className="hidden min-w-0 lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">
                {t('app.name')}
              </p>
              <p className="truncate text-sm font-semibold text-ink">{currentLabel}</p>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <form onSubmit={handleSearch} className="relative hidden md:block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('common.search')}
                  aria-label={t('common.search')}
                  className="h-9 w-44 rounded-xl border border-line bg-surface pl-9 pr-14 text-xs text-ink outline-none transition placeholder:text-muted/70 focus:w-60 focus:border-brand/50 focus:ring-4 focus:ring-brand/10 xl:w-56 xl:focus:w-72"
                />
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line bg-surface2 px-1.5 py-0.5 text-[9px] font-medium text-muted">
                  ⌘K
                </kbd>
              </form>

              <button
                onClick={() => navigate('/transactions')}
                className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-surface2 hover:text-ink md:hidden"
                aria-label={t('common.search')}
              >
                <Search className="size-[18px]" />
              </button>

              <Button
                size="sm"
                icon={Plus}
                onClick={() => setQuickAdd(true)}
                className="hidden h-9 sm:inline-flex"
              >
                <span className="hidden lg:inline">{t('common.add')}</span>
              </Button>

              <button
                onClick={toggleTheme}
                className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-surface2 hover:text-ink"
                aria-label={t('set.theme')}
                title={t('set.theme')}
              >
                {resolved === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
              </button>

              <button
                onClick={() => setNotifOpen(true)}
                className="relative grid size-9 place-items-center rounded-xl text-muted transition hover:bg-surface2 hover:text-ink"
                aria-label={t('notif.title')}
              >
                <Bell className="size-[18px]" />
                {visibleNotifications.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 grid min-w-[15px] place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-[15px] text-white ring-2 ring-bg">
                    {visibleNotifications.length > 9 ? '9+' : visibleNotifications.length}
                  </span>
                )}
              </button>

              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setProfileOpen((v) => !v)}
                  className="ml-0.5 flex items-center gap-2 rounded-full transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  aria-label={t('set.profile')}
                >
                  <Avatar name={profile?.name ?? ''} src={profile?.avatarUrl} size={34} />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-11 w-[268px] animate-scale-in overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
                    <div className="flex items-center gap-3 border-b border-line px-4 py-4">
                      <Avatar name={profile?.name ?? ''} src={profile?.avatarUrl} size={40} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{profile?.name}</p>
                        <p className="truncate text-xs text-muted">{profile?.email}</p>
                      </div>
                    </div>
                    <div className="p-1.5">
                      <Link
                        to="/settings"
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-muted transition hover:bg-surface2 hover:text-ink"
                      >
                        <Settings className="size-4" />
                        {t('nav.settings')}
                      </Link>
                      <button
                        onClick={toggleTheme}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-muted transition hover:bg-surface2 hover:text-ink"
                      >
                        {resolved === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
                        {t('set.theme')}
                        <span className="ml-auto text-[10px] uppercase tracking-wide text-muted/70">
                          {resolved === 'dark' ? t('set.themeDark') : t('set.themeLight')}
                        </span>
                      </button>
                      <button
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-rose-500 transition hover:bg-rose-500/10"
                      >
                        <LogOut className="size-4" />
                        {t('common.logout')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 pb-24 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10 lg:pt-8">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-safe backdrop-blur-xl lg:hidden">
        <div className="grid h-[68px] grid-cols-6">
          {NAV.map((item) => {
            const active = location.pathname.startsWith(item.to)
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 text-[9px] font-semibold transition',
                  active ? 'text-brand' : 'text-muted',
                )}
              >
                <span className={cn('relative grid size-8 place-items-center rounded-lg', active && 'bg-brand-soft dark:bg-brand/10')}>
                  <Icon className="size-[18px]" />
                  {item.to === '/dashboard' && budgetAlerts > 0 && (
                    <span className="absolute right-1 top-1 size-1.5 rounded-full bg-rose-500" />
                  )}
                </span>
                {t(item.key)}
              </Link>
            )
          })}
        </div>
      </nav>

      <button
        onClick={() => setQuickAdd(true)}
        className="fixed bottom-[calc(86px+env(safe-area-inset-bottom,0px))] right-4 z-40 grid place-items-center rounded-full bg-brand text-white shadow-glow transition active:scale-95 lg:hidden"
        style={{ width: 52, height: 52 }}
        aria-label={t('common.add')}
      >
        <Plus className="size-6" />
      </button>

      <NotificationsPanel
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        items={visibleNotifications}
        onAction={handleNotificationAction}
        onMarkAll={() => saveDismissed(visibleNotifications.map((n) => n.id))}
      />

      <TransactionModal open={quickAdd} onClose={() => setQuickAdd(false)} />

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} initialMonth={reportMonth} />
    </div>
  )
}
