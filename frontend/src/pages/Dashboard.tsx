import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Server, Plus, Activity, Cpu, MemoryStick, ArrowUpRight, Play, Square, Globe2,
  Clock, AlertCircle, Send, Rocket, ChevronRight, TerminalSquare, Layers, Sparkles, CircleDot
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { $get, $post } from '../lib/api'
import { Loading, EmptyState, StatusBadge, PageHeader, StatCard, ProgressBar, Reveal } from '../components/ui'
import { useTranslation } from '../lib/languages'
import type { Project } from '../types'

export default function Dashboard() {
  const { user, loading: authLoading } = useAuth()
  const toast = useToast()
  const { t } = useTranslation()
  const [projects, setProjects] = useState<Project[]>([])
  const [runtimes, setRuntimes] = useState<any[]>([])
  const [stats, setStats] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const [tgUrl, setTgUrl] = useState<string>('https://t.me/Body_beh1')

  useEffect(() => {
    async function fetchSettings() {
      try {
        const settings = await $get('/admin/public/settings')
        if (settings.telegram_direct_url) setTgUrl(settings.telegram_direct_url)
      } catch { /* keep default */ }
    }
    fetchSettings()
  }, [])

  const load = async () => {
    try {
      const [p, r, s] = await Promise.all([
        $get<Project[]>('/projects'),
        $get<any>('/projects/runtimes'),
        $get<any>('/daily/my-status').catch(() => null),
      ])
      setProjects(p)
      setRuntimes(r?.runtimes || [])
      setStats(s)
    } catch (e: any) {
      toast.push(e.message, 'error')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { if (user) load(); else setLoading(false) }, [user])

  const toggle = async (p: Project) => {
    try {
      await $post(`/projects/${p.id}/${p.status === 'running' ? 'stop' : 'start'}`)
      toast.push(`${p.name} ${p.status === 'running' ? 'stopped' : 'started'}`, 'success')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  if (authLoading) return <Loading label={t('Loading...')} />
  if (loading) return <Loading label={t('Loading dashboard...')} />

  const running = projects.filter(p => p.status === 'running').length
  const deployed = projects.filter(p => p.deploy_status === 'deployed').length
  const isExpired = stats?.is_expired
  const remainingDays = stats?.remaining_days
  const usedProjects = stats?.used_projects ?? projects.length
  const maxProjects = stats?.max_projects ?? 5
  const projectPct = Math.min(100, (usedProjects / Math.max(maxProjects, 1)) * 100)
  const availableRuntimes = runtimes.filter(r => r.available).length

  const steps = [
    t('Create a server and pick a runtime'),
    t('Edit files or upload your code'),
    t('Configure environment secrets'),
    t('Start and deploy to a public URL'),
  ]

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow={t('Overview')}
        title={
          <span>
            {t('Welcome back,')} <span className="text-accent-gradient">{user?.username || 'Bodi'}</span>
          </span>
        }
        subtitle={t("Here's what's happening with your hosting infrastructure.")}
        actions={
          <>
            <a href={tgUrl} target="_blank" rel="noreferrer" className="btn-secondary">
              <Send size={15} className="text-bodi-accent2" />
              <span className="hidden sm:inline">{t('Contact Administrator')}</span>
              <span className="sm:hidden">{t('Contact')}</span>
            </a>
            <Link to="/create" className="btn-primary">
              <Plus size={16} />
              {t('Create Server')}
            </Link>
          </>
        }
      />

      {!user && (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm text-amber-100">
          <div className="font-semibold">Personal interface mode</div>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/75">This public GitHub Pages interface opens without login. Project execution, terminal access, deployments and file operations require a private backend connection. The backend remains protected; this static page cannot run projects by itself.</p>
        </div>
      )}

      {/* Subscription banner */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[linear-gradient(110deg,rgba(255,45,63,0.09),rgba(12,12,17,0.6)_42%,rgba(201,206,216,0.035))] p-4 sm:p-5">
        <div className="pointer-events-none absolute -end-10 -top-16 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(255,45,63,0.2),transparent_70%)]" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <span className={`icon-tile h-11 w-11 shrink-0 ${isExpired ? 'icon-tile-accent' : ''}`}>
              {isExpired ? <AlertCircle size={20} /> : <Clock size={20} />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-white">
                  {user ? (isExpired ? t('Account Expired') : stats && remainingDays !== null && remainingDays !== undefined ? t('Active Subscription') : t('No subscription')) : 'Personal mode'}
                </span>
                {typeof remainingDays === 'number' && remainingDays > 0 && (
                  <span className="badge border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                    {remainingDays} {t('days')}
                  </span>
                )}
                {isExpired && (
                  <span className="badge border border-rose-400/20 bg-rose-400/10 text-rose-300">{t('Expired')}</span>
                )}
              </div>
              <p className="mt-1 text-xs text-bodi-muted">
                {remainingDays !== null && remainingDays !== undefined
                  ? remainingDays > 0
                    ? `${remainingDays} ${t('days')} ${t('remaining')}`
                    : t('Expired')
                  : (user ? t('No subscription') : 'Connect private backend to enable hosting')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-bodi-muted">
            <span className="chip"><CircleDot size={12} className={running > 0 ? 'text-emerald-300' : 'text-bodi-muted'} /> {running} {t('running')}</span>
            <span className="chip"><Layers size={12} className="text-bodi-silver2" /> {projects.length} {t('Projects')}</span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label={t('Your projects')}
          value={projects.length}
          hint={`${usedProjects} / ${maxProjects} ${t('Max projects')}`}
          icon={<Server size={18} />}
          tone={isExpired ? 'accent' : 'accent'}
        />
        <StatCard
          label={t('Available runtimes')}
          value={availableRuntimes}
          hint={runtimes.length ? `${availableRuntimes} / ${runtimes.length}` : '—'}
          icon={<Cpu size={18} />}
          tone="silver"
        />
        <StatCard
          label={t('Deployed apps')}
          value={deployed}
          hint={`${projects.length ? Math.round((deployed / projects.length) * 100) : 0}% ${t('deployed')}`}
          icon={<Globe2 size={18} />}
          tone="success"
        />
        <StatCard
          label={t('Running')}
          value={running}
          hint={`${projects.length} ${t('Servers')}`}
          icon={<Activity size={18} />}
          tone={running > 0 ? 'success' : 'warn'}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Servers list */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white sm:text-lg">
              <Server size={18} className="text-bodi-accent2" />
              {t('Your servers')}
            </h2>
            <Link to="/servers" className="inline-flex items-center gap-1 text-sm text-bodi-accent2 transition hover:text-white">
              {t('View all')} <ChevronRight size={14} className="rtl-flip" />
            </Link>
          </div>

          {projects.length === 0 ? (
            <EmptyState
              icon={<Server size={26} />}
              title={t('No servers yet')}
              description={t('Create your first server to deploy an app, a website, or a development environment.')}
              action={<Link to="/create" className="btn-primary"><Plus size={16} /> {t('Create your first server')}</Link>}
            />
          ) : (
            <div className="space-y-3">
              {projects.slice(0, 6).map((p, idx) => (
                <Reveal key={p.id} delay={Math.min(idx * 50, 250)}>
                  <div className="card card-hover group p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span className="icon-tile h-10 w-10 shrink-0 text-bodi-silver transition group-hover:border-bodi-accent/25 group-hover:text-bodi-accent2">
                          <Server size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link to={`/servers/${p.id}`} className="truncate font-semibold text-white transition group-hover:text-bodi-accent2">{p.name}</Link>
                            <StatusBadge status={p.status} />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-bodi-muted">
                            <span className="capitalize">{p.runtime}</span>
                            <span>{t('Port')} {p.port}</span>
                            {p.public_slug && <span className="text-bodi-accent2">/{p.public_slug}/</span>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggle(p)}
                          className={p.status === 'running' ? 'btn-danger !px-3' : 'btn-secondary !px-3'}
                          title={p.status === 'running' ? t('Stop') : t('Start')}
                          aria-label={p.status === 'running' ? t('Stop') : t('Start')}
                        >
                          {p.status === 'running' ? <Square size={14} /> : <Play size={14} />}
                          <span className="text-xs">{p.status === 'running' ? t('Stop') : t('Start')}</span>
                        </button>
                        <Link to={`/servers/${p.id}`} className="btn-secondary text-xs">{t('Manage')}</Link>
                      </div>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <MemoryStick size={16} className="text-bodi-accent2" />
                {t('Resource limits')}
              </h3>
              <span className="text-[10px] uppercase tracking-[0.16em] text-bodi-dim">{t('Overview')}</span>
            </div>
            <div className="space-y-4">
              <ProgressBar
                label={<span className="truncate">{t('Max projects')}</span>}
                right={`${usedProjects} / ${maxProjects}`}
                value={projectPct}
              />
              <ProgressBar
                label={<span className="flex items-center gap-1.5"><MemoryStick size={13} /> {t('RAM per server')}</span>}
                right={`${t('See per-project limits')}`}
                value={35}
                tone="silver"
              />
              <ProgressBar
                label={<span className="flex items-center gap-1.5"><Cpu size={13} /> {t('CPU per server')}</span>}
                right={`${t('See per-project limits')}`}
                value={65}
                tone="silver"
              />

            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles size={16} className="text-bodi-accent2" />
              {t('Quick start')}
            </h3>
            <ol className="space-y-3.5">
              {steps.map((step, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-bodi-muted">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-bodi-accent/25 bg-bodi-accent/10 text-[11px] font-bold text-bodi-accent2">
                    {i + 1}
                  </span>
                  <span className="leading-snug pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            <Link to="/create" className="btn-secondary mt-5 w-full text-xs">
              <Plus size={14} /> {t('Create Server')}
            </Link>
          </div>

          <div className="card relative overflow-hidden p-5">
            <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(255,45,63,0.18),transparent_70%)]" />
            <div className="relative flex items-start gap-3">
              <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0">
                <TerminalSquare size={18} />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white">{t('Need a hand?')}</h3>
                <p className="mt-1 text-xs leading-relaxed text-bodi-muted">{t('Reach out to the administrator for help with quotas, deployments or access.')}</p>
                <a href={tgUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-bodi-accent2 transition hover:text-white">
                  <Send size={12} /> {t('Contact Administrator')}
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
