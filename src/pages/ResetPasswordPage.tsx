import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, KeyRound, ShieldAlert } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { Logo } from '../components/Logo'
import { Button, Card, Input } from '../components/ui'

export default function ResetPasswordPage() {
  const { profile, mode, saveRecoveredPassword } = useAuth()
  const { t } = useI18n()
  const { success } = useToast()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const canReset = mode === 'supabase' && Boolean(profile)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError(t('errors.password'))
    if (password !== confirm) return setError(t('errors.passwordMismatch'))
    setError('')
    setSaving(true)
    try {
      await saveRecoveredPassword(password)
      success(t('auth.resetDone'))
      navigate('/dashboard', { replace: true })
    } catch {
      setError(t('errors.generic'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="app-canvas pt-safe flex min-h-dvh flex-col bg-bg">
      <div className="flex items-center justify-between px-5 py-5 sm:px-8">
        <Link to="/">
          <Logo />
        </Link>
        <Link to="/login" className="text-xs font-medium text-muted transition hover:text-ink">
          {t('auth.signIn')}
        </Link>
      </div>

      <div className="flex flex-1 items-center justify-center px-5 pb-16">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand">
            {canReset ? <KeyRound className="size-5" /> : <ShieldAlert className="size-5" />}
          </span>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-ink">
            {canReset ? t('auth.resetTitle') : t('errors.notFound')}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {canReset ? t('auth.resetLocalHint').split('.')[0] + '.' : t('errors.session')}
          </p>

          {canReset ? (
            <form onSubmit={submit} className="mt-5 space-y-4">
              <Input
                label={t('auth.newPassword')}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                autoComplete="new-password"
              />
              <Input
                label={t('auth.confirmPassword')}
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder={t('auth.confirmPlaceholder')}
                autoComplete="new-password"
              />
              {error && <p className="text-xs font-medium text-rose-500">{error}</p>}
              <Button type="submit" className="w-full" size="lg" loading={saving} icon={Check}>
                {t('common.save')}
              </Button>
            </form>
          ) : (
            <Link to="/login" className="mt-5 inline-flex">
              <Button variant="secondary" icon={ArrowLeft}>
                {t('auth.toSignIn')}
              </Button>
            </Link>
          )}
        </Card>
      </div>
    </div>
  )
}
