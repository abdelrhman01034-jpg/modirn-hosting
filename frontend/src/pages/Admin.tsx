import React, { useEffect, useState } from 'react'
import {
  Users, Server, Activity, ShieldCheck, ScrollText, Plus, Trash2, Ban, CheckCircle2,
  Cpu, MemoryStick, HardDrive, RefreshCw, Play, Square, Clock, Send, UserPlus, X, Pencil, KeyRound, FolderOpen
} from 'lucide-react'
import { $get, $post, $patch, $delete } from '../lib/api'
import { useToast } from '../lib/toast'
import { useTranslation } from '../lib/languages'
import { Loading, StatusBadge, ConfirmDialog, Spinner, PageHeader, StatCard, ProgressBar } from '../components/ui'

type UserRow = any

export default function Admin() {
  const toast = useToast()
  const { t } = useTranslation()
  const [stats, setStats] = useState<any>(null)
  const [users, setUsers] = useState<UserRow[]>([])
  const [projects, setProjects] = useState<any[]>([])
  const [activity, setActivity] = useState<any[]>([])
  const [tab, setTab] = useState('overview')
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ password: '', duration_days: 30, max_projects: 3, storage_limit_gb: 1 })
  const [confirm, setConfirm] = useState<{ type: 'user' | 'project'; id: number; name: string; details?: any } | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tgUsername, setTgUsername] = useState<string>('Body_beh1')
  const [tgUrl, setTgUrl] = useState<string>('https://t.me/Body_beh1')
  const [editUser, setEditUser] = useState<UserRow | null>(null)
  const [editForm, setEditForm] = useState<any>({})
  const [userProjects, setUserProjects] = useState<any[] | null>(null)
  const [userProjectsOwner, setUserProjectsOwner] = useState<UserRow | null>(null)

  useEffect(() => {
    async function fetchSettings() {
      try {
        const settings = await $get('/admin/website-settings')
        setTgUsername(settings.telegram_username || 'Body_beh1')
        setTgUrl(settings.telegram_direct_url || 'https://t.me/Body_beh1')
      } catch { /* keep defaults */ }
    }
    fetchSettings()
  }, [])

  const load = async () => {
    try {
      const [s, u, p, a] = await Promise.all([
        $get('/admin/stats'), $get<any[]>('/admin/users/detail'), $get<any[]>('/admin/projects'), $get<any[]>('/admin/activity'),
      ])
      setStats(s); setUsers(u); setProjects(p); setActivity(a)
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load(); const timer = setInterval(load, 8000); return () => clearInterval(timer) }, [])

  const createUser = async () => {
    setBusy(true)
    try {
      await $post('/admin/users', {
        password: form.password,
        duration_days: Number(form.duration_days),
        max_projects: Number(form.max_projects),
        storage_limit_gb: Number(form.storage_limit_gb),
      })
      toast.push(t('User created'), 'success')
      setShowCreate(false)
      setForm({ password: '', duration_days: 30, max_projects: 3, storage_limit_gb: 1 })
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(false) }
  }

  const updateUser = async (id: number, data: any) => {
    try { await $patch(`/admin/users/${id}`, data); toast.push(t('User updated'), 'success'); load() }
    catch (e: any) { toast.push(e.message, 'error') }
  }

  const openEdit = (u: UserRow) => {
    setEditUser(u)
    setEditForm({
      password: '',
      duration_days: u.duration_days ?? 30,
      max_projects: u.max_projects ?? 1,
      storage_limit_gb: u.storage_limit_gb ?? ((u.max_disk_mb || 1024) / 1024),
      is_suspended: !!u.is_suspended,
      is_active: u.is_active !== false,
    })
  }

  const saveEdit = async () => {
    if (!editUser) return
    setBusy(true)
    try {
      const payload: any = {
        duration_days: Number(editForm.duration_days),
        max_projects: Number(editForm.max_projects),
        storage_limit_gb: Number(editForm.storage_limit_gb),
        is_suspended: !!editForm.is_suspended,
        is_active: !!editForm.is_active,
      }
      if (editForm.password && editForm.password.trim()) payload.password = editForm.password.trim()
      await $patch(`/admin/users/${editUser.id}`, payload)
      toast.push(t('User updated'), 'success')
      setEditUser(null)
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(false) }
  }

  const viewUserProjects = async (u: UserRow) => {
    try {
      const list = await $get<any[]>(`/admin/users/${u.id}/projects`)
      setUserProjects(list)
      setUserProjectsOwner(u)
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const showDeleteConfirmation = (u: any) => {
    setConfirm({ type: 'user', id: u.id, name: u.username || `#${u.id}`, details: { projects_affected: u.used_projects } })
  }

  const remove = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      if (confirm.type === 'user') await $delete(`/admin/users/${confirm.id}`)
      else await $delete(`/admin/projects/${confirm.id}`)
      toast.push(confirm.type === 'user' ? t('User deleted') : t('Project deleted'), 'success')
      setConfirm(null); load()
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setBusy(false) }
  }

  const projectAction = async (id: number, a: string) => {
    try { await $post(`/admin/projects/${id}/${a}`); toast.push(t('Action completed'), 'success'); load() }
    catch (e: any) { toast.push(e.message, 'error') }
  }

  if (loading) return <Loading label={t('Loading admin console...')} />

  const tabs = [
    { id: 'overview', label: t('Overview'), icon: Activity },
    { id: 'users', label: t('Users'), icon: Users, count: users.length },
    { id: 'servers', label: t('Servers'), icon: Server, count: projects.length },
    { id: 'activity', label: t('Activity'), icon: ScrollText },
  ]

  const fmtDate = (v: any) => {
    if (!v) return '—'
    const d = new Date(v)
    if (Number.isNaN(d.getTime())) return String(v)
    return d.toLocaleString()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('Admin access')}
        title={t('Admin Dashboard')}
        subtitle={t('Backend-enforced administrator access')}
        icon={<ShieldCheck size={20} />}
        actions={
          <>
            <a href={tgUrl} target="_blank" rel="noreferrer" className="btn-secondary text-xs">
              <Send size={14} className="text-bodi-accent2" />
              <span className="hidden sm:inline">{t('Contact Administrator')}</span>
              <span className="sm:hidden">{t('Contact')}</span>
            </a>
            <button className="btn-secondary text-xs" onClick={load}>
              <RefreshCw size={14} /> {t('Refresh')}
            </button>
            <button className="btn-primary text-xs" onClick={() => setShowCreate(true)}>
              <UserPlus size={14} /> {t('Create user')}
            </button>
          </>
        }
      />

      <div className="border-b border-white/[0.07]">
        <div className="no-scrollbar flex gap-0.5 overflow-x-auto">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button key={id} onClick={() => setTab(id)} className={`tab ${tab === id ? 'tab-active' : ''}`}>
              <Icon size={14} /> {label}
              {typeof count === 'number' && (
                <span className={`ms-0.5 rounded-full px-1.5 py-0.5 text-[9px] leading-none ${tab === id ? 'bg-bodi-accent/20 text-bodi-accent2' : 'bg-white/[0.06] text-bodi-muted'}`}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && stats && (
        <div key="overview" className="page-enter space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label={t('Users')} value={stats.users} icon={<Users size={18} />} tone="accent" />
            <StatCard label={t('Projects')} value={stats.projects} icon={<Server size={18} />} tone="silver" />
            <StatCard label={t('Running')} value={stats.running_projects} icon={<Activity size={18} />} tone="success" />
            <StatCard label={t('Runtime mode')} value={<span className="capitalize">{stats.runtime_mode}</span>} icon={<ShieldCheck size={18} />} tone="warn" />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {[
              { label: t('CPU'), value: `${stats.cpu_percent}%`, icon: Cpu, pct: stats.cpu_percent },
              { label: t('RAM'), value: `${stats.ram_used_mb} / ${stats.ram_total_mb} MB`, icon: MemoryStick, pct: stats.ram_percent },
              { label: t('Disk'), value: `${stats.disk_used_gb} / ${stats.disk_total_gb} GB`, icon: HardDrive, pct: stats.disk_percent },
            ].map(({ label, value, icon: Icon, pct }) => (
              <div key={label} className="card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-bodi-muted">
                    <Icon size={15} className="text-bodi-accent2" /> {label}
                  </span>
                  <span className="font-mono text-[11px] text-white/90">{value}</span>
                </div>
                <ProgressBar value={pct} />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div key="users" className="card page-enter overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Users size={16} className="text-bodi-accent2" /> {t('Users management')}
              <span className="text-xs font-normal text-bodi-muted">({users.length})</span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="table-premium w-full min-w-[980px] text-sm">
              <thead>
                <tr>
                  <th className="text-left">{t('User ID')}</th>
                  <th className="text-left">{t('Account')}</th>
                  <th className="text-left">{t('Subscription')}</th>
                  <th className="text-left">{t('Projects')}</th>
                  <th className="text-left">{t('Storage (Admin)')}</th>
                  <th className="text-left">{t('Status')}</th>
                  <th className="text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td><span className="font-mono text-xs text-bodi-muted">#{u.id}</span></td>
                    <td>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">{u.username || `user-${u.id}`}</div>
                        <div className="truncate text-[11px] text-bodi-muted">{t('Password-only account')}</div>
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1 text-xs">
                        <div className="text-white/90">{u.duration_days ?? '—'} {t('days')}</div>
                        <div className="text-bodi-muted">{t('Expires')}: {fmtDate(u.expires_at)}</div>
                        <div className={`${u.is_expired ? 'text-rose-300' : 'text-emerald-300'}`}>
                          {u.is_expired ? t('Expired') : `${u.remaining_days ?? '—'} ${t('remaining')}`}
                        </div>
                      </div>
                    </td>
                    <td className="text-xs text-bodi-muted">
                      <div><span className="font-mono text-white/90">{u.used_projects ?? 0}</span> / {u.max_projects}</div>
                      <button className="mt-1 text-bodi-accent2 hover:underline" onClick={() => viewUserProjects(u)}>{t('View projects')}</button>
                    </td>
                    <td className="text-xs text-bodi-muted">
                      <div className="font-mono text-white/90">{(u.storage_used_gb ?? 0).toFixed(2)} / {(u.storage_limit_gb ?? 0).toFixed(2)} GB</div>
                      <div className="mt-1 text-[11px]">{(u.storage_used_mb ?? 0).toFixed(1)} MB used</div>
                    </td>
                    <td>
                      <div className="flex flex-col gap-1">
                        <span className={`badge border ${u.is_suspended ? 'border-rose-400/20 bg-rose-400/10 text-rose-300' : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'}`}>
                          <span className={`status-dot ${u.is_suspended ? 'status-stopped' : 'status-running'}`} />
                          {u.is_suspended ? t('Suspended') : t('Active')}
                        </span>
                        <span className="text-[11px] text-bodi-muted">{u.is_active === false ? t('Disabled') : t('Enabled')}</span>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        <button className="btn-secondary !min-h-[32px] !px-2.5 text-xs" title={t('Edit')} onClick={() => openEdit(u)}><Pencil size={13} /></button>
                        <button className="btn-secondary !min-h-[32px] !px-2.5 text-xs" title={u.is_suspended ? t('Activate') : t('Suspend')} onClick={() => updateUser(u.id, { is_suspended: !u.is_suspended })}>
                          {u.is_suspended ? <CheckCircle2 size={13} /> : <Ban size={13} />}
                        </button>
                        <button className="btn-danger !min-h-[32px] !px-2.5 text-xs" onClick={() => showDeleteConfirmation(u)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr><td colSpan={7} className="py-10 text-center text-sm text-bodi-muted">{t('No users found.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'servers' && (
        <div key="servers" className="card page-enter overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Server size={16} className="text-bodi-accent2" /> {t('Projects management')}
              <span className="text-xs font-normal text-bodi-muted">({projects.length})</span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="table-premium w-full min-w-[720px] text-sm">
              <thead>
                <tr>
                  <th className="text-left">{t('Servers')}</th>
                  <th className="text-left">{t('Owner')}</th>
                  <th className="text-left">{t('Runtime')}</th>
                  <th className="text-left">{t('Status')}</th>
                  <th className="text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {projects.map(p => (
                  <tr key={p.id}>
                    <td>
                      <div className="font-medium text-white">{p.name}</div>
                      <div className="mt-0.5 text-[11px] text-bodi-muted">#{p.id} · {t('Port')} {p.port}</div>
                    </td>
                    <td className="text-xs text-bodi-muted">{users.find(u => u.id === p.owner_id)?.username || `#${p.owner_id}`}</td>
                    <td className="text-xs capitalize text-bodi-silver">{p.runtime}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        <button className="btn-secondary !min-h-[32px] !px-2.5 text-xs" title={t('Start')} onClick={() => projectAction(p.id, 'start')}><Play size={13} /></button>
                        <button className="btn-secondary !min-h-[32px] !px-2.5 text-xs" title={t('Stop')} onClick={() => projectAction(p.id, 'stop')}><Square size={13} /></button>
                        <button className="btn-danger !min-h-[32px] !px-2.5 text-xs" title={t('Delete')} onClick={() => setConfirm({ type: 'project', id: p.id, name: p.name })}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {projects.length === 0 && (
                  <tr><td colSpan={5} className="py-10 text-center text-sm text-bodi-muted">{t('No servers yet')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div key="activity" className="card page-enter overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ScrollText size={16} className="text-bodi-accent2" /> {t('Activity')}
            </h3>
            <span className="text-xs text-bodi-muted">{activity.length}</span>
          </div>
          {activity.length === 0 ? (
            <div className="p-10 text-center text-sm text-bodi-muted">{t('No activity recorded.')}</div>
          ) : (
            <div className="max-h-[620px] divide-y divide-white/[0.05] overflow-y-auto">
              {activity.map(a => (
                <div key={a.id} className="flex flex-col gap-1.5 px-5 py-3 text-xs sm:flex-row sm:items-center sm:gap-4">
                  <span className="shrink-0 font-mono text-bodi-dim sm:w-40">{a.created_at ? new Date(a.created_at).toLocaleString() : '—'}</span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-bodi-accent2 sm:w-48">
                    <span className="h-1.5 w-1.5 rounded-full bg-bodi-accent" />
                    <span className="truncate">{a.action}</span>
                  </span>
                  <span className="flex-1 text-bodi-muted">{a.detail || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create user modal */}
      {showCreate && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onClick={() => setShowCreate(false)}>
          <div className="card my-8 w-full max-w-lg animate-fade overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="h-1 w-full bg-gradient-to-r from-transparent via-bodi-accent to-transparent" />
            <div className="p-5 sm:p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile icon-tile-accent h-10 w-10"><UserPlus size={18} /></span>
                  <div>
                    <h3 className="text-lg font-semibold text-white">{t('Create user')}</h3>
                    <p className="text-xs text-bodi-muted">{t('Password-only account (no username/email).')}</p>
                  </div>
                </div>
                <button className="btn-ghost h-9 w-9 !p-0" onClick={() => setShowCreate(false)} aria-label={t('Close')}>
                  <X size={17} />
                </button>
              </div>

              <div className="grid gap-3.5">
                <div>
                  <label className="label">{t('Password')}</label>
                  <input className="input" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
                </div>
                <div>
                  <label className="label">{t('Subscription (days)')}</label>
                  <input className="input" type="number" min={1} value={form.duration_days} onChange={e => setForm({ ...form, duration_days: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">{t('Max projects')}</label>
                  <input className="input" type="number" min={1} value={form.max_projects} onChange={e => setForm({ ...form, max_projects: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">{t('Storage limit (GB)')}</label>
                  <input className="input" type="number" min={0.1} step={0.1} value={form.storage_limit_gb} onChange={e => setForm({ ...form, storage_limit_gb: Number(e.target.value) })} />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button className="btn-secondary" onClick={() => setShowCreate(false)}>{t('Cancel')}</button>
                <button className="btn-primary" onClick={createUser} disabled={busy || form.password.length < 6}>
                  {busy ? <Spinner /> : <Plus size={15} />} {t('Create')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit user modal */}
      {editUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onClick={() => setEditUser(null)}>
          <div className="card my-8 w-full max-w-lg animate-fade overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="h-1 w-full bg-gradient-to-r from-transparent via-bodi-accent to-transparent" />
            <div className="p-5 sm:p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile icon-tile-accent h-10 w-10"><Pencil size={18} /></span>
                  <div>
                    <h3 className="text-lg font-semibold text-white">{t('Edit user')}</h3>
                    <p className="text-xs text-bodi-muted">#{editUser.id} · {editUser.username}</p>
                  </div>
                </div>
                <button className="btn-ghost h-9 w-9 !p-0" onClick={() => setEditUser(null)} aria-label={t('Close')}><X size={17} /></button>
              </div>
              <div className="grid gap-3.5">
                <div>
                  <label className="label">{t('New password (leave blank to keep)')}</label>
                  <input className="input" type="password" value={editForm.password} onChange={e => setEditForm({ ...editForm, password: e.target.value })} placeholder="••••••••" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('Subscription (days)')}</label>
                    <input className="input" type="number" min={1} value={editForm.duration_days} onChange={e => setEditForm({ ...editForm, duration_days: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="label">{t('Max projects')}</label>
                    <input className="input" type="number" min={1} value={editForm.max_projects} onChange={e => setEditForm({ ...editForm, max_projects: Number(e.target.value) })} />
                  </div>
                </div>
                <div>
                  <label className="label">{t('Storage limit (GB)')}</label>
                  <input className="input" type="number" min={0.1} step={0.1} value={editForm.storage_limit_gb} onChange={e => setEditForm({ ...editForm, storage_limit_gb: Number(e.target.value) })} />
                  <p className="mt-1 text-[11px] text-bodi-muted">{t('Used')}: {(editUser.storage_used_gb ?? 0).toFixed(2)} GB ({(editUser.storage_used_mb ?? 0).toFixed(1)} MB)</p>
                </div>
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2 text-bodi-muted"><input type="checkbox" checked={!!editForm.is_suspended} onChange={e => setEditForm({ ...editForm, is_suspended: e.target.checked })} /> {t('Suspended')}</label>
                  <label className="flex items-center gap-2 text-bodi-muted"><input type="checkbox" checked={!!editForm.is_active} onChange={e => setEditForm({ ...editForm, is_active: e.target.checked })} /> {t('Active')}</label>
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button className="btn-secondary" onClick={() => setEditUser(null)}>{t('Cancel')}</button>
                <button className="btn-primary" onClick={saveEdit} disabled={busy}>{busy ? <Spinner /> : <CheckCircle2 size={15} />} {t('Save')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User projects modal */}
      {userProjectsOwner && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onClick={() => { setUserProjectsOwner(null); setUserProjects(null) }}>
          <div className="card my-8 w-full max-w-2xl animate-fade overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-5 sm:p-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-white flex items-center gap-2"><FolderOpen size={18} className="text-bodi-accent2" /> {t('User projects')}</h3>
                  <p className="text-xs text-bodi-muted">#{userProjectsOwner.id} · {userProjectsOwner.username}</p>
                </div>
                <button className="btn-ghost h-9 w-9 !p-0" onClick={() => { setUserProjectsOwner(null); setUserProjects(null) }}><X size={17} /></button>
              </div>
              <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                {(userProjects || []).map(p => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                    <div>
                      <div className="text-sm text-white">{p.name} <span className="text-bodi-muted">#{p.id}</span></div>
                      <div className="text-[11px] text-bodi-muted">{p.runtime} · {t('Port')} {p.port}</div>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
                {(!userProjects || userProjects.length === 0) && <div className="text-sm text-bodi-muted py-6 text-center">{t('No projects for this user.')}</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.type === 'user' ? t('Delete user?') : t('Delete project?')}
          danger
          confirmLabel={t('Delete Permanently')}
          message={confirm.type === 'user'
            ? t('This will permanently delete the user and {count} associated project(s).', { count: confirm.details?.projects_affected || 0 })
            : t('This will permanently delete "{name}" and its files.', { name: confirm.name })}
          onConfirm={remove}
          onCancel={() => setConfirm(null)}
          busy={busy}
        />
      )}
    </div>
  )
}
