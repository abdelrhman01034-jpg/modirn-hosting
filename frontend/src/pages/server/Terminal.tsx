import React, { useEffect, useRef } from 'react'
import { Terminal as XTerm } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import { WebLinksAddon } from 'xterm-addon-web-links'
import 'xterm/css/xterm.css'
import { wsUrl, whenApiIdle } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useTranslation } from '../../lib/languages'
import { RotateCcw, Trash2, CircleStop, TerminalSquare, Wifi } from 'lucide-react'

export default function TerminalTab({ projectId }: { projectId: number }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<XTerm | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const toast = useToast()
  const { t } = useTranslation()

  useEffect(() => {
    if (!containerRef.current) return
    const term = new XTerm({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: '"JetBrains Mono", "Fira Code", ui-monospace, Menlo, Consolas, monospace',
      theme: {
        background: '#050507', foreground: '#e6e8ee', cursor: '#ff2d3f', cursorAccent: '#050507',
        selectionBackground: 'rgba(255,45,63,0.32)',
        black: '#0a0a0f', red: '#ff2d3f', green: '#3ddc97', yellow: '#f5b544',
        blue: '#63b3ff', magenta: '#c084fc', cyan: '#22d3ee', white: '#f5f6f8',
        brightBlack: '#5b5b68', brightRed: '#ff5a68', brightGreen: '#6ff0b6', brightYellow: '#ffd166',
        brightBlue: '#8cc8ff', brightMagenta: '#d8b4fe', brightCyan: '#67e8f9', brightWhite: '#ffffff',
      },
      allowTransparency: false,
      convertEol: true,
      scrollback: 5000,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon())
    term.open(containerRef.current)
    try { fit.fit() } catch { /* noop */ }
    termRef.current = term
    fitRef.current = fit

    let disposed = false
    let ws: WebSocket | null = null

    const connect = () => {
      if (disposed) return
      ws = new WebSocket(wsUrl(`/ws/terminal/${projectId}`))
      wsRef.current = ws
      ws.onopen = () => {
        term.writeln('\x1b[1;31m◆ BODI HOSTING\x1b[0m \x1b[90mTerminal\x1b[0m — connected')
        term.writeln('\x1b[90mType commands to run inside this project\'s isolated directory.\x1b[0m')
        term.write('\r\n')
      }
      ws.onmessage = e => { term.write(e.data) }
      ws.onerror = () => { term.writeln('\r\n\x1b[31mWebSocket connection error. Is the backend running?\x1b[0m') }
      ws.onclose = e => {
        if (e.code === 4401 || e.code === 4404) term.writeln('\r\n\x1b[31mAccess denied or project not found.\x1b[0m')
        else term.writeln('\r\n\x1b[90m[Connection closed]\x1b[0m')
      }
    }

    // Wait for pending API calls so the session cookie is fresh before the
    // WebSocket handshake authenticates with it.
    const cancelConnect = () => { disposed = true }
    whenApiIdle().then(connect)

    const dataSub = term.onData(data => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(data)
    })
    const resize = () => {
      try {
        fit.fit()
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }))
        }
      } catch { /* noop */ }
    }
    window.addEventListener('resize', resize)
    const ro = new ResizeObserver(resize)
    ro.observe(containerRef.current)

    return () => {
      cancelConnect()
      dataSub.dispose()
      window.removeEventListener('resize', resize)
      ro.disconnect()
      ws?.close()
      wsRef.current = null
      term.dispose()
    }
  }, [projectId])

  const clear = () => termRef.current?.clear()
  const reconnect = () => {
    termRef.current?.clear()
    wsRef.current?.close()
    // re-mount by forcing key change not possible here; reload tab content via parent
    window.location.reload()
  }
  const kill = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'kill' }))
      toast.push(t('Foreground process terminated'), 'info')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="icon-tile icon-tile-accent h-10 w-10 shrink-0">
            <TerminalSquare size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-white sm:text-lg">{t('Interactive Terminal')}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-bodi-muted">{t("Commands execute in this project's isolated working directory.")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-secondary text-xs" onClick={kill} title={t('Stop running process')}>
            <CircleStop size={14} className="text-rose-300" /> {t('Stop')}
          </button>
          <button className="btn-secondary text-xs" onClick={clear} title={t('Clear terminal')}>
            <Trash2 size={14} /> {t('Clear')}
          </button>
          <button className="btn-secondary text-xs" onClick={reconnect} title={t('Reconnect')}>
            <RotateCcw size={14} /> {t('Reconnect')}
          </button>
        </div>
      </div>

      <div className="terminal-shell">
        <div className="terminal-chrome">
          <span className="terminal-dot terminal-dot-red" />
          <span className="terminal-dot terminal-dot-amber" />
          <span className="terminal-dot terminal-dot-green" />
          <span className="ms-2 truncate font-mono text-[11px] text-bodi-muted">
            bodi@project-{projectId}: ~
          </span>
          <span className="ms-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-2.5 py-1 text-[10px] text-emerald-200/90">
            <Wifi size={10} />
            {t('WebSocket · live')}
          </span>
        </div>
        <div
          ref={containerRef}
          className="h-[calc(min(62vh,640px)-2.4rem)] w-full p-2"
          onClick={() => termRef.current?.focus()}
        />
      </div>

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-bodi-muted">
        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-bodi-accent" />
        {t('Tip: on mobile, tap the terminal area to focus the on-screen keyboard. Use Ctrl+C to interrupt a running process.')}
      </p>
    </div>
  )
}
