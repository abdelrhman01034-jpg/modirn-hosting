import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Folder, File as FileIcon, FolderOpen, ChevronRight, Home, Search, Plus, FolderPlus,
  Upload, Download, Trash2, Pencil, Save, Undo2, Redo2, X, RefreshCw, Archive, ArchiveRestore,
  FilePlus2, HardDrive
} from 'lucide-react'
import { $get, $post, api, apiBlob } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { ConfirmDialog, Spinner } from '../../components/ui'
import type { FileItem } from '../../types'

export default function FilesTab({ projectId }: { projectId: number }) {
  const toast = useToast()
  const { t } = useTranslation()
  const [path, setPath] = useState('.')
  const [items, setItems] = useState<FileItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState<{ path: string; content: string; original: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [autoSave, setAutoSave] = useState(false)
  const [newName, setNewName] = useState('')
  const [showNew, setShowNew] = useState<'file' | 'folder' | null>(null)
  const [confirm, setConfirm] = useState<FileItem | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [hist, setHist] = useState<string[]>([])
  const [histIdx, setHistIdx] = useState(-1)
  const fileInput = useRef<HTMLInputElement>(null)
  const dropRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)

  const base = `/projects/${projectId}/files`
  const load = useCallback(async (p = path) => {
    setLoading(true)
    try { setItems(await $get<FileItem[]>(`${base}?path=${encodeURIComponent(p)}`)) }
    catch (e: any) { toast.push(e.message, 'error') }
    finally { setLoading(false) }
  }, [base, path])

  useEffect(() => { load(path) }, [path, projectId])

  useEffect(() => {
    if (!autoSave || !editor) return
    const timer = setTimeout(() => saveFile(), 1500)
    return () => clearTimeout(timer)
  }, [editor?.content, autoSave])

  const crumb = path === '.' ? [] : path.split('/')

  const openFile = async (f: FileItem) => {
    try {
      const r = await $get<{ content: string }>(`${base}/read?path=${encodeURIComponent(f.path)}`)
      setEditor({ path: f.path, content: r.content, original: r.content })
      setHist([r.content]); setHistIdx(0)
      setPreview(null)
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const saveFile = async () => {
    if (!editor) return
    setSaving(true)
    try {
      await $post(`${base}/write`, { path: editor.path, content: editor.content })
      setEditor({ ...editor, original: editor.content })
      toast.push(t('File saved'), 'success')
    } catch (e: any) { toast.push(e.message, 'error') }
    finally { setSaving(false) }
  }

  const onEditorChange = (value: string) => {
    if (!editor) return
    const newHist = [...hist.slice(0, histIdx + 1), value].slice(-100)
    setHist(newHist); setHistIdx(newHist.length - 1)
    setEditor({ ...editor, content: value })
  }
  const undo = () => { if (histIdx > 0 && editor) { setHistIdx(histIdx - 1); setEditor({ ...editor, content: hist[histIdx - 1] }) } }
  const redo = () => { if (histIdx < hist.length - 1 && editor) { setHistIdx(histIdx + 1); setEditor({ ...editor, content: hist[histIdx + 1] }) } }

  const createItem = async () => {
    if (!newName.trim()) return
    const target = path === '.' ? newName.trim() : `${path}/${newName.trim()}`
    try {
      if (showNew === 'folder') await $post(`${base}/mkdir`, { path: target })
      else await $post(`${base}/create`, { path: target })
      toast.push(`${showNew === 'folder' ? t('Folder') : t('File')} created`, 'success')
      setShowNew(null); setNewName(''); load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const uploadFiles = async (files: FileList | File[]) => {
    const fd = new FormData()
    Array.from(files).forEach(f => fd.append('files', f))
    try {
      const data = await api<{ files: any[] }>(`${base}/upload?path=${encodeURIComponent(path)}`, {
        method: 'POST', body: fd,
      })
      toast.push(t('Uploaded {count} file(s)', { count: data.files.length }), 'success')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const downloadFile = async (f: FileItem) => {
    try {
      const blob = await apiBlob(`${base}/download?path=${encodeURIComponent(f.path)}`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = f.name
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const remove = async () => {
    if (!confirm) return
    try { await $post(`${base}/delete`, { path: confirm.path }); toast.push(t('Deleted'), 'success'); setConfirm(null); load() }
    catch (e: any) { toast.push(e.message, 'error') }
  }

  const zipAction = async (f: FileItem, type: 'zip' | 'unzip') => {
    try {
      await $post(`${base}/${type}`, { path: f.path })
      toast.push(type === 'zip' ? 'ZIP archive created' : 'Archive extracted', 'success')
      load()
    } catch (e: any) { toast.push(e.message, 'error') }
  }

  const rename = async (f: FileItem) => {
    const name = prompt(t('New name:'), f.name)
    if (!name || name === f.name) return
    try { await $post(`${base}/rename`, { path: f.path, new_name: name }); toast.push(t('Renamed'), 'success'); load() }
    catch (e: any) { toast.push(e.message, 'error') }
  }

  const filtered = items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div
      className="space-y-4 rounded-2xl transition-shadow"
      ref={dropRef}
      onDragOver={e => { e.preventDefault(); dropRef.current?.classList.add('ring-2', 'ring-bodi-accent') }}
      onDragLeave={() => dropRef.current?.classList.remove('ring-2', 'ring-bodi-accent')}
      onDrop={e => { e.preventDefault(); dropRef.current?.classList.remove('ring-2', 'ring-bodi-accent'); if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files) }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0">
            <FolderOpen size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-white sm:text-lg">{t('File Manager')}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{t('Drag & drop files to upload. Double-click folders to navigate.')}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary text-xs" onClick={() => { setShowNew('file'); setNewName('') }}>
            <FilePlus2 size={14} /> {t('File')}
          </button>
          <button className="btn-secondary text-xs" onClick={() => { setShowNew('folder'); setNewName('') }}>
            <FolderPlus size={14} /> {t('Folder')}
          </button>
          <button className="btn-primary text-xs" onClick={() => fileInput.current?.click()}>
            <Upload size={14} /> {t('Upload')}
          </button>
          <input ref={fileInput} type="file" multiple hidden onChange={e => e.target.files && uploadFiles(e.target.files)} />
          <button className="btn-secondary !px-2.5 text-xs" onClick={() => load()} title={t('Refresh')} aria-label={t('Refresh')}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {showNew && (
        <div className="card flex animate-fade flex-col items-stretch gap-2.5 p-3.5 sm:flex-row sm:items-center">
          <span className="whitespace-nowrap text-xs text-bodi-muted">
            {showNew === 'file' ? t('New file name:') : t('New folder name:')}
          </span>
          <input
            className="input min-w-0 flex-1"
            autoFocus
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && createItem()}
            placeholder="name"
          />
          <div className="flex gap-2">
            <button className="btn-primary flex-1 text-xs sm:flex-none" onClick={createItem}>{t('Create')}</button>
            <button className="btn-secondary !px-2.5 text-xs" onClick={() => setShowNew(null)} aria-label={t('Cancel')}><X size={14} /></button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-white/[0.06] bg-white/[0.015] p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm">
            <button
              onClick={() => setPath('.')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-bodi-accent2 transition hover:bg-white/[0.06]"
              title="Root"
              aria-label="Root"
            >
              <Home size={15} />
            </button>
            {crumb.map((c, i) => (
              <React.Fragment key={i}>
                <ChevronRight size={13} className="shrink-0 text-bodi-dim rtl-flip" />
                <button
                  onClick={() => setPath(crumb.slice(0, i + 1).join('/'))}
                  className="whitespace-nowrap rounded-md px-1.5 py-1 text-xs text-bodi-silver transition hover:bg-white/[0.06] hover:text-white"
                >
                  {c}
                </button>
              </React.Fragment>
            ))}
          </div>
          <div className="relative w-full sm:w-56">
            <Search size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-bodi-muted" />
            <input
              className="input !min-h-[36px] py-1.5 ps-8 text-xs"
              placeholder={t('Search files...')}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : (
          <div className="divide-y divide-white/[0.045]">
            {path !== '.' && (
              <button
                className="flex w-full items-center gap-3 px-4 py-2.5 text-start text-sm text-bodi-muted transition hover:bg-white/[0.03] hover:text-white"
                onClick={() => setPath(crumb.slice(0, -1).join('/') || '.')}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                  <FolderOpen size={15} />
                </span>
                <span>..</span>
                <span className="ms-auto text-[11px] text-bodi-dim">{t('Parent folder')}</span>
              </button>
            )}
            {filtered.map(f => (
              <div key={f.path} className="group flex items-center gap-3 px-4 py-2.5 text-sm transition hover:bg-white/[0.03]">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${f.is_dir ? 'border-bodi-accent/20 bg-bodi-accent/10 text-bodi-accent2' : 'border-white/[0.07] bg-white/[0.03] text-bodi-silver2'}`}>
                  {f.is_dir ? <Folder size={16} /> : <FileIcon size={16} />}
                </span>
                <button
                  className="min-w-0 flex-1 truncate text-start text-[13px] text-white/90 transition hover:text-bodi-accent2"
                  onClick={() => f.is_dir ? setPath(f.path) : openFile(f)}
                  onDoubleClick={() => !f.is_dir && openFile(f)}
                  title={f.name}
                >
                  {f.name}
                </button>
                <span className="hidden shrink-0 text-[11px] text-bodi-dim sm:block">{f.is_dir ? '—' : formatSize(f.size)}</span>
                <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  {!f.is_dir && (
                    <>
                      <button className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-white/[0.06] hover:text-bodi-accent2" title={t('Edit')} onClick={() => openFile(f)}>
                        <Pencil size={14} />
                      </button>
                      <button className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-white/[0.06] hover:text-bodi-silver" title={t('Download')} onClick={() => downloadFile(f)}>
                        <Download size={14} />
                      </button>
                      {f.name.toLowerCase().endsWith('.zip') ? (
                        <button className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-white/[0.06] hover:text-amber-300" title="Extract ZIP" onClick={() => zipAction(f, 'unzip')}>
                          <ArchiveRestore size={14} />
                        </button>
                      ) : (
                        <button className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-white/[0.06] hover:text-amber-300" title="Create ZIP" onClick={() => zipAction(f, 'zip')}>
                          <Archive size={14} />
                        </button>
                      )}
                    </>
                  )}
                  <button className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-white/[0.06] hover:text-bodi-accent2" title={t('Rename')} onClick={() => rename(f)}>
                    <Pencil size={14} />
                  </button>
                  <button className="flex h-8 w-8 items-center justify-center rounded-lg text-bodi-muted transition hover:bg-rose-500/10 hover:text-rose-300" title={t('Delete')} onClick={() => setConfirm(f)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-bodi-muted">
                <HardDrive size={22} className="text-bodi-dim" />
                {t('This folder is empty.')}
              </div>
            )}
          </div>
        )}
      </div>

      {editor && (
        <div className="card animate-fade overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] bg-white/[0.02] px-3 py-2.5 sm:px-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-bodi-accent/20 bg-bodi-accent/10 text-bodi-accent2">
              <FileIcon size={15} />
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-bodi-silver">{editor.path}</span>
            {editor.content !== editor.original && (
              <span className="badge border border-amber-400/25 bg-amber-400/10 text-[10px] text-amber-300">{t('unsaved')}</span>
            )}
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-bodi-muted">
              <input type="checkbox" checked={autoSave} onChange={e => setAutoSave(e.target.checked)} className="accent-bodi-accent" /> {t('Auto-save')}
            </label>
            <div className="flex items-center gap-1.5">
              <button className="btn-secondary !min-h-[34px] !px-2.5 text-xs" onClick={undo} disabled={histIdx <= 0} title="Undo"><Undo2 size={14} /></button>
              <button className="btn-secondary !min-h-[34px] !px-2.5 text-xs" onClick={redo} disabled={histIdx >= hist.length - 1} title="Redo"><Redo2 size={14} /></button>
              <button className="btn-primary !min-h-[34px] px-3 text-xs" onClick={saveFile} disabled={saving}>
                {saving ? <Spinner /> : <Save size={14} />} {t('Save')}
              </button>
              <button className="btn-secondary !min-h-[34px] !px-2.5 text-xs" onClick={() => setEditor(null)} aria-label={t('Cancel')}><X size={14} /></button>
            </div>
          </div>
          <textarea
            ref={editorRef}
            value={editor.content}
            onChange={e => onEditorChange(e.target.value)}
            spellCheck={false}
            className="h-[420px] w-full resize-y bg-[#050507] p-4 font-mono text-[13px] leading-6 text-[#e4e4e7] outline-none placeholder:text-bodi-dim"
            placeholder={t('File content...')}
          />
          <div className="flex flex-col gap-1 border-t border-white/[0.06] px-4 py-2 text-[11px] text-bodi-dim sm:flex-row sm:justify-between">
            <span>{editor.content.split('\n').length} {t('lines')} · {editor.content.length} {t('chars')}</span>
            <span>{t('Plain text editor · syntax highlighting available via your editor extensions')}</span>
          </div>
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={t('Delete item?')}
          danger
          confirmLabel={t('Delete')}
          busy={false}
          message={`${t('Delete')} "${confirm.name}"? ${confirm.is_dir ? 'All contents will be removed.' : ''}`}
          onConfirm={remove}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
