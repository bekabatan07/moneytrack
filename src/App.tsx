import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { DataProvider } from './contexts/DataContext'
import { Layout } from './components/Layout'
import { NativeBridge } from './components/NativeBridge'
import { LogoMark } from './components/Logo'
import { Button } from './components/ui'
import { useI18n } from './contexts/I18nContext'
import AuthPage from './pages/AuthPage'
import Dashboard from './pages/Dashboard'
import Transactions from './pages/Transactions'
import Analytics from './pages/Analytics'
import Budget from './pages/Budget'
import Goals from './pages/Goals'
import Settings from './pages/Settings'
import ResetPasswordPage from './pages/ResetPasswordPage'
import NotFound from './pages/NotFound'

function Splash() {
  return (
    <div className="app-canvas grid min-h-dvh place-items-center bg-bg">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-scale-in">
          <LogoMark className="size-12 rounded-2xl" />
        </div>
        <div className="text-center">
          <p className="text-lg font-bold tracking-tight text-ink">
            Money<span className="text-brand">Track</span>
          </p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted">Personal finance</p>
        </div>
        <div className="mt-2 h-1 w-28 overflow-hidden rounded-full bg-ink/10">
          <div className="h-full w-1/2 animate-[shimmer_1.2s_infinite] rounded-full bg-brand" />
        </div>
      </div>
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])
  return null
}

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MoneyTrack error', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-canvas grid min-h-dvh place-items-center bg-bg px-5">
          <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
            <LogoMark className="mx-auto size-11 rounded-2xl" />
            <h1 className="mt-4 text-lg font-semibold text-ink">Что-то пошло не так</h1>
            <p className="mt-1 text-sm text-muted">Something went wrong. Ваши данные не потеряны.</p>
            <Button className="mt-5" onClick={() => window.location.reload()}>
              Обновить страницу / Reload
            </Button>
            {import.meta.env.DEV && (
              <p className="mt-4 break-words rounded-lg bg-surface2 p-2 text-left font-mono text-[10px] text-muted">
                {this.state.message}
              </p>
            )}
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function ProtectedLayout() {
  const { profile } = useAuth()
  if (!profile) return <Navigate to="/login" replace />
  return (
    <DataProvider>
      <Layout />
    </DataProvider>
  )
}

function RootRedirect() {
  const { profile } = useAuth()
  return <Navigate to={profile ? '/dashboard' : '/login'} replace />
}

export default function App() {
  const { loading, profile } = useAuth()
  const { t } = useI18n()
  useLocation()

  if (loading) return <Splash />

  return (
    <ErrorBoundary>
      <ScrollToTop />
      <NativeBridge />
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route path="/forgot" element={<AuthPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<ProtectedLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      <span className="sr-only">
        {profile ? t('app.tagline') : t('auth.secureNote')}
      </span>
    </ErrorBoundary>
  )
}
