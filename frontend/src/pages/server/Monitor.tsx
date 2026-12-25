import React, { useEffect, useState } from 'react'
import { Activity, Cpu, MemoryStick, Timer, RefreshCw, Layers, CheckCircle2 } from 'lucide-react'
import { $get } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { PageHeader, StatCard } from '../../components/ui'

export default function MonitorTab({ projectId }: { projectId: number }) {
  const toast = useToast()
  const { t } = useTranslation()
  const [stats, setStats] = useState<any>(null)
  const [history, setHistory] = useState<{ cpu: number; mem: number }[]>([])

  const load = async () => {
    try {
      const s = await $get<any>(`/projects/${projectId}/stats`)
      setStats(s)
      setHistory(h => [...h.slice(-39), { cpu: s.cpu_percent || 0, mem: s.memory_mb || 0 }])
    } catch (e: any) { toast.push(e.message, 'error') }
  }
  useEffect(() => {
    load()
    const timer = setInterval(load, 2000)
    return () => clearInterval(timer)
  }, [projectId])

  if (!stats) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-bodi-muted">
        <div className="loader-ring" />
        <span className="text-xs uppercase tracking-[0.2em]">{t('Loading metrics...')}</span>
      </div>
    )
  }

  const cards = [
    { label: t('Status'), value: stats.running ? t('Running') : t('Stopped'), icon: <Activity size={18} />, sub: stats.pid ? `PID ${stats.pid}` : t('No process'), tone: stats.running ? 'success' : 'accent' },
    { label: t('CPU usage'), value: `${stats.cpu_percent}%`, icon: <Cpu size={18} />, sub: `${t('Limit')} ${stats.limits?.max_cpu_percent}%`, tone: 'info' },
    { label: t('Memory'), value: `${stats.memory_mb} MB`, icon: <MemoryStick size={18} />, sub: `${t('Limit')} ${stats.limits?.max_ram_mb} MB`, tone: 'silver' },

    { label: t('Threads'), value: stats.threads || 0, icon: <Layers size={18} />, sub: t('Process threads'), tone: 'accent' },
    { label: t('Uptime'), value: formatUptime(stats.uptime_seconds || 0), icon: <Timer size={18} />, sub: t('Current run'), tone: 'silver' },
  ] as const

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Resource Monitor')}
        subtitle={t('Live process metrics, refreshed every 2 seconds.')}
        icon={<Activity size={20} />}
        actions={
          <button className="btn-secondary text-xs" onClick={load}><RefreshCw size={14} /> {t('Refresh')}</button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(c => (
          <StatCard key={c.label} label={c.label} value={c.value} hint={c.sub} icon={c.icon} tone={c.tone} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cpu size={15} className="text-bodi-accent2" /> {t('CPU history (%)')}
            </h3>
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] text-bodi-silver">
              {stats.cpu_percent}%
            </span>
          </div>
          <Sparkline data={history.map(h => h.cpu)} color="#ff2d3f" max={100} id="cpu" t={t} />
        </div>
        <div className="card overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <MemoryStick size={15} className="text-bodi-silver" /> {t('Memory history (MB)')}
            </h3>
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] text-bodi-silver">
              {stats.memory_mb} MB
            </span>
          </div>
          <Sparkline data={history.map(h => h.mem)} color="#c9ced8" max={stats.limits?.max_ram_mb || 512} id="mem" t={t} />
        </div>
      </div>

      {stats.running && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] px-4 py-3 text-xs text-emerald-200/90">
          <CheckCircle2 size={15} className="text-emerald-300" />
          {t('Running')} · PID {stats.pid || '—'} · {t('Uptime')} {formatUptime(stats.uptime_seconds || 0)}
        </div>
      )}
    </div>
  )
}

function Sparkline({ data, color, max, id, t }: { data: number[]; color: string; max: number; id: string; t: (key: string) => string }) {
  if (data.length < 2) {
    return <div className="flex h-32 items-center justify-center text-xs text-bodi-muted">{t('Collecting data...')}</div>
  }
  const w = 100, h = 40
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - Math.min(1, v / Math.max(max, 1)) * h}`).join(' ')
  return (
    <div className="h-32">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map(y => (
          <line key={y} x1="0" x2={w} y1={h * y} y2={h * y} stroke="rgba(255,255,255,0.05)" strokeWidth="0.2" />
        ))}
        <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`url(#spark-${id})`} />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <div className="mt-2 flex justify-between text-[10px] text-bodi-dim"><span>{t('40s ago')}</span><span>{t('now')}</span></div>
    </div>
  )
}

function formatUptime(s: number) {
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}
