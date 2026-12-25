import React, { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Server, ArrowRight, ArrowLeft, Sparkles, Check, Boxes, Settings2, Rocket, Info } from 'lucide-react'
import { $get, $post } from '../lib/api'
import { useToast } from '../lib/toast'
import { useTranslation } from '../lib/languages'
import { Spinner, StatusBadge, PageHeader } from '../components/ui'

export default function CreateServer() {
  const navigate = useNavigate()
  const toast = useToast()
  const { t, dir } = useTranslation()
  const [name, setName] = useState('')
  const [runtime, setRuntime] = useState('static')
  const [description, setDescription] = useState('')
  const [startCommand, setStartCommand] = useState('')
  const [buildCommand, setBuildCommand] = useState('')
  const [runtimes, setRuntimes] = useState<any[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    $get<any>('/projects/runtimes').then(r => {
      setRuntimes(r.runtimes || [])
    }).catch(e => toast.push(e.message, 'error'))
  }, [])

  const selectRuntime = (id: string) => {
    setRuntime(id)
    const r = runtimes.find(x => x.id === id)
    if (r) {
      setStartCommand(r.default_start || '')
      setBuildCommand(r.build || '')
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const p = await $post<any>('/projects', {
        name, runtime, description: description || undefined,
        start_command: startCommand || undefined,
        build_command: buildCommand || undefined,
      })
      toast.push(`Server "${p.name}" created`, 'success')
      navigate(`/servers/${p.id}`)
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(false) }
  }

  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight
  const selected = runtimes.find(r => r.id === runtime)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        eyebrow={t('Control Panel')}
        title={t('Create a new server')}
        subtitle={t("Choose a runtime. We'll scaffold a starter project for you automatically.")}
        icon={<Rocket size={20} />}
        actions={
          <Link to="/servers" className="btn-secondary text-xs">
            {t('All servers')}
          </Link>
        }
      />

      {/* Steps indicator */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-bodi-muted">
        {[
          { n: '1', label: t('Server details') },
          { n: '2', label: t('Choose runtime') },
          { n: '3', label: t('Startup configuration') },
        ].map((s, i) => (
          <React.Fragment key={s.n}>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-bodi-accent/15 text-[9px] font-bold text-bodi-accent2">{s.n}</span>
              {s.label}
            </span>
            {i < 2 && <span className="hidden h-px w-6 bg-white/10 sm:block" />}
          </React.Fragment>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-5">
        {/* Details */}
        <section className="card relative overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
          <h2 className="mb-5 flex items-center gap-2.5 text-base font-semibold text-white">
            <span className="icon-tile h-8 w-8"><Server size={16} /></span>
            {t('Server details')}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="server-name">{t('Server name')}</label>
              <input
                id="server-name"
                className="input"
                placeholder="my-awesome-app"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label" htmlFor="server-desc">{t('Description (optional)')}</label>
              <input
                id="server-desc"
                className="input"
                placeholder={t('What does this server do?')}
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
            </div>
          </div>
        </section>

        {/* Runtime */}
        <section className="card relative overflow-hidden p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2.5 text-base font-semibold text-white">
                <span className="icon-tile h-8 w-8 text-bodi-accent2"><Sparkles size={16} /></span>
                {t('Choose runtime')}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-bodi-muted">
                {t('Availability is detected from the underlying host. Runtime adapters are modular.')}
              </p>
            </div>
            {selected && (
              <span className="hidden shrink-0 rounded-full border border-bodi-accent/25 bg-bodi-accent/10 px-3 py-1 text-[11px] font-medium text-bodi-accent2 sm:inline-flex">
                {selected.label}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {runtimes.map(r => {
              const active = runtime === r.id
              return (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => r.available ? selectRuntime(r.id) : toast.push(r.reason ? `${r.label}: ${r.reason}` : `${r.label} runtime is not installed on this host`, 'error')}
                  className={`group relative overflow-hidden rounded-xl border p-3.5 text-start transition-all duration-200 ${
                    active
                      ? 'border-bodi-accent/60 bg-bodi-accent/[0.09] shadow-[0_0_0_1px_rgba(255,45,63,0.18),0_18px_40px_-24px_rgba(255,45,63,0.65)]'
                      : 'border-white/[0.07] bg-white/[0.02] hover:border-bodi-accent/30 hover:bg-white/[0.04]'
                  } ${!r.available ? 'opacity-45' : ''}`}
                >
                  {active && (
                    <span className="absolute end-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-bodi-accent text-white shadow-[0_0_14px_rgba(255,45,63,0.7)]">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                  <span className={`mb-3 flex h-9 w-9 items-center justify-center rounded-lg border transition ${active ? 'border-bodi-accent/30 bg-bodi-accent/15 text-bodi-accent2' : 'border-white/[0.07] bg-white/[0.03] text-bodi-muted group-hover:text-white'}`}>
                    <Boxes size={17} />
                  </span>
                  <div className="pr-5 font-semibold text-sm text-white">{r.label}</div>
                  <div className="mt-1 truncate text-[10px] text-bodi-muted">
                    {r.package_manager ? `pkg: ${r.package_manager}` : t('No package manager')}
                  </div>
                  <div className="mt-2.5">
                    <StatusBadge status={r.available ? 'running' : 'stopped'} />
                    {!r.available && r.reason ? <div className="mt-1 text-[10px] text-rose-300/80 line-clamp-2">{r.reason}</div> : null}
                  </div>
                </button>
              )
            })}
            {runtimes.length === 0 && (
              <div className="col-span-full flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs text-bodi-muted">
                <Spinner /> {t('Loading...')}
              </div>
            )}
          </div>
        </section>

        {/* Startup config */}
        <section className="card relative overflow-hidden p-5 sm:p-6">
          <h2 className="flex flex-wrap items-center gap-2.5 text-base font-semibold text-white">
            <span className="icon-tile h-8 w-8"><Settings2 size={16} /></span>
            {t('Startup configuration')}
            <span className="text-xs font-normal text-bodi-muted">{t("(optional — we'll use runtime defaults)")}</span>
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="start-cmd">{t('Start command')}</label>
              <input
                id="start-cmd"
                className="input font-mono text-xs"
                placeholder={selected?.default_start || 'e.g. npm start'}
                value={startCommand}
                onChange={e => setStartCommand(e.target.value)}
              />
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-bodi-muted">
                <Info size={12} className="mt-0.5 shrink-0" />
                <span>
                  {t('Use {port} to inject the assigned port. Env var PORT is also set.', { port: '{port}' })}
                </span>
              </p>
            </div>
            <div>
              <label className="label" htmlFor="build-cmd">{t('Build command')}</label>
              <input
                id="build-cmd"
                className="input font-mono text-xs"
                placeholder="e.g. npm install"
                value={buildCommand}
                onChange={e => setBuildCommand(e.target.value)}
              />
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          <button type="button" className="btn-secondary" onClick={() => navigate('/servers')}>
            {t('Cancel')}
          </button>
          <button type="submit" className="btn-primary !min-h-[44px] px-6" disabled={busy || !name.trim()}>
            {busy ? (
              <>
                <Spinner /> {t('Creating...')}
              </>
            ) : (
              <>
                {t('Create server')} <Arrow size={16} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
