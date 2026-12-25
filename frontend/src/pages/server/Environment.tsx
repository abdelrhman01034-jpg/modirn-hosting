import React, { useEffect, useState } from 'react'
import { KeyRound, Plus, Eye, EyeOff, Trash2, Save, AlertTriangle, Lock, RotateCcw } from 'lucide-react'
import { $get, $post, $patch, $delete } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { ConfirmDialog, Spinner } from '../../components/ui'
import type { EnvVar } from '../../types'

export default function EnvironmentTab({ projectId, onRestart }: { projectId: number; onRestart: () => void }) {
  const toast = useToast()
  const { t } = useTranslation()
  const [vars, setVars] = useState<EnvVar[]>([])
  const [loading, setLoading] = useState(true)
  const [show, setShow] = useState<Record<number, boolean>>({})
  const [newKey, setNewKey] = useState('')
  const [newValue, setNewValue] = useState('')
  const [newSecret, setNewSecret] = useState(true)
  const [edits, setEdits] = useState<Record<number, string>>({})
  const [confirm, setConfirm] = useState<EnvVar | null>(null)

  const base = `/projects/${projectId}/env`
  const load = async () => {
    try { setVars(await $get<EnvVar[]>(base)); setEdits({}) }
    catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [projectId])

  const add = async () => {
    if (!newKey.trim()) return
    try {
      await $post(base, { key: newKey.trim(), value: newValue, is_secret: newSecret })
      toast.push('Environment variable added. Restart the server to apply.', 'success')
      setNewKey(''); setNewValue(''); load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const save = async (v: EnvVar) => {
    if (edits[v.id] === undefined) return
    try {
      await $patch(`${base}/${v.id}`, { value: edits[v.id] })
      toast.push(`${v.key} updated. Restart to apply.`, 'success')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const remove = async () => {
    if (!confirm) return
    try { await $delete(`${base}/${confirm.id}`); toast.push('Variable deleted', 'success'); setConfirm(null); load() }
    catch (e: any) { toast.push(e.message, 'error') }
  }

  if (loading) return <div className="flex justify-center py-16"><Spinner /></div>

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0"><KeyRound size={18} /></span>
        <div>
          <h2 className="text-base font-semibold text-white sm:text-lg">{t('Environment Variables')}</h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-bodi-muted">
            {t('Secrets are masked in API responses and never written to logs. Changes require a server restart.')}
          </p>
        </div>
      </div>

      {/* Add variable */}
      <div className="card relative overflow-hidden p-4 sm:p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-bodi-accent/50 to-transparent" />
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
          <Plus size={15} className="text-bodi-accent2" /> {t('Add variable')}
        </h3>
        <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-end">
          <div>
            <label className="label">{t('Key')}</label>
            <input className="input font-mono text-xs" placeholder="DATABASE_URL" value={newKey} onChange={e => setNewKey(e.target.value)} />
          </div>
          <div>
            <label className="label">{t('Value')}</label>
            <input className="input font-mono text-xs" type="password" placeholder="secret value" value={newValue} onChange={e => setNewValue(e.target.value)} />
          </div>
          <label className="flex cursor-pointer items-center gap-2 pb-1 text-xs text-bodi-muted sm:pb-3">
            <input type="checkbox" className="accent-bodi-accent" checked={newSecret} onChange={e => setNewSecret(e.target.checked)} />
            {t('Secret')}
          </label>
          <button className="btn-primary" onClick={add}><Plus size={16} /> {t('Add')}</button>
        </div>
      </div>

      {/* Variables */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.015] px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-white">
            <Lock size={14} className="text-bodi-accent2" />
            {t('Configured variables')}
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-bodi-muted">{vars.length}</span>
          </span>
        </div>
        {vars.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-bodi-muted">{t('No environment variables yet.')}</div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {vars.map(v => (
              <div key={v.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 sm:w-1/4">
                  <div className="truncate font-mono text-xs font-semibold text-bodi-accent2">{v.key}</div>
                  {v.is_secret && (
                    <span className="badge mt-1.5 border border-bodi-accent/20 bg-bodi-accent/10 text-[10px] text-bodi-accent2">
                      <Lock size={9} /> {t('secret')}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 gap-2">
                  <input
                    className="input min-w-0 flex-1 font-mono text-xs"
                    type={show[v.id] ? 'text' : 'password'}
                    value={edits[v.id] ?? v.value}
                    onChange={e => setEdits({ ...edits, [v.id]: e.target.value })}
                  />
                  <button
                    className="btn-secondary !px-2.5"
                    onClick={() => setShow({ ...show, [v.id]: !show[v.id] })}
                    title="Show/hide"
                    aria-label="Show/hide"
                  >
                    {show[v.id] ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <div className="flex shrink-0 gap-2">
                  {edits[v.id] !== undefined && edits[v.id] !== v.value && (
                    <button className="btn-primary text-xs" onClick={() => save(v)}>
                      <Save size={14} /> {t('Save')}
                    </button>
                  )}
                  <button className="btn-danger !px-2.5" onClick={() => setConfirm(v)} title={t('Delete')} aria-label={t('Delete')}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.045] p-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div>
            <div className="text-sm font-medium text-amber-100">{t('Restart required')}</div>
            <div className="mt-0.5 text-xs leading-relaxed text-bodi-muted">
              {t('Environment variables are injected when a process starts. Restart your server for changes to take effect.')}
            </div>
          </div>
        </div>
        <button className="btn-secondary shrink-0 text-xs" onClick={onRestart}>
          <RotateCcw size={14} /> {t('Restart server')}
        </button>
      </div>

      {confirm && (
        <ConfirmDialog
          title={t('Delete variable?')}
          danger
          confirmLabel={t('Delete')}
          message={`Remove ${confirm.key}?`}
          onConfirm={remove}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
