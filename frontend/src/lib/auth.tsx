import React, { createContext, useContext, useEffect, useState } from 'react'
import { api, setToken, getToken } from './api'

export type User = {
  id: number; username: string; email: string; role: 'user'|'admin'
  is_active: boolean; is_suspended: boolean
  max_projects: number; max_ram_mb: number; max_cpu_percent: number; max_disk_mb: number
  created_at?: string
}

type AuthCtx = {
  user: User | null
  loading: boolean
  login: (p: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const Ctx = createContext<AuthCtx>(null as any)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = async () => {
    try {
      if (!getToken()) { setUser(null); setLoading(false); return }
      const me = await api<User>('/auth/me')
      setUser(me)
    } catch {
      setUser(null)
      setToken(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refresh() }, [])

  const login = async (password: string) => {
    const res = await api<{ access_token: string; user: User }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ password })
    })
    setToken(res.access_token)
    setUser(res.user)
  }

  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }) } catch {}
    setToken(null)
    setUser(null)
  }

  return <Ctx.Provider value={{ user, loading, login, logout, refresh }}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)