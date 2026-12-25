import React, { useEffect, useState } from 'react'
import { Settings2, Save, RotateCcw, Rocket, ExternalLink, Globe2, Globe, ShieldAlert, Plus, Trash2, Info } from 'lucide-react'
import { $get, $patch, $post, $delete } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { StatusBadge, Spinner } from '../../components/ui'
import type { Project } from '../../types'

export default function SettingsTab({ project, onUpdate, onAction }: {
  project: Project; onUpdate: (p: Project) => void; onAction: (a: string) => void
}) {
  const toast = useToast()
  const { t } = useTranslation()
  const [form, setForm] = useState({
    name: project.name, description: project.description || '',
    start_command: project.start_command || '', build_command: project.build_command || '',
    entry_file: project.entry_file || '', working_dir: project.working_dir,
    auto_restart: project.auto_restart,
  })
  const [saving, setSaving] = useState(false)
  const [domain, setDomain] = useState('')
  const [domains, setDomains] = useState<any[]>([])
  const [busyDeploy, setBusyDeploy] = useState(false)
  const [lastDeploy, setLastDeploy] = useState<string | null>(null)

  useEffect(() => { $get_domains() }, [project.id])
  const $get_domains = async () => {
    try { setDomains(await $get<any[]>(`/projects/${project.id}/domains`)) } catch { /* noop */ }
  }

  const save = async () => {
    setSaving(true)
    try {
      const p = await $patch<Project>(`/projects/${project.id}`, form)
      onUpdate(p)
      toast.push(t('Settings saved'), 'success')
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setSaving(false) }
  }

  const deploy = async () => {
    setBusyDeploy(true)
    try {
      const r = await $post<any>(`/projects/${project.id}/deploy`)
      setLastDeploy(r.log)
      onUpdate({ ...project, deploy_status: 'deployed' })
      toast.push(t('Deployment complete'), 'success')
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusyDeploy(false) }
  }

  const addDomain = async () => {
    if (!domain.trim()) return
    try {
      await $post(`/projects/${project.id}/domains`, { hostname: domain })
      toast.push('Domain added. Configure DNS to point to this server.', 'success')
      setDomain(''); $get_domains()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const removeDomain = async (id: number) => {
    try { await $delete(`/projects/${project.id}/domains/${id}`); toast.push('Domain removed', 'success'); $get_domains() }
    catch (e: any) { toast.push(e.message, 'error') }
  }

  const publicUrl = `${location.origin}/apps/${project.public_slug}/`

  const inputCls = 'input'

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0"><Settings2 size={18} /></span>
        <div>
          <h2 className="text-base font-semibold text-white sm:text-lg">{t('Workspace & Settings')}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{t('Configure how your project is started, built and exposed publicly.')}</p>
        </div>
      </div>

      {/* General settings */}
      <div className="card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">{t('Display name')}</label>
            <input className={inputCls} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('Runtime')}</label>
            <input className={`${inputCls} opacity-60`} value={project.runtime} disabled />
            <p className="mt-1 text-[10px] text-bodi-muted">{t('Runtime is set at creation. Create a new server to change it.')}</p>
          </div>
          <div className="sm:col-span-2">
            <label className="label">{t('Description')}</label>
            <input className={inputCls} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('Start command')}</label>
            <input className={`${inputCls} font-mono text-xs`} value={form.start_command} onChange={e => setForm({ ...form, start_command: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('Build command')}</label>
            <input className={`${inputCls} font-mono text-xs`} value={form.build_command} onChange={e => setForm({ ...form, build_command: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('Working directory')}</label>
            <input className={`${inputCls} font-mono text-xs`} value={form.working_dir} onChange={e => setForm({ ...form, working_dir: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('Startup file')}</label>
            <input className={`${inputCls} font-mono text-xs`} placeholder="main.py / index.js ..." value={form.entry_file} onChange={e => setForm({ ...form, entry_file: e.target.value })} />
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-bodi-muted">
          <input type="checkbox" className="accent-bodi-accent" checked={form.auto_restart} onChange={e => setForm({ ...form, auto_restart: e.target.checked })} />
          {t('Auto-restart on crash / after reboot (where supported)')}
        </label>

        <div className="mt-5 flex justify-end border-t border-white/[0.06] pt-4">
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? <Spinner /> : <Save size={16} />} {t('Save settings')}
          </button>
        </div>
      </div>

      {/* Public deployment */}
      <div className="card p-5">
        <h3 className="mb-4 flex items-center gap-2.5 text-sm font-semibold text-white">
          <span className="icon-tile icon-tile-accent h-8 w-8"><Rocket size={15} /></span>
          {t('Public deployment')}
        </h3>
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <div className="panel-inset p-3.5">
            <div className="text-xs text-bodi-muted">{t('Deployment status')}</div>
            <div className="mt-2"><StatusBadge status={project.deploy_status} /></div>
          </div>
          <div className="panel-inset p-3.5">
            <div className="text-xs text-bodi-muted">{t('Public URL')}</div>
            <a href={publicUrl} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 truncate text-xs font-medium text-bodi-accent2 hover:underline">
              <span className="truncate">{publicUrl}</span>
              <ExternalLink size={12} className="shrink-0" />
            </a>
          </div>
        </div>
        <button className="btn-primary" onClick={deploy} disabled={busyDeploy}>
          {busyDeploy ? <Spinner /> : <Rocket size={16} />} {t('Deploy now')}
        </button>
        {lastDeploy && (
          <pre className="mt-4 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-[#050507] p-3.5 font-mono text-[11px] leading-relaxed text-[#d4d4d8]">{lastDeploy}</pre>
        )}
      </div>

      {/* Custom domains */}
      <div className="card p-5">
        <h3 className="mb-4 flex items-center gap-2.5 text-sm font-semibold text-white">
          <span className="icon-tile h-8 w-8 text-bodi-silver"><Globe2 size={15} /></span>
          {t('Custom domains')}
        </h3>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input className={inputCls} placeholder="www.example.com" value={domain} onChange={e => setDomain(e.target.value)} />
          <button className="btn-secondary shrink-0" onClick={addDomain}><Plus size={15} /> {t('Add domain')}</button>
        </div>
        {domains.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-xs text-bodi-muted">
            <Globe size={15} className="text-bodi-dim" /> {t('No custom domains configured.')}
          </div>
        ) : (
          <div className="space-y-2">
            {domains.map(d => (
              <div key={d.id} className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-black/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="icon-tile h-8 w-8 shrink-0 text-bodi-accent2"><Globe2 size={15} /></span>
                  <div className="min-w-0">
                    <div className="truncate font-mono text-sm text-white">{d.hostname}</div>
                    <div className="mt-0.5 text-[10px] text-bodi-muted">SSL: {d.ssl_status} · Verified: {d.verified ? 'yes' : 'no'}</div>
                  </div>
                </div>
                <button className="btn-danger shrink-0 text-xs" onClick={() => removeDomain(d.id)}>
                  <Trash2 size={13} /> {t('Remove')}
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-bodi-muted">
          <Info size={12} className="mt-0.5 shrink-0" />
          {t('Add an A/AAAA record pointing to this server. TLS certificates are managed at the infrastructure layer (Caddy/Let\'s Encrypt recommended).')}
        </p>
      </div>

      {/* Danger zone */}
      <div className="relative overflow-hidden rounded-2xl border border-rose-500/20 bg-[linear-gradient(180deg,rgba(255,45,63,0.06),rgba(8,8,12,0.6))] p-5">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-200">
          <ShieldAlert size={16} /> {t('Danger zone')}
        </h3>
        <p className="mb-4 text-xs leading-relaxed text-bodi-muted">
          {t('Restart deletes in-memory process state and reloads environment variables.')}
        </p>
        <button className="btn-danger" onClick={() => onAction('restart')}>
          <RotateCcw size={15} /> {t('Restart server')}
        </button>
      </div>
    </div>
  )
}
