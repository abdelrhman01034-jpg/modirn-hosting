import React, { useEffect, useState } from 'react'
import { ScrollText, RefreshCw, Download, Search, Radio } from 'lucide-react'
import { $get } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { Spinner } from '../../components/ui'

export default function LogsTab({ projectId }: { projectId: number }) {
  const toast = useToast()
  const { t } = useTranslation()
  const [logs, setLogs] = useState('')
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [follow, setFollow] = useState(true)

  const load = async () => {
    try { const r = await $get<{ logs: string }>(`/projects/${projectId}/logs?tail=800`); setLogs(r.logs || '') }
    catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [projectId])
  useEffect(() => {
    if (!follow) return
    const timer = setInterval(load, 3000)
    return () => clearInterval(timer)
  }, [follow, projectId])

  const lines = logs.split('\n')
  const filtered = filter ? lines.filter(l => l.toLowerCase().includes(filter.toLowerCase())) : lines

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0"><ScrollText size={18} /></span>
          <div>
            <h2 className="text-base font-semibold text-white sm:text-lg">{t('Server Logs')}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{t('Combined stdout/stderr, build output and lifecycle events.')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-bodi-muted" />
            <input
              className="input !min-h-[38px] w-44 py-1.5 ps-8 text-xs"
              placeholder={t('Filter logs...')}
              value={filter}
              onChange={e => setFilter(e.target.value)}
            />
          </div>
          <button className="btn-secondary text-xs" onClick={load}><RefreshCw size={14} /> {t('Refresh')}</button>
          <a
            className="btn-secondary text-xs"
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(logs)}`}
            download={`project-${projectId}-logs.txt`}
          >
            <Download size={14} /> {t('Download')}
          </a>
          <button
            type="button"
            onClick={() => setFollow(v => !v)}
            className={`btn text-xs ${follow ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-white/[0.03] text-bodi-muted'}`}
            aria-pressed={follow}
          >
            <span className={`status-dot ${follow ? 'status-running' : 'status-stopped'}`} />
            {t('Live')}
          </button>
        </div>
      </div>

      <div className="terminal-shell">
        <div className="terminal-chrome">
          <span className="terminal-dot terminal-dot-red" />
          <span className="terminal-dot terminal-dot-amber" />
          <span className="terminal-dot terminal-dot-green" />
          <span className="ms-2 font-mono text-[11px] text-bodi-muted">project-{projectId} / logs</span>
          <span className="ms-auto inline-flex items-center gap-1.5 font-mono text-[10px] text-bodi-dim">
            <Radio size={10} className={follow ? 'text-emerald-300' : ''} />
            {filtered.length} {t('lines')}
          </span>
        </div>
        <div className="h-[min(65vh,650px)] overflow-auto bg-[#050507] p-4 font-mono text-xs leading-6">
          {loading ? (
            <div className="flex justify-center py-16"><Spinner /></div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-bodi-muted">{t('No logs yet. Start the server to generate output.')}</div>
          ) : (
            filtered.map((line, i) => {
              const lower = line.toLowerCase()
              const color = lower.includes('error') || lower.includes('fail') || lower.includes('traceback')
                ? 'text-rose-300'
                : lower.includes('warn')
                  ? 'text-amber-300'
                  : lower.includes('start') || lower.includes('success') || lower.includes('deploy')
                    ? 'text-emerald-300'
                    : 'text-[#d4d4d8]'
              return (
                <div key={i} className={`flex gap-3 rounded px-1 hover:bg-white/[0.025] ${color}`}>
                  <span className="w-8 shrink-0 select-none text-end text-[10px] leading-6 text-white/15">{i + 1}</span>
                  <span className="min-w-0 whitespace-pre-wrap break-words">{line || '\u00a0'}</span>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
