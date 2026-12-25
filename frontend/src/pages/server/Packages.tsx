import React, { useEffect, useState } from 'react'
import { Package, Download, Trash2, Play, FileText, TerminalSquare, Boxes } from 'lucide-react'
import { $get, $post } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { Spinner } from '../../components/ui'

export default function PackagesTab({ projectId }: { projectId: number }) {
  const toast = useToast()
  const { t } = useTranslation()
  const [info, setInfo] = useState<any>(null)
  const [pkg, setPkg] = useState('')
  const [cmd, setCmd] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [output, setOutput] = useState<string | null>(null)

  const load = async () => {
    try { setInfo(await $get(`/projects/${projectId}/packages`)) }
    catch (e: any) { toast.push(e.message, 'error') }
  }
  useEffect(() => { load() }, [projectId])

  const run = async (action: string, body: any) => {
    setBusy(action); setOutput(null)
    try {
      const r = await $post<any>(`/projects/${projectId}/packages/${action}`, body)
      setOutput(r.output || '(no output)')
      toast.push(r.ok ? 'Command completed successfully' : 'Command failed — see output', r.ok ? 'success' : 'error')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(null) }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0"><Package size={18} /></span>
        <div>
          <h2 className="text-base font-semibold text-white sm:text-lg">{t('Packages & Dependencies')}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-bodi-muted">
            {t('Install, remove and inspect dependencies for {runtime} using {pm}.', {
              runtime: info?.runtime || '...',
              pm: info?.package_manager || t('no package manager'),
            })}
          </p>
        </div>
      </div>

      {!info ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: t('Package manager'), value: info.package_manager || '—', icon: Boxes },
              { label: t('Deps file'), value: info.deps_file || t('none detected'), icon: FileText },
              { label: t('Config files'), value: info.present_files.length ? info.present_files.join(', ') : t('none'), icon: TerminalSquare },
            ].map(c => (
              <div key={c.label} className="card p-4">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-bodi-muted">
                  <c.icon size={13} className="text-bodi-accent2" /> {c.label}
                </div>
                <div className="mt-2 break-all font-mono text-xs font-medium text-white">{c.value}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <Download size={16} className="text-bodi-accent2" /> {t('Install / remove')}
              </h3>
              <div>
                <label className="label">{t('Package name')}</label>
                <input className="input font-mono text-xs" placeholder="e.g. requests / express / serde" value={pkg} onChange={e => setPkg(e.target.value)} />
              </div>
              <div className="mt-4 flex gap-2">
                <button className="btn-primary flex-1" disabled={!!busy || !pkg.trim()} onClick={() => run('install', { package: pkg })}>
                  {busy === 'install' ? <Spinner /> : <Download size={15} />} {t('Install')}
                </button>
                <button className="btn-danger flex-1" disabled={!!busy || !pkg.trim()} onClick={() => run('uninstall', { package: pkg })}>
                  {busy === 'uninstall' ? <Spinner /> : <Trash2 size={15} />} {t('Remove')}
                </button>
              </div>
              <div className="mt-4 border-t border-white/[0.06] pt-4">
                <button className="btn-secondary w-full" disabled={!!busy} onClick={() => run('install', {})}>
                  {busy === 'install-all' ? <Spinner /> : <FileText size={15} />} {t('Install from dependency file')}
                </button>
                <p className="mt-2 text-[11px] leading-relaxed text-bodi-muted">
                  {t('Detects requirements.txt, package.json, composer.json, Gemfile, go.mod and more.')}
                </p>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <TerminalSquare size={16} className="text-bodi-accent2" /> {t('Run build command')}
              </h3>
              <div>
                <label className="label">{t('Whitelisted command')}</label>
                <input className="input font-mono text-xs" placeholder="npm install && npm run build" value={cmd} onChange={e => setCmd(e.target.value)} />
                <p className="mt-2 text-[11px] leading-relaxed text-bodi-muted">
                  {t('For arbitrary shell access, use the CONSOLE tab. This endpoint only allows known build/package tools.')}
                </p>
              </div>
              <button className="btn-secondary mt-4 w-full" disabled={!!busy || !cmd.trim()} onClick={() => run('run', { command: cmd })}>
                {busy === 'run' ? <Spinner /> : <Play size={15} />} {t('Run command')}
              </button>
            </div>
          </div>

          {info.deps_content && (
            <div className="terminal-shell">
              <div className="terminal-chrome">
                <span className="terminal-dot terminal-dot-red" />
                <span className="terminal-dot terminal-dot-amber" />
                <span className="terminal-dot terminal-dot-green" />
                <span className="ms-2 font-mono text-[11px] text-bodi-muted">{info.deps_file}</span>
              </div>
              <pre className="max-h-72 overflow-auto p-4 font-mono text-xs leading-relaxed text-[#e4e4e7]">{info.deps_content}</pre>
            </div>
          )}

          {output && (
            <div className="terminal-shell">
              <div className="terminal-chrome">
                <span className="terminal-dot terminal-dot-red" />
                <span className="terminal-dot terminal-dot-amber" />
                <span className="terminal-dot terminal-dot-green" />
                <span className="ms-2 font-mono text-[11px] text-bodi-muted">{t('Command output')}</span>
              </div>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-[#e4e4e7]">{output}</pre>
            </div>
          )}
        </>
      )}
    </div>
  )
}
