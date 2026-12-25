import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowLeft, Languages, Menu, X, Cpu, TerminalSquare, FolderOpen, KeyRound,
  Rocket, Activity, ShieldCheck, Lock, Globe2, Layers, Zap, Server, Check, Send, Sparkles, Gauge
} from 'lucide-react'
import { Logo, LogoMark } from '../components/Logo'
import { Reveal } from '../components/ui'
import { useAuth } from '../lib/auth'
import { useLanguage, useTranslation } from '../lib/languages'

const FEATURES = [
  { icon: Layers, title: 'Isolated Runtimes', desc: 'Every project runs in its own sandboxed workspace with dedicated CPU, RAM and disk limits.' },
  { icon: TerminalSquare, title: 'Live Web Terminal', desc: 'A real shell in your browser over WebSocket. Run commands, inspect output and manage processes.' },
  { icon: FolderOpen, title: 'File Manager', desc: 'Browse, edit, upload and archive project files with drag & drop and an integrated editor.' },
  { icon: KeyRound, title: 'Environment Secrets', desc: 'Store secrets safely, masked in responses and never written to logs.' },
  { icon: Rocket, title: 'Public Deployments', desc: 'Publish your app to a public URL with one click and attach custom domains.' },
  { icon: Activity, title: 'Resource Monitor', desc: 'Live CPU, memory and disk metrics with clear visual history.' },
]

const STEPS = [
  { n: '01', title: 'Create a server', desc: 'Pick a runtime and name your project. A starter workspace is scaffolded for you.' },
  { n: '02', title: 'Build & configure', desc: 'Edit files, install packages, add environment secrets and tune startup commands.' },
  { n: '03', title: 'Start, deploy & share', desc: 'Start the process, publish to a public URL and connect your custom domain.' },
]

const SECURITY = [
  { icon: Layers, title: 'Isolated by default', desc: 'Each project runs in its own directory and process scope with resource quotas.' },
  { icon: Lock, title: 'Password-only access', desc: 'No usernames to remember. Sessions are stored securely and can be revoked.' },
  { icon: KeyRound, title: 'Secrets stay secret', desc: 'Environment secrets are masked in API responses and never written to logs.' },
  { icon: ShieldCheck, title: 'Administrator control', desc: 'Role-based access and backend-enforced authorization on every admin action.' },
]

export default function Landing() {
  const { t, language, setLanguage, dir } = useTranslation()
  const { user } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'ar' : 'en')
    setLangOpen(false)
  }

  const navLinks = [
    { href: '#features', label: t('Features') },
    { href: '#platform', label: t('Platform') },
    { href: '#steps', label: t('Get started') },
    { href: '#security', label: t('Security & Trust') },
  ]

  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight

  return (
    <div dir={dir} className="landing-bg relative min-h-screen overflow-x-hidden text-white">
      {/* ============ Header ============ */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled || mobileOpen
            ? 'border-b border-white/[0.07] bg-[#060609]/85 backdrop-blur-xl'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
          <a href="#top" className="shrink-0" aria-label="BODI HOSTING">
            <Logo size={38} />
          </a>

          <nav className="mx-auto hidden items-center gap-1 lg:flex">
            {navLinks.map(l => (
              <a
                key={l.href}
                href={l.href}
                className="rounded-lg px-3.5 py-2 text-sm text-bodi-muted transition-colors hover:bg-white/[0.04] hover:text-white"
              >
                {l.label}
              </a>
            ))}
          </nav>

          <div className="ms-auto flex items-center gap-2 lg:ms-0">
            <div className="relative">
              <button
                onClick={() => setLangOpen(v => !v)}
                className="btn-ghost !min-h-[38px] px-2.5 text-xs"
                aria-label={t('Switch language')}
              >
                <Languages size={16} />
                <span className="hidden sm:inline">{language === 'en' ? 'العربية' : 'English'}</span>
              </button>
              {langOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setLangOpen(false)} />
                  <div className="absolute end-0 top-full z-50 mt-2 w-40 animate-fade overflow-hidden rounded-xl border border-white/10 bg-[#0d0d13] p-1 shadow-2xl">
                    {([
                      { code: 'en', label: 'English' },
                      { code: 'ar', label: 'العربية' },
                    ] as const).map(l => (
                      <button
                        key={l.code}
                        onClick={() => { setLanguage(l.code); setLangOpen(false) }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                          language === l.code ? 'bg-bodi-accent/15 text-white' : 'text-bodi-muted hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        {l.label}
                        {language === l.code && <Check size={14} className="text-bodi-accent2" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <Link to={user ? '/dashboard' : '/login'} className="btn-primary hidden !min-h-[38px] px-3.5 text-xs sm:inline-flex">
              {user ? t('Open Dashboard') : t('Sign in')}
              <Arrow size={14} />
            </Link>

            <button
              className="btn-ghost h-10 w-10 !p-0 lg:hidden"
              onClick={() => setMobileOpen(v => !v)}
              aria-label={mobileOpen ? t('Close menu') : t('Open menu')}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>

        {/* Mobile nav */}
        <div
          className={`overflow-hidden border-t border-white/[0.06] bg-[#060609]/95 backdrop-blur-xl transition-all duration-300 lg:hidden ${
            mobileOpen ? 'max-h-[420px] opacity-100' : 'max-h-0 border-transparent opacity-0'
          }`}
        >
          <div className="space-y-1 px-4 py-4">
            {navLinks.map(l => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl px-3 py-2.5 text-sm text-bodi-muted transition hover:bg-white/[0.04] hover:text-white"
              >
                {l.label}
              </a>
            ))}
            <Link
              to={user ? '/dashboard' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="btn-primary mt-3 w-full sm:hidden"
            >
              {user ? t('Open Dashboard') : t('Sign in')}
              <Arrow size={15} />
            </Link>
          </div>
        </div>
      </header>

      <main id="top">
        {/* ============ Hero ============ */}
        <section className="relative overflow-hidden pb-16 pt-28 sm:pb-24 sm:pt-36 lg:pt-44">
          <div className="glow-orb -top-32 left-1/2 h-[560px] w-[560px] -translate-x-1/2 opacity-70 sm:h-[720px] sm:w-[720px]" />
          <div className="glow-orb glow-orb-silver -right-40 top-40 hidden h-[420px] w-[420px] lg:block" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-14 lg:grid-cols-[1.04fr_0.96fr] lg:gap-10">
              {/* Copy */}
              <div className="text-center lg:text-start">
                <div className="animate-fade-up">
                  <span className="inline-flex items-center gap-2 rounded-full border border-bodi-accent/25 bg-bodi-accent/[0.07] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-200/90">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bodi-accent opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-bodi-accent" />
                    </span>
                    {t('Premium cloud hosting')}
                  </span>
                </div>

                <h1 className="mt-6 font-display text-[2.35rem] font-extrabold leading-[1.05] tracking-[-0.035em] rtl:leading-[1.22] sm:text-5xl lg:text-[3.6rem] xl:text-[4.15rem]" style={{ animation: 'fade-up .65s cubic-bezier(.2,.7,.2,1) .05s both' }}>
                  <span className="text-metal block">{t('Powerful Hosting.')}</span>
                  <span className="text-accent-gradient mt-1 block drop-shadow-[0_0_28px_rgba(255,45,63,0.22)]">{t('Simple Control.')}</span>
                </h1>

                <p className="mx-auto mt-5 max-w-xl text-base font-medium text-white/90 sm:text-lg lg:mx-0" style={{ animation: 'fade-up .65s cubic-bezier(.2,.7,.2,1) .14s both' }}>
                  {t('Your Projects, Your Infrastructure.')}
                </p>
                <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-bodi-silver/85 sm:text-[15px] lg:mx-0" style={{ animation: 'fade-up .65s cubic-bezier(.2,.7,.2,1) .18s both' }}>
                  {language === 'en'
                    ? 'BODI HOSTING — Powerful Hosting. Simple Control. Your Projects, Your Infrastructure.'
                    : t('The complete platform to manage and host your projects with ease and full control.')}
                </p>

                {/* Always show the brand promise in both languages */}
                <p
                  dir={language === 'ar' ? 'ltr' : 'rtl'}
                  className="mx-auto mt-3 max-w-xl text-sm text-bodi-muted lg:mx-0"
                  style={{ fontFamily: language === 'ar' ? undefined : "'Segoe UI', Tahoma, system-ui, sans-serif", animation: 'fade-up .65s cubic-bezier(.2,.7,.2,1) .22s both' }}
                >
                  {language === 'ar'
                    ? 'BODI HOSTING — Powerful Hosting. Simple Control. Your Projects, Your Infrastructure.'
                    : 'منصتك المتكاملة لإدارة واستضافة مشاريعك بكل سهولة وتحكم.'}
                </p>

                <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start" style={{ animation: 'fade-up .65s cubic-bezier(.2,.7,.2,1) .26s both' }}>
                  <Link to={user ? '/dashboard' : '/login'} className="btn-primary group w-full !min-h-[48px] px-6 text-[15px] sm:w-auto">
                    {user ? t('Open Dashboard') : t('Launch Control Panel')}
                    <Arrow size={17} className="transition-transform duration-300 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                  </Link>
                  <a href="#features" className="btn-secondary w-full !min-h-[48px] px-5 text-[15px] sm:w-auto">
                    {t('Explore Features')}
                  </a>
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-2 lg:justify-start" style={{ animation: 'fade-up .65s cubic-bezier(.2,.7,.2,1) .32s both' }}>
                  {[
                    { icon: Layers, label: t('Isolated runtimes') },
                    { icon: TerminalSquare, label: t('Live terminal') },
                    { icon: FolderOpen, label: t('File manager') },
                    { icon: Globe2, label: t('Custom domains') },
                  ].map(({ icon: Icon, label }) => (
                    <span key={label} className="chip">
                      <Icon size={13} className="text-bodi-accent2" />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Hero visual */}
              <div className="relative mx-auto w-full max-w-[540px]" style={{ animation: 'fade-up .8s cubic-bezier(.2,.7,.2,1) .2s both' }}>
                <div className="relative aspect-square w-full max-w-[480px] mx-auto">
                  {/* orbit rings */}
                  <div className="absolute inset-[7%] rounded-full border border-white/[0.06]" />
                  <div className="absolute inset-[19%] rounded-full border border-dashed border-white/[0.08] animate-spin-slow" />
                  <div className="absolute inset-[32%] rounded-full border border-bodi-accent/15" />
                  <div className="absolute inset-[15%] rounded-full bg-[radial-gradient(circle,rgba(255,45,63,0.16),transparent_65%)] animate-pulse-glow" />

                  {/* center logo */}
                  <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
                    <div className="scale-[0.72] rounded-[2rem] border border-white/10 bg-white/[0.03] p-2.5 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9),0_0_80px_-20px_rgba(255,45,63,0.4)] backdrop-blur-sm sm:scale-90 lg:scale-100">
                      <LogoMark size={188} animated fast />
                    </div>
                  </div>

                  {/* Floating card: CPU */}
                  <div className="absolute start-0 top-[9%] z-20 animate-float rounded-2xl border border-white/10 bg-[#0d0d13]/90 p-3 shadow-2xl backdrop-blur-md sm:p-3.5" style={{ animationDelay: '0s' }}>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-bodi-accent/25 bg-bodi-accent/10 text-bodi-accent2">
                        <Cpu size={15} />
                      </span>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-bodi-muted">CPU</div>
                        <div className="font-mono text-sm font-semibold text-white">24%</div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex h-5 items-end gap-1">
                      {[35, 55, 40, 70, 48, 82, 60, 72, 52, 90, 66, 78].map((h, i) => (
                        <span key={i} className="w-1.5 rounded-sm bg-gradient-to-t from-bodi-accent/30 to-bodi-accent" style={{ height: `${h}%` }} />
                      ))}
                    </div>
                  </div>

                  {/* Floating card: deployment */}
                  <div className="absolute end-0 top-[17%] z-20 hidden animate-float rounded-2xl border border-white/10 bg-[#0d0d13]/90 px-3.5 py-3 shadow-2xl backdrop-blur-md sm:block" style={{ animationDelay: '1.2s' }}>
                    <div className="flex items-center gap-2">
                      <span className="status-dot status-running" />
                      <span className="text-xs font-medium text-white">Deployment live</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-bodi-muted">/apps/my-project/</div>
                  </div>

                  {/* Floating card: terminal */}
                  <div className="absolute bottom-[8%] start-0 z-20 hidden animate-float rounded-2xl border border-white/10 bg-[#0a0a0f]/95 p-3 shadow-2xl backdrop-blur-md sm:block" style={{ animationDelay: '2s' }}>
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <span className="terminal-dot terminal-dot-red !h-1.5 !w-1.5" />
                      <span className="terminal-dot terminal-dot-amber !h-1.5 !w-1.5" />
                      <span className="terminal-dot terminal-dot-green !h-1.5 !w-1.5" />
                      <span className="ms-1 font-mono text-[9px] text-bodi-muted">console</span>
                    </div>
                    <div className="space-y-1 font-mono text-[10px] leading-relaxed">
                      <div><span className="text-bodi-accent2">$</span> <span className="text-bodi-silver">npm run build</span></div>
                      <div className="text-emerald-300/90">✓ build complete</div>
                      <div><span className="text-bodi-accent2">$</span> <span className="text-bodi-silver">deploy --prod</span></div>
                    </div>
                  </div>

                  {/* Floating card: uptime */}
                  <div className="absolute bottom-[14%] end-0 z-20 animate-float rounded-2xl border border-white/10 bg-[#0d0d13]/90 px-3.5 py-3 shadow-2xl backdrop-blur-md" style={{ animationDelay: '0.6s' }}>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                        <Gauge size={15} />
                      </span>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-bodi-muted">Uptime</div>
                        <div className="font-mono text-sm font-semibold text-white">99.98%</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ Stats strip ============ */}
        <section className="relative border-y border-white/[0.06] bg-white/[0.015]">
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-white/[0.06] px-4 sm:px-6 lg:grid-cols-4 lg:px-8 rtl:divide-x-reverse">
            {[
              { value: '99.9%', label: t('Uptime SLA') },
              { value: '<60s', label: t('Faster deployments') },
              { value: '24/7', label: t('Support') },
              { value: '10+', label: t('Runtimes') },
            ].map((s, i) => (
              <Reveal key={s.label} delay={i * 70} className="px-3 py-6 text-center sm:py-8">
                <div className="font-display text-2xl font-extrabold tracking-tight text-metal sm:text-3xl">{s.value}</div>
                <div className="mt-1 text-[11px] uppercase tracking-[0.16em] text-bodi-muted">{s.label}</div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ============ Features ============ */}
        <section id="features" className="section-anchor relative py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal className="mx-auto max-w-2xl text-center">
              <span className="eyebrow justify-center">
                <Sparkles size={13} className="text-bodi-accent2" />
                {t('Features')}
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('Everything you need to ship')}</h2>
              <p className="mt-3 text-sm leading-relaxed text-bodi-muted sm:text-base">
                {t('One elegant control panel for every project — from a static site to a full backend service.')}
              </p>
            </Reveal>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <Reveal key={f.title} delay={(i % 3) * 80}>
                  <div className="feature-card group h-full p-6">
                    <div className="mb-5 flex items-start justify-between">
                      <span className="icon-tile icon-tile-accent h-11 w-11 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105">
                        <f.icon size={20} />
                      </span>
                      <span className="font-mono text-[11px] tracking-widest text-white/20">0{i + 1}</span>
                    </div>
                    <h3 className="text-base font-semibold text-white">{t(f.title)}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-bodi-muted">{t(f.desc)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ============ Platform preview ============ */}
        <section id="platform" className="section-anchor relative py-20 sm:py-28">
          <div className="pointer-events-none absolute inset-x-0 top-1/3 -z-10 h-[420px] bg-[radial-gradient(50%_50%_at_70%_50%,rgba(255,45,63,0.09),transparent_70%)]" />
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              <Reveal>
                <span className="eyebrow">
                  <Server size={13} className="text-bodi-accent2" />
                  {t('Inside the control panel')}
                </span>
                <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                  {t('A workspace built for focus')}
                </h2>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-bodi-muted sm:text-base">
                  {t('From a clean overview to a full terminal — every tool is one click away.')}
                </p>

                <div className="mt-8 space-y-3">
                  {[
                    { icon: TerminalSquare, title: t('Live terminal'), desc: t('Commands execute in this project\'s isolated working directory.') },
                    { icon: Rocket, title: t('Deploy in seconds'), desc: t('Public deployments and their status.') },
                    { icon: Activity, title: t('Monitor every process'), desc: t('Live process metrics, refreshed every 2 seconds.') },
                    { icon: KeyRound, title: t('Environment Secrets'), desc: t('Files, secrets and settings in one place.') },
                  ].map((item, i) => (
                    <div key={item.title} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition hover:border-bodi-accent/20 hover:bg-white/[0.035]" style={{ transitionDelay: `${i * 30}ms` }}>
                      <span className="icon-tile icon-tile-accent h-9 w-9 shrink-0">
                        <item.icon size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{item.title}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{item.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </Reveal>

              {/* Mock control panel */}
              <Reveal delay={120}>
                <div className="relative">
                  <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-[radial-gradient(60%_60%_at_50%_50%,rgba(255,45,63,0.14),transparent_75%)]" />
                  <div className="card overflow-hidden !rounded-2xl border-white/10 shadow-[0_50px_120px_-40px_rgba(0,0,0,1)]">
                    {/* Chrome */}
                    <div className="flex items-center gap-2 border-b border-white/[0.07] bg-[#0d0d13] px-4 py-3">
                      <span className="terminal-dot terminal-dot-red" />
                      <span className="terminal-dot terminal-dot-amber" />
                      <span className="terminal-dot terminal-dot-green" />
                      <div className="mx-auto hidden items-center gap-2 rounded-lg border border-white/[0.06] bg-black/40 px-4 py-1 text-[10px] text-bodi-muted sm:flex">
                        <Lock size={10} className="text-emerald-300" />
                        bodi.hosting/dashboard
                      </div>
                      <span className="ms-auto font-mono text-[9px] uppercase tracking-widest text-bodi-dim sm:ms-0">BODI OS</span>
                    </div>

                    <div className="flex bg-[#08080c]">
                      {/* Mini sidebar */}
                      <div className="hidden w-40 shrink-0 flex-col gap-1 border-e border-white/[0.06] p-3 sm:flex">
                        <div className="mb-3 flex items-center gap-2 px-1">
                          <LogoMark size={24} animated={false} />
                          <span className="font-display text-[11px] font-extrabold tracking-[0.14em] text-white">BODI</span>
                        </div>
                        {[
                          { icon: Gauge, label: t('Dashboard'), active: true },
                          { icon: Server, label: t('Servers') },
                          { icon: TerminalSquare, label: t('Terminal') },
                          { icon: FolderOpen, label: t('Files') },
                          { icon: Activity, label: t('Monitor') },
                        ].map(item => (
                          <div
                            key={item.label}
                            className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[10px] ${
                              item.active
                                ? 'border border-bodi-accent/20 bg-bodi-accent/10 text-white'
                                : 'text-bodi-muted'
                            }`}
                          >
                            <item.icon size={12} className={item.active ? 'text-bodi-accent2' : ''} />
                            {item.label}
                          </div>
                        ))}
                      </div>

                      {/* Mini content */}
                      <div className="min-w-0 flex-1 p-3.5 sm:p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div>
                            <div className="text-[10px] text-bodi-muted">{t('Dashboard')}</div>
                            <div className="text-sm font-semibold text-white">Overview</div>
                          </div>
                          <span className="chip !py-1 !text-[9px]">
                            <span className="status-dot status-running !h-1.5 !w-1.5" /> {t('Running')}
                          </span>
                        </div>

                        <div className="mb-3 grid grid-cols-3 gap-2">
                          {[
                            { label: t('Projects'), value: '6', tone: 'text-bodi-accent2' },
                            { label: t('Runtimes'), value: '4', tone: 'text-bodi-silver' },
                            { label: t('Deployed apps'), value: '5', tone: 'text-emerald-300' },
                          ].map(s => (
                            <div key={s.label} className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5">
                              <div className="truncate text-[9px] text-bodi-muted">{s.label}</div>
                              <div className={`mt-0.5 font-display text-lg font-bold ${s.tone}`}>{s.value}</div>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-2">
                          {[
                            { name: 'storefront', runtime: 'node', status: 'running' },
                            { name: 'api-gateway', runtime: 'python', status: 'running' },
                            { name: 'portfolio', runtime: 'static', status: 'stopped' },
                          ].map(s => (
                            <div key={s.name} className="flex items-center gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.07] bg-white/[0.03] text-bodi-silver">
                                <Server size={11} />
                              </span>
                              <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-white">{s.name}</span>
                              <span className="hidden text-[9px] capitalize text-bodi-muted sm:inline">{s.runtime}</span>
                              <span className={`status-dot ${s.status === 'running' ? 'status-running' : 'status-stopped'}`} />
                            </div>
                          ))}
                        </div>

                        {/* Mini terminal */}
                        <div className="scanline mt-3 overflow-hidden rounded-lg border border-white/[0.06] bg-[#050507] p-2.5 font-mono text-[9.5px] leading-relaxed sm:text-[10px]">
                          <div className="flex items-center gap-1.5 text-bodi-muted">
                            <span className="text-bodi-accent2">bodi@panel</span>
                            <span>~</span>
                            <span className="text-bodi-silver">$ deploy storefront</span>
                          </div>
                          <div className="text-emerald-300/90">✓ build finished in 4.2s</div>
                          <div className="text-bodi-silver">→ live at /apps/storefront/</div>
                          <div className="mt-0.5 flex items-center gap-1 text-bodi-accent2">
                            <span>$</span>
                            <span className="inline-block h-3 w-1.5 animate-pulse bg-bodi-accent" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ============ Steps ============ */}
        <section id="steps" className="section-anchor relative border-y border-white/[0.06] bg-white/[0.012] py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal className="mx-auto max-w-2xl text-center">
              <span className="eyebrow justify-center">
                <Zap size={13} className="text-bodi-accent2" />
                {t('Get started')}
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('From idea to live in minutes')}</h2>
              <p className="mt-3 text-sm text-bodi-muted sm:text-base">{t('Three simple steps between your code and a public URL.')}</p>
            </Reveal>

            <div className="relative mt-12 grid gap-4 md:grid-cols-3">
              <div className="pointer-events-none absolute inset-x-[16%] top-12 hidden h-px bg-gradient-to-r from-transparent via-white/10 to-transparent md:block" />
              {STEPS.map((s, i) => (
                <Reveal key={s.n} delay={i * 100}>
                  <div className="feature-card relative h-full p-6">
                    <div className="mb-5 font-display text-4xl font-extrabold tracking-tight" style={{ color: 'rgba(255,255,255,0.14)' }}>
                      {s.n}
                    </div>
                    <h3 className="text-lg font-semibold text-white">{t(s.title)}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-bodi-muted">{t(s.desc)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ============ Security ============ */}
        <section id="security" className="section-anchor relative py-20 sm:py-28">
          <div className="pointer-events-none absolute inset-y-0 start-0 -z-10 w-1/2 bg-[radial-gradient(60%_60%_at_0%_50%,rgba(201,206,216,0.05),transparent_70%)]" />
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16">
              <Reveal>
                <span className="eyebrow">
                  <ShieldCheck size={13} className="text-bodi-accent2" />
                  {t('Security & Trust')}
                </span>
                <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('Security by design')}</h2>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-bodi-muted sm:text-base">
                  {t('Your infrastructure is protected at every layer, without getting in your way.')}
                </p>

                <div className="relative mt-8 overflow-hidden rounded-2xl border border-white/[0.07] bg-[linear-gradient(135deg,#0f0f15,#08080c)] p-6 sm:p-8">
                  <div className="pointer-events-none absolute -end-10 -top-10 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(255,45,63,0.2),transparent_70%)]" />
                  <div className="relative flex items-center gap-5">
                    <LogoMark size={84} animated fast />
                    <div className="min-w-0">
                      <div className="font-display text-lg font-bold text-white">BODI HOSTING</div>
                      <div className="mt-1 text-xs leading-relaxed text-bodi-muted">
                        {t('Password-only access. No usernames to remember.')}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className="chip !px-2 !py-0.5 !text-[10px]"><Lock size={10} className="text-emerald-300" /> TLS ready</span>
                        <span className="chip !px-2 !py-0.5 !text-[10px]"><ShieldCheck size={10} className="text-bodi-accent2" /> Sandboxed</span>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>

              <div className="grid gap-3 sm:grid-cols-2">
                {SECURITY.map((s, i) => (
                  <Reveal key={s.title} delay={i * 70}>
                    <div className="feature-card h-full p-5">
                      <span className="icon-tile icon-tile-accent mb-4 h-10 w-10">
                        <s.icon size={18} />
                      </span>
                      <h3 className="text-sm font-semibold text-white">{t(s.title)}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-bodi-muted">{t(s.desc)}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============ CTA ============ */}
        <section className="relative pb-20 pt-6 sm:pb-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              <div className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-[linear-gradient(180deg,#111118_0%,#08080c_100%)] px-6 py-14 text-center shadow-[0_50px_120px_-50px_rgba(0,0,0,1)] sm:px-12 sm:py-20">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(255,45,63,0.2),transparent_70%)]" />
                <div
                  className="pointer-events-none absolute inset-0 opacity-40"
                  style={{
                    backgroundImage: 'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
                    backgroundSize: '42px 42px',
                    maskImage: 'radial-gradient(70% 60% at 50% 40%, #000, transparent)',
                    WebkitMaskImage: 'radial-gradient(70% 60% at 50% 40%, #000, transparent)',
                  }}
                />
                <div className="relative mx-auto flex max-w-3xl flex-col items-center">
                  <LogoMark size={64} fast />
                  <h2 className="mt-7 font-display text-3xl font-bold tracking-tight sm:text-[2.6rem] sm:leading-tight">
                    <span className="text-metal">{t('Ready to take control?')}</span>
                  </h2>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-bodi-muted sm:text-base">
                    {t('Sign in to your control panel and launch your next project today.')}
                  </p>
                  <p
                    dir={language === 'en' ? 'rtl' : 'ltr'}
                    className="mt-3 text-sm text-bodi-silver/80"
                    style={{ fontFamily: language === 'en' ? "'Segoe UI', Tahoma, system-ui, sans-serif" : undefined }}
                  >
                    {language === 'en'
                      ? 'منصتك المتكاملة لإدارة واستضافة مشاريعك بكل سهولة وتحكم.'
                      : 'BODI HOSTING — Powerful Hosting. Simple Control. Your Projects, Your Infrastructure.'}
                  </p>
                  <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                    <Link to={user ? '/dashboard' : '/login'} className="btn-primary group w-full !min-h-[48px] px-7 text-[15px] sm:w-auto">
                      {user ? t('Open Dashboard') : t('Launch Control Panel')}
                      <Arrow size={17} className="transition-transform duration-300 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                    </Link>
                    <Link to="/login" className="btn-secondary w-full !min-h-[48px] px-6 text-[15px] sm:w-auto">
                      {t('Sign in')}
                    </Link>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* ============ Footer ============ */}
      <footer className="border-t border-white/[0.06] bg-[#060609]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <Logo size={40} />
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-bodi-muted">
                {t('The premium control panel for your projects, infrastructure and deployments.')}
              </p>
              <p className="mt-2 max-w-sm text-xs font-medium leading-relaxed text-bodi-silver/70">
                BODI HOSTING — Powerful Hosting. Simple Control. Your Projects, Your Infrastructure.
              </p>
              <p dir="rtl" className="mt-1.5 max-w-sm text-xs leading-relaxed text-bodi-silver/60" style={{ fontFamily: "'Segoe UI', Tahoma, system-ui, sans-serif" }}>
                منصتك المتكاملة لإدارة واستضافة مشاريعك بكل سهولة وتحكم.
              </p>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-bodi-dim">{t('Platform')}</div>
              <div className="mt-4 flex flex-col gap-2.5 text-sm">
                <a href="#features" className="text-bodi-muted transition hover:text-white">{t('Features')}</a>
                <a href="#platform" className="text-bodi-muted transition hover:text-white">{t('Control Panel')}</a>
                <a href="#security" className="text-bodi-muted transition hover:text-white">{t('Security & Trust')}</a>
                <Link to={user ? '/dashboard' : '/login'} className="text-bodi-muted transition hover:text-white">{t('Sign in')}</Link>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-bodi-dim">{t('Language')}</div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setLanguage('en')}
                  className={`chip transition ${language === 'en' ? '!border-bodi-accent/40 !bg-bodi-accent/10 !text-white' : 'hover:!text-white'}`}
                >
                  English
                </button>
                <button
                  onClick={() => setLanguage('ar')}
                  className={`chip transition ${language === 'ar' ? '!border-bodi-accent/40 !bg-bodi-accent/10 !text-white' : 'hover:!text-white'}`}
                >
                  العربية
                </button>
              </div>
              <div className="mt-5 inline-flex items-center gap-2 text-xs text-bodi-muted">
                <span className="status-dot status-running" />
                {t('All systems operational')}
              </div>
            </div>
          </div>
          <div className="hairline my-8" />
          <div className="flex flex-col items-center justify-between gap-3 text-xs text-bodi-dim sm:flex-row">
            <span>{t('© {year} BODI HOSTING. All rights reserved.', { year: new Date().getFullYear() })}</span>
            <span>{t('Built for developers. Designed for everyone.')}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
