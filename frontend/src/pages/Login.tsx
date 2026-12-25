import React, { useState, useEffect } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { Eye, EyeOff, ArrowRight, ArrowLeft, Shield, Lock, Globe2, Send, Languages, AlertCircle, Sparkles, Server } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useLanguage, useTranslation } from '../lib/languages'
import { Spinner } from '../components/ui'
import { Logo, LogoMark } from '../components/Logo'
import { $get } from '../lib/api'

export default function Login() {
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const auth = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const { language, setLanguage } = useLanguage()
  const { t, dir } = useTranslation()

  const [tgUsername, setTgUsername] = useState<string>('Body_beh1')
  const [tgUrl, setTgUrl] = useState<string>('https://t.me/Body_beh1')

  useEffect(() => {
    async function fetchSettings() {
      try {
        const settings = await $get('/admin/public/settings')
        setTgUsername(settings.telegram_username || 'Body_beh1')
        setTgUrl(settings.telegram_direct_url || 'https://t.me/Body_beh1')
      } catch { /* keep defaults */ }
    }
    fetchSettings()
  }, [])

  const from = (location.state as any)?.from?.pathname || '/dashboard'
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await auth.login(password)
      toast.push(t('Welcome back!'), 'success')
      navigate(from, { replace: true })
    } catch (err: any) {
      setError(err.message || t('Something went wrong'))
    } finally {
      setBusy(false)
    }
  }

  const features = [
    { icon: Shield, title: t('Isolated execution'), desc: t('Every project runs in its own environment') },
    { icon: Lock, title: t('Password-only login'), desc: t('Unique password per account, no usernames') },
    { icon: Globe2, title: t('Multi-region ready'), desc: t('Deploy globally with ease') },
  ]

  return (
    <div dir={dir} className="relative flex min-h-screen flex-col overflow-hidden bg-bodi-bg lg:flex-row">
      {/* ============ Brand panel ============ */}
      <div className="landing-bg relative flex flex-col justify-between overflow-hidden border-b border-white/[0.06] px-5 pb-7 pt-6 sm:px-8 sm:pb-9 lg:w-[52%] lg:border-b-0 lg:border-e lg:px-12 lg:py-10 xl:px-16">
        <div className="glow-orb -right-40 -top-40 h-[520px] w-[520px] opacity-70" />
        <div className="glow-orb glow-orb-silver -bottom-40 -left-32 h-[420px] w-[420px] opacity-60" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <Link to="/" aria-label="BODI HOSTING home">
            <Logo size={42} />
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              className="btn-ghost !min-h-[36px] px-2.5 text-xs"
              aria-label={t('Switch language')}
            >
              <Languages size={15} />
              <span>{language === 'en' ? 'العربية' : 'English'}</span>
            </button>
          </div>
        </div>

        <div className="relative z-10 max-w-xl py-9 lg:py-12">
          <span className="eyebrow">
            <Sparkles size={13} className="text-bodi-accent2" />
            {t('Premium cloud hosting')}
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold leading-[1.1] tracking-tight rtl:leading-[1.25] sm:text-4xl xl:text-[2.9rem]">
            <span className="text-metal block">{t('Powerful Hosting.')}</span>
            <span className="text-accent-gradient block">{t('Simple Control.')}</span>
          </h1>
          <p className="mt-4 text-base font-medium text-white/90">{t('Your Projects, Your Infrastructure.')}</p>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-bodi-muted">
            {t("The premium control panel for your projects, infrastructure and deployments.")}
          </p>
          <p
            dir={language === 'ar' ? 'ltr' : 'rtl'}
            className="mt-2.5 max-w-lg text-sm text-bodi-silver/70"
            style={{ fontFamily: language === 'ar' ? undefined : "'Segoe UI', Tahoma, system-ui, sans-serif" }}
          >
            {language === 'ar'
              ? 'BODI HOSTING — Powerful Hosting. Simple Control. Your Projects, Your Infrastructure.'
              : 'منصتك المتكاملة لإدارة واستضافة مشاريعك بكل سهولة وتحكم.'}
          </p>

          <div className="mt-8 hidden gap-2.5 lg:grid">
            {features.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5 backdrop-blur-sm transition hover:border-bodi-accent/25 hover:bg-white/[0.04]"
              >
                <span className="icon-tile icon-tile-accent h-9 w-9 shrink-0">
                  <Icon size={16} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{title}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{desc}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-6">
            <a
              href={tgUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary !min-h-[40px] rounded-full px-4 text-xs"
            >
              <Send size={14} className="text-bodi-accent2" />
              {t('Contact Administrator')}
            </a>
            {tgUsername && <span className="text-xs text-bodi-muted">@{tgUsername}</span>}
          </div>
        </div>

        <div className="relative z-10 hidden items-center justify-between text-[11px] text-bodi-dim lg:flex">
          <span>{t('© {year} BODI HOSTING. All rights reserved.', { year: new Date().getFullYear() })}</span>
          <Link to="/" className="inline-flex items-center gap-1 text-bodi-muted transition hover:text-white">
            {t('Back to home')}
          </Link>
        </div>
      </div>

      {/* ============ Form panel ============ */}
      <div className="relative flex flex-1 items-center justify-center px-4 py-10 sm:px-8 lg:py-14">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_45%_at_50%_35%,rgba(255,45,63,0.07),transparent_70%)]" />

        <div className="relative w-full max-w-[420px] animate-fade-up">
          <div className="mb-7 text-center">
            <div className="mb-5 flex justify-center lg:hidden">
              <LogoMark size={60} fast />
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-bodi-muted">
              <span className="status-dot status-running" />
              {t('Secured access')}
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-[1.7rem]">
              {t('Sign in to your account')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-bodi-muted">
              {t('Enter your password to continue to your control panel.')}
            </p>
          </div>

          <form onSubmit={submit} className="card relative overflow-hidden p-6 sm:p-7">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-bodi-accent/70 to-transparent" />

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200 animate-fade">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <span className="leading-snug">{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="password" className="label">{t('Password')}</label>
              <div className="relative">
                <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-bodi-muted">
                  <Lock size={16} />
                </span>
                <input
                  id="password"
                  className="input !min-h-[48px] ps-10 pe-11"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  autoFocus
                  placeholder="••••••••••••••••"
                />
                <button
                  type="button"
                  className="absolute end-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-white/5 hover:text-white"
                  onClick={() => setShowPass(v => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary mt-6 w-full !min-h-[48px] text-[15px]" disabled={busy}>
              {busy ? (
                <>
                  <Spinner />
                  {t('Signing in...')}
                </>
              ) : (
                <>
                  {t('Sign in')}
                  <Arrow size={17} />
                </>
              )}
            </button>

            <div className="mt-5 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-xs leading-relaxed text-bodi-muted">
              <Server size={14} className="mt-0.5 shrink-0 text-bodi-silver2" />
              <span>{t('Password-only access. No usernames to remember.')}</span>
            </div>
          </form>

          <div className="mt-6 flex flex-col items-center gap-3 text-center">
            <p className="text-xs text-bodi-muted">
              {t('Sign in to manage your servers')}
            </p>
            <div className="hairline w-full" />
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-bodi-dim">
              <span className="inline-flex items-center gap-1.5"><Shield size={12} className="text-bodi-accent2" /> BODI HOSTING</span>
              <span className="inline-flex items-center gap-1.5"><Globe2 size={12} className="text-bodi-silver2" /> {language === 'en' ? 'العربية' : 'English'} / {language === 'en' ? 'English' : 'العربية'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
