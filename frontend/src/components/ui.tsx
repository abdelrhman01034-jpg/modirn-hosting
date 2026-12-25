import React, { useEffect, useRef, useState } from 'react'
import { X, AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react'
import { LogoMark } from './Logo'
import { useTranslation } from '../lib/languages'

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`spinner ${className}`} aria-label="Loading" />
}

export function Loading({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20">
      <div className="relative">
        <div className="absolute -inset-4 rounded-full bg-bodi-accent/10 blur-xl" />
        <LogoMark size={42} fast />
      </div>
      <div className="loader-bar" />
      <span className="text-[11px] uppercase tracking-[0.24em] text-bodi-muted">{label || t('Loading...')}</span>
    </div>
  )
}

export function BootScreen({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-7 bg-bodi-bg">
      <div className="glow-orb left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 opacity-60" />
      <div className="relative flex flex-col items-center gap-6">
        <LogoMark size={78} fast />
        <div className="flex flex-col items-center gap-3">
          <div className="font-display text-lg font-extrabold tracking-[0.24em] text-white">BODI HOSTING</div>
          <div className="loader-bar" />
          <div className="text-[10px] uppercase tracking-[0.3em] text-bodi-muted">{label || t('Preparing your control panel')}</div>
        </div>
      </div>
    </div>
  )
}

const STATUS_STYLES: Record<string, string> = {
  running: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  success: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  deployed: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  active: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  stopped: 'text-rose-300 bg-rose-400/10 border-rose-400/20',
  failed: 'text-rose-300 bg-rose-400/10 border-rose-400/20',
  error: 'text-rose-300 bg-rose-400/10 border-rose-400/20',
  expired: 'text-rose-300 bg-rose-400/10 border-rose-400/20',
  suspended: 'text-rose-300 bg-rose-400/10 border-rose-400/20',
  building: 'text-amber-300 bg-amber-400/10 border-amber-400/20',
  deploying: 'text-amber-300 bg-amber-400/10 border-amber-400/20',
  not_deployed: 'text-bodi-muted bg-white/5 border-white/10',
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  const raw = status || 'stopped'
  const s = raw.toLowerCase()
  const color = STATUS_STYLES[s] || 'text-amber-300 bg-amber-400/10 border-amber-400/20'
  const label = t(raw) || raw
  return (
    <span className={`badge border ${color}`}>
      <span className={`status-dot status-${s}`} />
      <span className="capitalize">{label === raw ? raw.replace(/_/g, ' ') : label}</span>
    </span>
  )
}

export function Toast({ message, type, onClose }: { message: string; type: 'success' | 'error' | 'info'; onClose: () => void }) {
  const { t } = useTranslation()
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      setLeaving(true)
      setTimeout(onClose, 220)
    }, 4200)
    return () => clearTimeout(timer)
  }, [])
  const Icon = type === 'success' ? CheckCircle2 : type === 'error' ? AlertTriangle : Info
  const tone =
    type === 'success'
      ? 'border-emerald-400/25 text-emerald-200'
      : type === 'error'
        ? 'border-rose-400/30 text-rose-200'
        : 'border-sky-400/25 text-sky-200'
  return (
    <div
      className={`card flex w-full items-start gap-3 border px-4 py-3 text-sm shadow-2xl transition-all duration-200 ${tone} ${leaving ? 'translate-y-1 opacity-0' : 'animate-fade'}`}
      role="status"
    >
      <Icon size={18} className="mt-0.5 shrink-0" />
      <span className="flex-1 leading-snug">{message}</span>
      <button onClick={onClose} className="opacity-50 transition hover:opacity-100" aria-label={t('Dismiss')}>
        <X size={15} />
      </button>
    </div>
  )
}

export function ToastHost({ toasts, dismiss }: { toasts: { id: number; message: string; type: 'success' | 'error' | 'info' }[]; dismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-4 top-4 z-[110] flex flex-col items-end gap-2 sm:inset-x-auto sm:end-4 sm:w-[360px]">
      {toasts.map(t => (
        <div key={t.id} className="pointer-events-auto w-full">
          <Toast message={t.message} type={t.type} onClose={() => dismiss(t.id)} />
        </div>
      ))}
    </div>
  )
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  danger,
  onConfirm,
  onCancel,
  busy,
}: {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div className="card w-full max-w-md animate-fade overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className={`h-1 w-full ${danger ? 'bg-gradient-to-r from-transparent via-bodi-accent to-transparent' : 'bg-gradient-to-r from-transparent via-bodi-silver to-transparent'}`} />
        <div className="p-6">
          <div className="mb-5 flex items-start gap-3">
            <div className={`icon-tile h-11 w-11 shrink-0 ${danger ? 'icon-tile-accent' : ''}`}>
              <ShieldAlert size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold tracking-tight text-white">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-bodi-muted">{message}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={onCancel}>{t('Cancel')}</button>
            <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
              {busy && <Spinner />}
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="card relative overflow-hidden p-10 text-center sm:p-12">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(255,45,63,0.08),transparent)]" />
      <div className="relative mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-bodi-accent2">
        {icon}
      </div>
      <h3 className="relative mb-1 text-lg font-semibold text-white">{title}</h3>
      <p className="relative mx-auto mb-5 max-w-md text-sm leading-relaxed text-bodi-muted">{description}</p>
      {action}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  eyebrow,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  icon?: React.ReactNode
  actions?: React.ReactNode
  eyebrow?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3.5">
        {icon && <div className="icon-tile icon-tile-accent mt-0.5 h-11 w-11 shrink-0">{icon}</div>}
        <div className="min-w-0">
          {eyebrow && <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-bodi-accent2/90">{eyebrow}</div>}
          <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm leading-relaxed text-bodi-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'accent',
  delay = 0,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon: React.ReactNode
  tone?: 'accent' | 'silver' | 'success' | 'warn' | 'info'
  delay?: number
}) {
  const tones: Record<string, string> = {
    accent: 'text-rose-300 border-rose-400/20 bg-rose-400/[0.08]',
    silver: 'text-bodi-silver border-white/15 bg-white/[0.05]',
    success: 'text-emerald-300 border-emerald-400/20 bg-emerald-400/[0.08]',
    warn: 'text-amber-300 border-amber-400/20 bg-amber-400/[0.08]',
    info: 'text-sky-300 border-sky-400/20 bg-sky-400/[0.08]',
  }
  return (
    <div className="card card-hover group p-4 sm:p-5" style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-bodi-muted">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg border ${tones[tone]} transition-transform duration-300 group-hover:scale-105`}>
          {icon}
        </span>
      </div>
      <div className="font-display text-2xl font-bold tracking-tight text-white">{value}</div>
      {hint && <div className="mt-1.5 text-[11px] text-bodi-muted">{hint}</div>}
    </div>
  )
}

export function ProgressBar({ value, label, right, tone = 'accent' }: { value: number; label?: React.ReactNode; right?: React.ReactNode; tone?: 'accent' | 'silver' | 'success' }) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  const bg = tone === 'silver' ? 'bg-gradient-to-r from-bodi-silver2 to-bodi-silver' : tone === 'success' ? 'bg-gradient-to-r from-emerald-600 to-emerald-400' : ''
  return (
    <div>
      {(label || right) && (
        <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
          <span className="flex min-w-0 items-center gap-1.5 text-bodi-muted">{label}</span>
          <span className="shrink-0 font-medium text-white/90">{right}</span>
        </div>
      )}
      <div className="progress-track">
        <div className={`progress-fill ${bg}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const io = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}

export function ScrollToTop() {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])
  return null
}
