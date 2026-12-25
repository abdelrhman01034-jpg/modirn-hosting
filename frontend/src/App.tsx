import React, { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { ToastProvider } from './lib/toast'
import { LanguageProvider, useTranslation } from './lib/languages'
import Layout from './components/Layout'
import Landing from './pages/Landing'
import Login from './pages/Login'
import { BootScreen, EmptyState, Loading } from './components/ui'
import { ShieldAlert } from 'lucide-react'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Servers = lazy(() => import('./pages/Servers'))
const CreateServer = lazy(() => import('./pages/CreateServer'))
const ServerDetail = lazy(() => import('./pages/ServerDetail'))
const Deployments = lazy(() => import('./pages/Deployments'))
const Domains = lazy(() => import('./pages/Domains'))
const Account = lazy(() => import('./pages/Account'))
const Admin = lazy(() => import('./pages/Admin'))

function RouteFallback() {
  const { t } = useTranslation()
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Loading label={t('Loading...')} />
    </div>
  )
}

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.replace('#', ''))
      const raf = requestAnimationFrame(() => {
        const el = document.getElementById(id)
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        else window.scrollTo({ top: 0 })
      })
      return () => cancelAnimationFrame(raf)
    }
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname, hash])
  return null
}

function Protected({ children, adminOnly }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  if (loading) return <BootScreen />
  if (!user) return <Navigate to="/login" replace />
  if (adminOnly && user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl py-16">
        <EmptyState
          icon={<ShieldAlert size={28} />}
          title={t('Access denied')}
          description={t('This area is restricted to administrators. Backend authorization is enforced.')}
        />
      </div>
    )
  }
  return <>{children}</>
}

function AppRoutes() {
  const { user } = useAuth()
  const { dir } = useTranslation()

  return (
    <div dir={dir} className="min-h-screen">
      <ScrollManager />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route
            path="/dashboard"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Dashboard />
              </Suspense>
            }
          />
          <Route
            path="/servers"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Servers />
              </Suspense>
            }
          />
          <Route
            path="/servers/:id"
            element={
              <Suspense fallback={<RouteFallback />}>
                <ServerDetail />
              </Suspense>
            }
          />
          <Route
            path="/create"
            element={
              <Suspense fallback={<RouteFallback />}>
                <CreateServer />
              </Suspense>
            }
          />
          <Route
            path="/deployments"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Deployments />
              </Suspense>
            }
          />
          <Route
            path="/domains"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Domains />
              </Suspense>
            }
          />
          <Route
            path="/account"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Account />
              </Suspense>
            }
          />
          <Route path="/files" element={<Navigate to="/servers" replace />} />
          <Route
            path="/admin"
            element={
              <Protected adminOnly>
                <Suspense fallback={<RouteFallback />}>
                  <Admin />
                </Suspense>
              </Protected>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </BrowserRouter>
  )
}
