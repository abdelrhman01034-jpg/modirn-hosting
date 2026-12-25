import React, { useEffect, useState } from 'react'
import { LayoutDashboard, Wand2, Play, Hammer, FolderTree, Info, Folder, FileText, Info as InfoIcon } from 'lucide-react'
import { $get, $post } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { Spinner } from '../../components/ui'
import type { Project } from '../../types'

export default function WorkspaceTab({ project }: { project: Project }) {
  const toast = useToast()
  const { t } = useTranslation()
  const [files, setFiles] = useState<any[]>([])
  const [detected, setDetected] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [output, setOutput] = useState<string | null>(null)

  const load = async () => {
    try {
      const [f, d] = await Promise.all([
        $get<any[]>(`/projects/${project.id}/files?path=.`),
        $get<any>(`/projects/${project.id}/detect`),
      ])
      setFiles(f); setDetected(d.detected)
    } catch (e: any) { toast.push(e.message, 'error') }
  }
  useEffect(() => { load() }, [project.id])

  const run = async (action: string) => {
    setBusy(action); setOutput(null)
    try {
      if (action === 'build') {
        const r = await $post<any>(`/projects/${project.id}/packages/run`, { command: project.build_command || 'echo "No build command configured"' })
        setOutput(r.output)
      } else {
        const r = await $post<any>(`/projects/${project.id}/start`)
        setOutput(JSON.stringify(r.result, null, 2))
      }
      toast.push(`${action} command executed`, 'success')
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(null) }
  }

  const configRows: [string, string][] = [
    [t('Runtime'), project.runtime],
    [t('Start command'), project.start_command || t('(runtime default)')],
    [t('Build command'), project.build_command || t('(none)')],
    [t('Working dir'), project.working_dir],
    [t('Port'), String(project.port)],
    [t('Auto-restart'), project.auto_restart ? t('enabled') : t('disabled')],
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0"><LayoutDashboard size={18} /></span>
        <div>
          <h2 className="text-base font-semibold text-white sm:text-lg">{t('Workspace')}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{t('Project overview, detected structure and build/start controls.')}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <FolderTree size={16} className="text-bodi-accent2" /> {t('Project structure')}
          </h3>
          {files.length === 0 ? (
            <div className="py-10 text-center text-sm text-bodi-muted">{t('No files found.')}</div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {files.map(f => (
                <div key={f.path} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/25 px-3 py-2.5 text-xs transition hover:border-white/[0.12]">
                  <span className="flex min-w-0 items-center gap-2 font-mono text-bodi-silver">
                    {f.is_dir ? <Folder size={14} className="shrink-0 text-bodi-accent2" /> : <FileText size={14} className="shrink-0 text-bodi-silver2" />}
                    <span className="truncate">{f.name}</span>
                  </span>
                  <span className="shrink-0 text-[10px] text-bodi-dim">{f.is_dir ? 'dir' : `${f.size} B`}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-bodi-accent/15 bg-bodi-accent/[0.05] p-3.5 text-xs">
            <Wand2 size={15} className="mt-0.5 shrink-0 text-bodi-accent2" />
            <div className="leading-relaxed text-bodi-muted">
              {t('Detected runtime:')} <span className="font-semibold capitalize text-bodi-accent2">{detected || t('detecting...')}</span>.{' '}
              {t('Configure manual overrides in Settings.')}
            </div>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">{t('Configuration')}</h3>
          <div className="space-y-0">
            {configRows.map(([k, v]) => (
              <div key={k} className="border-b border-white/[0.05] py-2.5 first:pt-0 last:border-0">
                <div className="text-[10px] uppercase tracking-[0.14em] text-bodi-dim">{k}</div>
                <div className="mt-1 break-all font-mono text-[11px] text-bodi-silver">{v}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <button className="btn-secondary flex-1 text-xs" onClick={() => run('build')} disabled={!!busy}>
              {busy === 'build' ? <Spinner /> : <Hammer size={14} />} {t('Build')}
            </button>
            <button className="btn-primary flex-1 text-xs" onClick={() => run('start')} disabled={!!busy}>
              {busy === 'start' ? <Spinner /> : <Play size={14} />} {t('Start')}
            </button>
          </div>
        </div>
      </div>

      {output && (
        <div className="terminal-shell">
          <div className="terminal-chrome">
            <span className="terminal-dot terminal-dot-red" />
            <span className="terminal-dot terminal-dot-amber" />
            <span className="terminal-dot terminal-dot-green" />
            <span className="ms-2 font-mono text-[11px] text-bodi-muted">{t('Output')}</span>
          </div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-[#e4e4e7]">{output}</pre>
        </div>
      )}

      <div className="flex items-start gap-2 text-xs leading-relaxed text-bodi-muted">
        <Info size={14} className="mt-0.5 shrink-0 text-bodi-silver2" />
        {t('Project structure detection scans for common entry points (main.py, index.js, package.json, composer.json, Cargo.toml, etc.) but never overrides your manual configuration.')}
      </div>
    </div>
  )
}
