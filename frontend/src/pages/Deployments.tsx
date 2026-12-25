import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Rocket, ExternalLink, RefreshCw, Plus, Server, Globe2 } from 'lucide-react'
import { $get, $post } from '../lib/api'
import { useToast } from '../lib/toast'
import { useTranslation } from '../lib/languages'
import { Loading, EmptyState, StatusBadge, Spinner, PageHeader, Reveal } from '../components/ui'
import type { Project } from '../types'

export default function Deployments() {
  const toast = useToast()
  const { t } = useTranslation()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [log, setLog] = useState<{ id: number; text: string } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const load = async () => {
    try { setProjects((await $get<Project[]>('/projects')).filter(p => p.deploy_status !== 'not_deployed')) }
    catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const redeploy = async (p: Project) => {
    setBusy(p.id)
    try {
      const r = await $post<any>(`/projects/${p.id}/deploy`)
      setLog({ id: p.id, text: r.log })
      toast.push('Redeployed successfully', 'success')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(null) }
  }

  if (loading) return <Loading />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('Control Panel')}
        title={t('Deployments')}
        subtitle={t('Public deployments and their status.')}
        icon={<Rocket size={20} />}
        actions={
          <Link to="/create" className="btn-primary">
            <Plus size={16} /> {t('New project')}
          </Link>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={<Rocket size={28} />}
          title={t('No deployments yet')}
          description={t('Deploy a server from its Settings tab to get a public URL.')}
          action={<Link to="/servers" className="btn-primary">{t('View servers')}</Link>}
        />
      ) : (
        <div className="space-y-3">
          {projects.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i * 50, 250)}>
              <div className="card card-hover overflow-hidden">
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0">
                      <Rocket size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">{p.name}</span>
                        <StatusBadge status={p.deploy_status} />
                        <span className="badge border border-white/10 bg-white/[0.04] capitalize text-bodi-muted">{p.runtime}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <a href={`/apps/${p.public_slug}/`} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-bodi-accent2 hover:underline">
                          <Globe2 size={12} className="shrink-0" />
                          <span className="truncate">/apps/{p.public_slug}/</span>
                          <ExternalLink size={11} className="shrink-0" />
                        </a>
                      </div>
                      {p.last_deploy_at && (
                        <div className="mt-1.5 text-[11px] text-bodi-muted">
                          {t('Last deployed:')} {new Date(p.last_deploy_at).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button className="btn-secondary text-xs" onClick={() => redeploy(p)} disabled={busy === p.id}>
                      {busy === p.id ? <Spinner /> : <RefreshCw size={14} />} {t('Redeploy')}
                    </button>
                    <Link to={`/servers/${p.id}`} className="btn-primary text-xs">
                      <Server size={14} /> {t('Manage')}
                    </Link>
                  </div>
                </div>
                {log?.id === p.id && (
                  <div className="border-t border-white/[0.06] bg-black/40 p-4">
                    <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-bodi-silver">{log.text}</pre>
                  </div>
                )}
              </div>
            </Reveal>
          ))}
        </div>
      )}
    </div>
  )
}
