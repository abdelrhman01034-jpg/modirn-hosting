import React from 'react'
import { UserCircle2, ShieldCheck, KeyRound, LogOut, Server, Cpu, MemoryStick, Mail, AtSign, CalendarDays } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from '../lib/languages'
import { PageHeader } from '../components/ui'
import { LogoMark } from '../components/Logo'

export default function Account() {
  const { user, logout } = useAuth()
  const toast = useToast()
  const { t } = useTranslation()
  const nav = useNavigate()

  const quotaCards = [
    { label: t('Role'), value: t(user?.role === 'admin' ? 'Role admin' : 'Role user'), icon: ShieldCheck, accent: true },
    { label: t('Max projects'), value: user?.max_projects, icon: Server },
    { label: t('RAM per server'), value: `${user?.max_ram_mb} MB`, icon: MemoryStick },
    { label: t('CPU per server'), value: `${user?.max_cpu_percent}%`, icon: Cpu },
    { label: t('Account status'), value: user?.is_suspended ? t('Suspended') : t('Active'), icon: KeyRound, accent: !user?.is_suspended },
  ]

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        eyebrow={t('Account')}
        title={t('Account Settings')}
        subtitle={t('Your profile and resource quotas.')}
        icon={<UserCircle2 size={20} />}
      />

      {/* Profile card */}
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -end-8 -top-12 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(255,45,63,0.16),transparent_70%)]" />
        <div className="pointer-events-none absolute end-6 top-1/2 hidden -translate-y-1/2 opacity-[0.07] sm:block">
          <LogoMark size={150} animated={false} />
        </div>
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="relative shrink-0">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-bodi-accent/30 bg-gradient-to-b from-bodi-accent/25 to-bodi-accent/[0.05] text-2xl font-bold text-white shadow-[0_0_30px_-8px_rgba(255,45,63,0.6)]">
              {(user?.username || '?')[0].toUpperCase()}
            </div>
            <span className={`absolute -bottom-1 -end-1 h-4 w-4 rounded-full border-2 border-[#0c0c11] ${user?.is_suspended ? 'bg-rose-500' : 'bg-emerald-400'}`} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold text-white">{user?.username}</h2>
              <span className={`badge border ${user?.role === 'admin' ? 'border-bodi-accent/30 bg-bodi-accent/10 text-bodi-accent2' : 'border-white/10 bg-white/[0.04] text-bodi-muted'}`}>
                {t(user?.role === 'admin' ? 'Role admin' : 'Role user')}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-bodi-muted">
              {user?.email && (
                <span className="inline-flex items-center gap-1.5"><Mail size={13} /> {user.email}</span>
              )}
              <span className="inline-flex items-center gap-1.5"><AtSign size={13} /> ID #{user?.id}</span>
              {user?.created_at && (
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} /> {new Date(user.created_at).toLocaleDateString()}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quotas */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
          <span className="h-4 w-1 rounded-full bg-bodi-accent" />
          {t('Quotas & access')}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quotaCards.map(({ label, value, icon: Icon, accent }) => (
            <div key={label} className="card card-hover p-4">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-bodi-muted">
                <Icon size={14} className={accent ? 'text-bodi-accent2' : 'text-bodi-silver2'} /> {label}
              </div>
              <div className={`mt-2 text-lg font-semibold capitalize ${accent ? 'text-bodi-accent2' : 'text-white'}`}>{value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Security */}
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <h3 className="flex items-center gap-2.5 text-base font-semibold text-white">
          <span className="icon-tile icon-tile-accent h-9 w-9"><ShieldCheck size={17} /></span>
          {t('Security')}
        </h3>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-bodi-muted">
          {t('Sessions are stored in the database and can be revoked. Passwords are hashed with bcrypt. Contact an administrator to reset your password or change quotas.')}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            className="btn-danger"
            onClick={async () => { await logout(); toast.push('Logged out', 'success'); nav('/login') }}
          >
            <LogOut size={16} /> {t('Log out')}
          </button>
        </div>
      </div>
    </div>
  )
}
