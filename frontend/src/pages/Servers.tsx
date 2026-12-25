import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Server, Plus, Play, Square, RotateCcw, Trash2, Search, Cpu, MemoryStick, Globe2 } from 'lucide-react'
import { $get, $post, $delete } from '../lib/api'
import { useToast } from '../lib/toast'
import { Loading, EmptyState, StatusBadge, ConfirmDialog, PageHeader, Reveal } from '../components/ui'
import { useTranslation } from '../lib/languages'
import type { Project } from '../types'

export default function Servers() {
  const toast = useToast()
  const { t } = useTranslation()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [confirm, setConfirm] = useState<Project | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try { setProjects(await $get<Project[]>('/projects')) }
    catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load(); const timer = setInterval(load, 5000); return () => clearInterval(timer) }, [])

  const action = async (p: Project, a: 'start' | 'stop' | 'restart') => {
    try {
      await $post(`/projects/${p.id}/${a}`)
      toast.push(`${p.name}: ${a} command sent`, 'success')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const remove = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      await $delete(`/projects/${confirm.id}`)
      toast.push(t('Server deleted'), 'success')
      setConfirm(null)
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(false) }
  }

  if (loading) return <Loading />
  const filtered = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('Control Panel')}
        title={t('Servers')}
        subtitle={t('Manage all your project servers in one place.')}
        icon={<Server size={20} />}
        actions={
          <Link to="/create" className="btn-primary">
            <Plus size={16} /> {t('New server')}
          </Link>
        }
      />

      {projects.length > 0 && (
        <div className="relative max-w-sm">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-bodi-muted" />
          <input
            className="input ps-9"
            placeholder={t('Search servers...')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label={t('Search')}
          />
        </div>
      )}

      {projects.length === 0 ? (
        <EmptyState
          icon={<Server size={28} />}
          title={t('No servers')}
          description={t('Create a server to get started with hosting your applications.')}
          action={
            <Link to="/create" className="btn-primary">
              <Plus size={16} /> {t('Create server')}
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Search size={28} />} title={t('No matches')} description={t('Try a different search term.')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i * 50, 250)}>
              <div className="card card-hover group flex h-full flex-col p-5">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="icon-tile h-10 w-10 shrink-0 text-bodi-silver transition group-hover:border-bodi-accent/30 group-hover:text-bodi-accent2">
                      <Server size={18} />
                    </span>
                    <div className="min-w-0">
                      <Link to={`/servers/${p.id}`} className="block truncate text-base font-semibold text-white transition group-hover:text-bodi-accent2">
                        {p.name}
                      </Link>
                      <div className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-bodi-muted">
                        <Globe2 size={12} className="shrink-0" />
                        <span className="truncate">/{p.slug}</span>
                        <span className="text-bodi-dim">·</span>
                        <span className="capitalize">{p.runtime}</span>
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>

                <div className="mb-4 grid grid-cols-3 gap-2">
                  {[
                    { icon: Cpu, label: `${p.max_cpu_percent}%` },
                    { icon: MemoryStick, label: `${p.max_ram_mb}MB` },
                  ].map(({ icon: Icon, label }, idx) => (
                    <div key={idx} className="rounded-xl border border-white/[0.055] bg-black/30 px-2 py-2.5 text-center">
                      <Icon size={14} className="mx-auto mb-1 text-bodi-muted" />
                      <div className="font-mono text-[11px] font-medium text-white/90">{label}</div>
                    </div>
                  ))}
                </div>

                <div className="mb-4 flex items-center justify-between text-[11px] text-bodi-muted">
                  <span>{t('Port')} {p.port ?? '—'}</span>
                  <span className={`inline-flex items-center gap-1.5 capitalize ${p.deploy_status === 'deployed' ? 'text-emerald-300' : ''}`}>
                    <span className={`status-dot ${p.deploy_status === 'deployed' ? 'status-deployed' : 'status-not_deployed'} !h-1.5 !w-1.5`} />
                    {p.deploy_status}
                  </span>
                </div>

                <div className="mt-auto flex items-center gap-1.5">
                  {p.status === 'running' ? (
                    <button className="btn-danger flex-1 !px-2 text-xs" onClick={() => action(p, 'stop')}>
                      <Square size={14} /> {t('Stop')}
                    </button>
                  ) : (
                    <button className="btn-secondary flex-1 !px-2 text-xs" onClick={() => action(p, 'start')}>
                      <Play size={14} /> {t('Start')}
                    </button>
                  )}
                  <button className="btn-secondary !px-2.5" title={t('Restart')} aria-label={t('Restart')} onClick={() => action(p, 'restart')}>
                    <RotateCcw size={14} />
                  </button>
                  <button className="btn-danger !px-2.5" title={t('Delete')} aria-label={t('Delete')} onClick={() => setConfirm(p)}>
                    <Trash2 size={14} />
                  </button>
                  <Link to={`/servers/${p.id}`} className="btn-primary !px-3 text-xs">{t('Open')}</Link>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={t('Delete server?')}
          danger
          confirmLabel={t('Delete server')}
          busy={busy}
          message={t('This will permanently delete "{name}", all its files, logs and environment variables. This cannot be undone.', { name: confirm.name })}
          onConfirm={remove}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
