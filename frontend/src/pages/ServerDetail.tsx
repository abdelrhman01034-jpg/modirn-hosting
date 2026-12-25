import React, { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  Play, Square, RotateCcw, Trash2, TerminalSquare, FolderOpen, LayoutDashboard,
  Package, Settings, KeyRound, ScrollText, Activity, ArrowLeft, ExternalLink, Globe2, Server
} from 'lucide-react'
import { $get, $post, $delete } from '../lib/api'
import { useToast } from '../lib/toast'
import { useTranslation } from '../lib/languages'
import { Loading, StatusBadge, ConfirmDialog, Spinner } from '../components/ui'
import type { Project } from '../types'
import TerminalTab from './server/Terminal'
import FilesTab from './server/Files'
import WorkspaceTab from './server/Workspace'
import PackagesTab from './server/Packages'
import EnvironmentTab from './server/Environment'
import LogsTab from './server/Logs'
import MonitorTab from './server/Monitor'
import SettingsTab from './server/Settings'

const tabs = [
  { id: 'console', label: 'CONSOLE', icon: TerminalSquare },
  { id: 'files', label: 'FILES', icon: FolderOpen },
  { id: 'workspace', label: 'WORKSPACE', icon: LayoutDashboard },
  { id: 'packages', label: 'PACKAGES', icon: Package },
  { id: 'settings', label: 'SETTINGS', icon: Settings },
  { id: 'environment', label: 'ENVIRONMENT', icon: KeyRound },
  { id: 'logs', label: 'LOGS', icon: ScrollText },
  { id: 'monitor', label: 'RESOURCE MONITOR', icon: Activity },
]

export default function ServerDetail() {
  const { id } = useParams()
  const pid = Number(id)
  const toast = useToast()
  const { t } = useTranslation()
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('console')
  const [busy, setBusy] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'delete' | null>(null)

  const load = async () => {
    try {
      const p = await $get<Project>(`/projects/${pid}`)
      setProject(p)
      // reconcile live status
      const s = await $get<any>(`/projects/${pid}/status`)
      if (s.status !== p.status) setProject({ ...p, status: s.status, pid: s.pid })
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load(); const timer = setInterval(load, 5000); return () => clearInterval(timer) }, [pid])

  const action = async (a: 'start' | 'stop' | 'restart') => {
    setBusy(a)
    try {
      const r = await $post<any>(`/projects/${pid}/${a}`)
      setProject(r.project)
      toast.push(`${a} successful`, 'success')
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(null) }
  }

  const remove = async () => {
    try {
      await $delete(`/projects/${pid}`)
      toast.push(t('Server deleted'), 'success')
      window.location.href = '/servers'
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  if (loading) return <Loading label={t('Loading server...')} />
  if (!project) {
    return (
      <div className="card p-10 text-center text-sm text-bodi-muted">
        {t('Server not found.')}{' '}
        <Link to="/servers" className="text-bodi-accent2 hover:underline">{t('Go back')}</Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <Link to="/servers" className="mb-3 inline-flex items-center gap-1.5 text-xs text-bodi-muted transition hover:text-bodi-accent2">
            <ArrowLeft size={14} className="rtl-flip" /> {t('All servers')}
          </Link>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0 sm:h-11 sm:w-11">
              <Server size={20} />
            </span>
            <h1 className="min-w-0 max-w-full truncate text-lg font-bold tracking-tight text-white sm:text-2xl">{project.name}</h1>
            <StatusBadge status={project.status} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="chip capitalize">
              {t('Runtime:')} <span className="font-medium text-bodi-silver">{project.runtime}</span>
            </span>
            <span className="chip">
              {t('Port:')} <span className="font-mono font-medium text-bodi-silver">{project.port}</span>
            </span>
            {project.pid && <span className="chip">{t('PID:')} <span className="font-mono font-medium text-bodi-silver">{project.pid}</span></span>}
            <span className="chip capitalize">
              {t('Deploy:')}{' '}
              <span className={project.deploy_status === 'deployed' ? 'font-medium text-emerald-300' : 'font-medium text-bodi-silver'}>{project.deploy_status}</span>
            </span>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {project.status === 'running' ? (
            <button className="btn-danger !min-h-[40px] !px-3 text-xs sm:text-sm" onClick={() => action('stop')} disabled={!!busy}>
              {busy === 'stop' ? <Spinner /> : <Square size={15} />} {t('Stop')}
            </button>
          ) : (
            <button className="btn-primary !min-h-[40px] !px-3 text-xs sm:text-sm" onClick={() => action('start')} disabled={!!busy}>
              {busy === 'start' ? <Spinner /> : <Play size={15} />} {t('Start')}
            </button>
          )}
          <button className="btn-secondary !min-h-[40px] !px-3 text-xs sm:text-sm" onClick={() => action('restart')} disabled={!!busy}>
            {busy === 'restart' ? <Spinner /> : <RotateCcw size={15} />} {t('Restart')}
          </button>
          {project.public_slug && (
            <a className="btn-secondary !min-h-[40px] !px-3 text-xs sm:text-sm" target="_blank" rel="noreferrer" href={`/apps/${project.public_slug}/`}>
              <ExternalLink size={15} /> {t('Visit')}
            </a>
          )}
          <button className="btn-danger !min-h-[40px] !px-3 text-xs sm:text-sm" onClick={() => setConfirm('delete')} title={t('Delete')} aria-label={t('Delete')}>
            <Trash2 size={15} /> <span className="sm:hidden">{t('Delete')}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="sticky top-16 z-20 -mx-4 max-w-[calc(100%+2rem)] overflow-hidden border-b border-white/[0.07] bg-[#07070a]/85 px-2 backdrop-blur-xl sm:mx-0 sm:max-w-full sm:rounded-xl sm:border sm:border-white/[0.07] sm:px-2">
        <div className="no-scrollbar flex gap-0.5 overflow-x-auto">
          {tabs.map(({ id: tid, label, icon: Icon }) => (
            <button
              key={tid}
              onClick={() => setTab(tid)}
              className={`tab shrink-0 ${tab === tid ? 'tab-active' : ''}`}
            >
              <Icon size={14} /> <span className="whitespace-nowrap">{t(label)}</span>
            </button>
          ))}
        </div>
      </div>

      <div key={tab} className="page-enter min-h-[60vh]">
        {tab === 'console' && <TerminalTab projectId={pid} />}
        {tab === 'files' && <FilesTab projectId={pid} />}
        {tab === 'workspace' && <WorkspaceTab project={project} />}
        {tab === 'packages' && <PackagesTab projectId={pid} />}
        {tab === 'environment' && <EnvironmentTab projectId={pid} onRestart={() => action('restart')} />}
        {tab === 'logs' && <LogsTab projectId={pid} />}
        {tab === 'monitor' && <MonitorTab projectId={pid} />}
        {tab === 'settings' && <SettingsTab project={project} onUpdate={setProject} onAction={(a) => action(a as any)} />}
      </div>

      {confirm === 'delete' && (
        <ConfirmDialog
          title={t('Delete server?')}
          danger
          confirmLabel={t('Delete forever')}
          message={t('This will permanently delete "{name}", all files, logs and environment variables.', { name: project.name })}
          onConfirm={remove}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
