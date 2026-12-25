import React, { createContext, useContext, useState } from 'react'
import { ToastHost } from '../components/ui'

type ToastCtx = { push: (message: string, type?: 'success'|'error'|'info') => void }
const Ctx = createContext<ToastCtx>(null as any)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<{id:number;message:string;type:'success'|'error'|'info'}[]>([])
  const push = (message: string, type: 'success'|'error'|'info' = 'info') => {
    const id = Date.now() + Math.random()
    setToasts(t => [...t, { id, message, type }])
  }
  const dismiss = (id: number) => setToasts(t => t.filter(x => x.id !== id))
  return <Ctx.Provider value={{ push }}>
    {children}
    <ToastHost toasts={toasts} dismiss={dismiss} />
  </Ctx.Provider>
}
export const useToast = () => useContext(Ctx)
