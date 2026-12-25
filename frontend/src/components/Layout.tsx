import React, { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Server, Plus, Rocket, Globe2, FolderOpen, UserCircle2,
  ShieldCheck, LogOut, Menu, X, Activity, Languages, Send, ChevronRight, Sparkles
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useLanguage, useTranslation } from '../lib/languages'
import { $get } from '../lib/api'
import { Logo } from './Logo'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/servers', label: 'Servers', icon: Server },
  { to: '/create', label: 'Create Server', icon: Plus },
  { to: '/deployments', label: 'Deployments', icon: Rocket },
  { to: '/domains', label: 'Domains', icon: Globe2 },
  { to: '/files', label: 'File Manager', icon: FolderOpen },
  { to: '/account', label: 'Account Settings', icon: UserCircle2 },
]

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/servers': 'Servers',
  '/create': 'Create Server',
  '/deployments': 'Deployments',
  '/domains': 'Domains',
  '/account': 'Account Settings',
  '/admin': 'Admin',
}

export default function Layout() {
  const { user, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const { language, setLanguage } = useLanguage()
  const { t, dir } = useTranslation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [tgUrl, setTgUrl] = useState('https://t.me/Body_beh1')

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen])

  useEffect(() => {
    let alive = true
    $get<any>('/admin/public/settings')
      .then(s => {
        if (alive && s?.telegram_direct_url) setTgUrl(s.telegram_direct_url)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const doLogout = async () => {
    await logout()
    toast.push('Logged out', 'success')
    navigate('/login')
  }

  const toggleLanguage = () => setLanguage(language === 'en' ? 'ar' : 'en')

  const pageTitleKey = useMemo(() => {
    if (location.pathname.startsWith('/servers/')) return 'Servers'
    return PAGE_TITLES[location.pathname] || 'Dashboard'
  }, [location.pathname])

  const links = (
    <>
      <div className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-bodi-dim">
        {t('Navigation')}
      </div>
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/dashboard'}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
          }
        >
          {({ isActive }) => (
            <>
              <Icon size={17} className={isActive ? 'text-bodi-accent2' : 'text-bodi-muted'} />
              <span className="flex-1 truncate">{t(label)}</span>
              {isActive && <ChevronRight size={14} className="text-bodi-accent2/80 rtl-flip" />}
            </>
          )}
        </NavLink>
      ))}
      {user?.role === 'admin' && (
        <>
          <div className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase tracking-[0.22em] text-bodi-dim">
            {t('Administration')}
          </div>
          <NavLink
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}
          >
            {({ isActive }) => (
              <>
                <ShieldCheck size={17} className={isActive ? 'text-bodi-accent2' : 'text-bodi-muted'} />
                <span className="flex-1 truncate">{t('Admin Dashboard')}</span>
                {isActive && <ChevronRight size={14} className="text-bodi-accent2/80 rtl-flip" />}
              </>
            )}
          </NavLink>
        </>
      )}
    </>
  )

  return (
    <div className="flex min-h-screen bg-bodi-bg" dir={dir}>
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 start-0 z-50 flex w-[272px] max-w-[84vw] flex-col border-e border-white/[0.06] bg-[linear-gradient(180deg,#0b0b10_0%,#07070a_100%)] transition-transform duration-300 ease-premium lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:shadow-[24px_0_60px_-40px_rgba(0,0,0,0.9)] ${
          mobileOpen ? 'translate-x-0' : dir === 'rtl' ? 'translate-x-full' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/[0.06] px-4">
          <NavLink to="/dashboard" className="min-w-0" onClick={() => setMobileOpen(false)}>
            <Logo size={36} />
          </NavLink>
          <button
            className="btn-ghost h-9 w-9 !p-0 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label={t('Close menu')}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">{links}</nav>

        <div className="space-y-3 border-t border-white/[0.06] p-3">
          <a
            href={tgUrl}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-xs text-bodi-muted transition hover:border-bodi-accent/35 hover:bg-bodi-accent/[0.07] hover:text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-bodi-accent2 transition group-hover:border-bodi-accent/30">
              <Send size={14} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-white/90">{t('Contact Administrator')}</span>
              <span className="block text-[10px] text-bodi-dim">{t('Telegram support')}</span>
            </span>
          </a>

          <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-bodi-accent/25 bg-gradient-to-b from-bodi-accent/20 to-bodi-accent/[0.04] text-sm font-bold text-bodi-accent2">
              {(user?.username || '?')[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-medium text-white">{user?.username}</div>
              <div className="text-[10px] capitalize text-bodi-muted">{t(user?.role === 'admin' ? 'Role admin' : 'Role user')}</div>
            </div>
            <button
              onClick={doLogout}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-bodi-accent/15 hover:text-bodi-accent2"
              title={t('Logout')}
              aria-label={t('Logout')}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 min-w-0 items-center gap-2 border-b border-white/[0.06] bg-[#07070a]/80 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          <button
            className="btn-ghost h-10 w-10 !p-0 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label={t('Open menu')}
          >
            <Menu size={21} />
          </button>

          <div className="hidden min-w-0 flex-col lg:flex">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-bodi-dim">
              <span>{t('Control Panel')}</span>
              <ChevronRight size={11} className="rtl-flip" />
              <span className="text-bodi-muted">{t(pageTitleKey)}</span>
            </div>
            <div className="truncate text-sm font-semibold text-white">{t(pageTitleKey)}</div>
          </div>

          <div className="flex min-w-0 items-center gap-1.5 lg:hidden">
            <Sparkles size={14} className="shrink-0 text-bodi-accent2" />
            <span className="truncate text-sm font-semibold text-white">{t(pageTitleKey)}</span>
          </div>

          <div className="flex-1" />

          <div className="hidden items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-3 py-1.5 text-[11px] text-emerald-200/90 md:flex">
            <Activity size={13} className="text-emerald-300" />
            {t('System operational')}
          </div>

          <button
            onClick={toggleLanguage}
            className="btn-secondary !min-h-[36px] shrink-0 px-2.5 text-xs"
            title={t('Switch language')}
            aria-label={t('Switch language')}
          >
            <Languages size={15} />
            <span className="hidden sm:inline">{language === 'en' ? 'العربية' : 'English'}</span>
          </button>

          <div className="hidden items-center gap-2.5 sm:flex">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-xs font-bold text-bodi-silver">
              {(user?.username || '?')[0].toUpperCase()}
            </div>
            <div className="hidden leading-tight xl:block">
              <div className="max-w-[130px] truncate text-sm font-medium text-white">{user?.username}</div>
              <div className="text-[10px] capitalize text-bodi-muted">{t(user?.role === 'admin' ? 'Role admin' : 'Role user')}</div>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden">
          <div key={location.pathname} className="page-enter mx-auto w-full max-w-[1600px] overflow-x-hidden p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
