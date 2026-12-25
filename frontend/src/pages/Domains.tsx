import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Globe2, Plus, ExternalLink, Trash2, Server, ShieldCheck } from 'lucide-react'
import { $get, $delete } from '../lib/api'
import { useToast } from '../lib/toast'
import { useTranslation } from '../lib/languages'
import { Loading, EmptyState, PageHeader, Reveal } from '../components/ui'
import type { Project } from '../types'

export default function Domains() {
  const toast = useToast()
  const { t } = useTranslation()
  const [projects, setProjects] = useState<Project[]>([])
  const [domains, setDomains] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const ps = await $get<Project[]>('/projects')
        setProjects(ps)
        const all = await Promise.all(ps.map(p => $get<any[]>(`/projects/${p.id}/domains`).catch(() => [])))
        setDomains(all.flat().map((d, i) => ({ ...d, project: ps.flatMap((p, j) => Array(all[j].length).fill(p))[i] })))
      } catch (e: any) { toast.push(e.message, 'error') }
      finally { setLoading(false) }
    })()
  }, [])

  const remove = async (d: any) => {
    try {
      await $delete(`/projects/${d.project_id}/domains/${d.id}`)
      toast.push('Domain removed', 'success')
      setDomains(ds => ds.filter(x => x.id !== d.id))
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  if (loading) return <Loading />

  const steps = [
    t("Add the domain in your server's Settings → Custom domains."),
    t('Create an A record pointing to your BODI HOSTING server IP.'),
    t('Configure your reverse proxy (Nginx/Caddy) to route the hostname to the project port. See README.'),
    t("Enable HTTPS with Let's Encrypt / Caddy automatic certificates."),
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('Control Panel')}
        title={t('Domains')}
        subtitle={t('Custom domains attached to your projects.')}
        icon={<Globe2 size={20} />}
        actions={
          <Link to="/servers" className="btn-secondary text-xs">
            <Server size={14} /> {t('Servers')}
          </Link>
        }
      />

      {domains.length === 0 ? (
        <EmptyState
          icon={<Globe2 size={28} />}
          title={t('No custom domains')}
          description={t("Add a domain from your server's Settings tab, then point its DNS records to this server.")}
          action={<Link to="/servers" className="btn-primary">{t('Go to servers')}</Link>}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-white/[0.05]">
            {domains.map((d, i) => (
              <Reveal key={d.id} delay={Math.min(i * 40, 200)}>
                <div className="flex flex-col gap-3 p-4 transition hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="icon-tile h-10 w-10 shrink-0 text-bodi-accent2">
                      <Globe2 size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-mono text-sm font-medium text-white">{d.hostname}</div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-bodi-muted">
                        <span>
                          {t('Project:')}{' '}
                          <Link to={`/servers/${d.project_id}`} className="text-bodi-accent2 hover:underline">
                            {d.project?.name || `#${d.project_id}`}
                          </Link>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck size={12} className={d.ssl_status === 'active' ? 'text-emerald-300' : ''} />
                          {t('SSL:')} {d.ssl_status}
                        </span>
                        <span>{t('Verified:')} {d.verified ? 'yes' : 'no'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a href={`http://${d.hostname}`} target="_blank" rel="noreferrer" className="btn-secondary text-xs">
                      <ExternalLink size={14} /> {t('Visit')}
                    </a>
                    <button className="btn-danger !px-2.5" onClick={() => remove(d)} title={t('Delete')} aria-label={t('Delete')}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      )}

      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -end-10 -top-14 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(255,45,63,0.14),transparent_70%)]" />
        <h3 className="relative flex items-center gap-2.5 text-base font-semibold text-white">
          <span className="icon-tile icon-tile-accent h-8 w-8"><Plus size={16} /></span>
          {t('Connecting a domain')}
        </h3>
        <ol className="relative mt-4 space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-bodi-muted">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-[11px] font-bold text-bodi-silver">
                {i + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
