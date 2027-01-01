// Set VITE_API_URL to the public origin of the separately hosted FastAPI backend.
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
export const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : '/api'

let authToken: string | null = localStorage.getItem('bodi_token')

export function setToken(token: string | null) {
  authToken = token
  if (token) localStorage.setItem('bodi_token', token)
  else localStorage.removeItem('bodi_token')
}

export function getToken() { return authToken }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

// The backend rotates the session on every authenticated request and returns
// the fresh token in an HttpOnly cookie. Serializing requests in the browser
// guarantees each request starts with the newest cookie, so parallel dashboard
// calls can never race each other into "Session revoked".
let queue: Promise<unknown> = Promise.resolve()

export function whenApiIdle(): Promise<void> {
  return queue.then(() => undefined, () => undefined)
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task)
  queue = run.then(() => undefined, () => undefined)
  return run
}

async function performFetch(path: string, opts: RequestInit): Promise<Response> {
  const headers: Record<string, string> = { ...(opts.headers as Record<string, string> || {}) }
  if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json'
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`
  return fetch(`${API_BASE}${path}`, {
    ...opts,
    headers,
    credentials: 'include',
  })
}

export function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  return enqueue(async () => {
    const res = await performFetch(path, opts)
    const text = await res.text()
    let data: any = null
    try { data = text ? JSON.parse(text) : null } catch { data = text }
    if (!res.ok) {
      const msg = (data && data.detail) || `Request failed (${res.status})`
      throw new ApiError(res.status, typeof msg === 'string' ? msg : JSON.stringify(msg))
    }
    return data as T
  })
}

export function apiBlob(path: string, opts: RequestInit = {}): Promise<Blob> {
  return enqueue(async () => {
    const res = await performFetch(path, opts)
    if (!res.ok) {
      const text = await res.text()
      let msg = `Request failed (${res.status})`
      try {
        const data = text ? JSON.parse(text) : null
        if (data && data.detail) msg = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
      } catch {
        if (text) msg = text
      }
      throw new ApiError(res.status, msg)
    }
    return res.blob()
  })
}

export const $get = <T = any>(p: string) => api<T>(p)
export const $post = <T = any>(p: string, body?: any) => api<T>(p, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
export const $patch = <T = any>(p: string, body: any) => api<T>(p, { method: 'PATCH', body: JSON.stringify(body) })
export const $delete = <T = any>(p: string) => api<T>(p, { method: 'DELETE' })

// WebSockets authenticate with the HttpOnly session cookie sent during the
// handshake, so no stale token needs to be placed in the URL.
export function wsUrl(path: string) {
  const target = new URL(path, API_ORIGIN || location.origin)
  target.protocol = target.protocol === 'https:' ? 'wss:' : 'ws:'
  return target.toString()
}
