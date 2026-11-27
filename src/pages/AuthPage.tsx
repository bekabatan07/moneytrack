import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../contexts/I18nContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { AppError, normalizeError } from '../lib/backend'
import type { TranslationKey } from '../lib/i18n'
import { cn, isValidEmail, passwordStrength } from '../lib/utils'
import { Logo } from '../components/Logo'
import { Badge, Button, Checkbox, Input, Modal } from '../components/ui'

type Mode = 'login' | 'register' | 'forgot'

export default function AuthPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { profile, mode: backendMode, signIn, signUp, signInDemo, requestPasswordReset, resetPassword } = useAuth()
  const { t, language } = useI18n()
  const { resolved, setPref } = useTheme()
  const { success, error: toastError } = useToast()
  const routeMode: Mode = location.pathname === '/register' ? 'register' : location.pathname === '/forgot' ? 'forgot' : 'login'
  const [mode, setMode] = useState<Mode>(routeMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null)
  const [recoverySaved, setRecoverySaved] = useState(false)
  const [resetStep, setResetStep] = useState<1 | 2>(1)
  const [resetCode, setResetCode] = useState('')
  const [copied, setCopied] = useState(false)
  const skipRedirect = useRef(false)

  useEffect(() => {
    setMode(routeMode)
    setErrors({})
    setNotice(null)
  }, [routeMode])

  useEffect(() => {
    if (profile && !skipRedirect.current && !recoveryCode) {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, recoveryCode, navigate])

  useEffect(() => {
    setPassword('')
    setConfirm('')
    setShowPassword(false)
    setErrors({})
    setNotice(null)
    setResetStep(1)
    setResetCode('')
  }, [mode])

  const errText = (raw: unknown) => {
    const code = raw instanceof AppError ? raw.code : normalizeError(raw)
    const key = `errors.${code}` as TranslationKey
    const text = t(key)
    return text === key ? t('errors.generic') : text
  }

  const validate = (kind: Mode) => {
    const next: Record<string, string> = {}
    if (kind === 'register' && !name.trim()) next.name = t('auth.nameRequired')
    if (kind !== 'forgot' || resetStep === 1) {
      if (!isValidEmail(email)) next.email = t('auth.invalidEmail')
    }
    if (kind !== 'forgot' && password.length < 8) next.password = t('auth.passwordShort')
    if (kind === 'register' && password !== confirm) next.confirm = t('auth.passwordMismatch')
    if (kind === 'forgot' && resetStep === 2) {
      if (!resetCode.trim()) next.code = t('auth.invalidRecovery')
      if (password.length < 8) next.password = t('auth.passwordShort')
      if (password !== confirm) next.confirm = t('auth.passwordMismatch')
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate(mode)) return
    setBusy(true)
    setNotice(null)
    try {
      if (mode === 'login') {
        await signIn(email.trim(), password)
        navigate('/dashboard', { replace: true })
      } else if (mode === 'register') {
        skipRedirect.current = true
        const result = await signUp(name.trim(), email.trim(), password)
        if (result.needsConfirmation) {
          setNotice(t('auth.emailConfirmed'))
        } else if (result.recoveryCode) {
          setRecoveryCode(result.recoveryCode)
          setRecoverySaved(false)
        } else {
          navigate('/dashboard', { replace: true })
        }
      } else if (resetStep === 1) {
        const result = await requestPasswordReset(email.trim())
        if (backendMode === 'local') {
          if (!result.exists) {
            setErrors({ email: t('auth.userNotFound') })
          } else {
            setResetStep(2)
          }
        } else {
          setNotice(t('auth.resetSent', { email: email.trim() }))
        }
      } else {
        await resetPassword(email.trim(), resetCode, password)
        setNotice(t('auth.resetDone'))
        success(t('auth.resetDone'))
        setMode('login')
        navigate('/login', { replace: true })
      }
    } catch (err) {
      const msg = errText(err)
      setErrors({ form: msg })
      toastError(msg)
    } finally {
      setBusy(false)
      skipRedirect.current = false
    }
  }

  const handleDemo = async () => {
    setBusy(true)
    try {
      await signInDemo()
      navigate('/dashboard', { replace: true })
    } catch (err) {
      toastError(errText(err))
    } finally {
      setBusy(false)
    }
  }

  const copyCode = async () => {
    if (!recoveryCode) return
    try {
      await navigator.clipboard.writeText(recoveryCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const finishRecovery = () => {
    setRecoveryCode(null)
    skipRedirect.current = false
    navigate('/dashboard', { replace: true })
  }

  const strength = passwordStrength(password)
  const title = mode === 'login' ? t('auth.welcome') : mode === 'register' ? t('auth.createTitle') : t('auth.resetTitle')
  const subtitle = mode === 'login' ? t('auth.welcomeSub') : mode === 'register' ? t('auth.createSub') : t('auth.resetSub')
  const heading = t('auth.brandHeadline').split('\n')

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="auth-canvas relative hidden flex-col justify-between overflow-hidden p-10 lg:flex xl:p-14">
        <div className="absolute inset-0 auth-grid" />
        <div className="relative z-10 flex items-center justify-between">
          <Logo light />
          <Badge className="border border-white/10 bg-white/5 text-white/60" variant="neutral">
            {backendMode === 'supabase' ? t('auth.cloudBadge') : t('auth.localBadge')}
          </Badge>
        </div>

        <div className="relative z-10 max-w-[520px] pb-2 pt-10">
          <h1 className="text-[42px] font-bold leading-[1.06] tracking-[-0.03em] text-white xl:text-[52px]">
            {heading[0]}
            <br />
            <span className="bg-gradient-to-r from-emerald-300 to-teal-400 bg-clip-text text-transparent">
              {heading[1]}
            </span>
          </h1>
          <p className="mt-5 max-w-[420px] text-[15px] leading-relaxed text-white/50">{t('auth.brandSub')}</p>

          <div className="mt-8 space-y-3">
            {[t('auth.feature1'), t('auth.feature2'), t('auth.feature3')].map((feature) => (
              <div key={feature} className="flex items-center gap-3 text-sm text-white/70">
                <span className="grid size-6 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                  <Check className="size-3.5" strokeWidth={2.5} />
                </span>
                {feature}
              </div>
            ))}
          </div>

          <div className="relative mt-10 max-w-[380px] rounded-2xl border border-white/10 bg-white/[0.055] p-5 shadow-2xl backdrop-blur-md">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
                  {t('dash.totalBalance')}
                </p>
                <p className="num mt-1.5 text-2xl font-bold tracking-tight text-white">₸ 2 485 000</p>
              </div>
              <span className="grid size-9 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                <Wallet className="size-4" />
              </span>
            </div>
            <div className="mt-5 flex h-[72px] items-end gap-2">
              {[36, 52, 42, 64, 48, 76, 60, 88, 70, 94].map((h, i) => (
                <div
                  key={i}
                  className={cn(
                    'flex-1 rounded-t-md',
                    i >= 7 ? 'bg-gradient-to-t from-emerald-500/40 to-emerald-400' : 'bg-white/10',
                  )}
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="flex items-center gap-1.5 text-[10px] text-emerald-300">
                <TrendingUp className="size-3" />+12.4%
              </span>
              <span className="text-[10px] text-white/30">KZT</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-[11px] text-white/35">
          <ShieldCheck className="size-3.5 text-emerald-400/70" />
          {t('auth.secureNote')}
        </div>
      </aside>

      {/* Form panel */}
      <main className="pt-safe relative flex min-h-dvh flex-col bg-bg">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand/[0.06] to-transparent" />
        <div className="relative flex items-center justify-between px-5 py-5 sm:px-8 lg:justify-end">
          <div className="lg:hidden">
            <Logo />
          </div>
          <button
            onClick={() => setPref(resolved === 'dark' ? 'light' : 'dark')}
            className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-muted transition hover:text-ink"
            aria-label={t('set.theme')}
          >
            {resolved === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>

        <div className="relative flex flex-1 items-center justify-center px-5 pb-12 pt-2 sm:px-8">
          <div className="w-full max-w-[400px] animate-fade-up">
            {mode === 'forgot' && (
              <button
                onClick={() => {
                  setMode('login')
                  navigate('/login')
                }}
                className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink"
              >
                <ArrowLeft className="size-3.5" />
                {t('common.back')}
              </button>
            )}

            <div className="mb-7">
              <div className="mb-3 flex items-center gap-2 lg:hidden">
                <Badge variant="brand">{backendMode === 'supabase' ? t('auth.cloudBadge') : t('auth.localBadge')}</Badge>
              </div>
              <h1 className="text-[28px] font-bold tracking-tight text-ink">{title}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                {mode === 'forgot' && resetStep === 2 ? t('auth.resetLocalHint') : subtitle}
              </p>
            </div>

            {notice && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-xs leading-relaxed text-emerald-700 dark:text-emerald-300">
                <Check className="mt-0.5 size-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === 'register' && (
                <Input
                  label={t('common.name')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('auth.namePlaceholder')}
                  error={errors.name}
                  autoComplete="name"
                />
              )}

              {!(mode === 'forgot' && resetStep === 2) && (
                <Input
                  label={t('common.email')}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  error={errors.email}
                  autoComplete="email"
                  inputMode="email"
                />
              )}

              {mode === 'forgot' && resetStep === 2 && (
                <Input
                  label={t('auth.recoveryCode')}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                  placeholder={t('auth.recoveryCodePlaceholder')}
                  error={errors.code}
                  className="font-mono tracking-widest"
                  autoComplete="one-time-code"
                />
              )}

              {(mode !== 'forgot' || resetStep === 2) && (
                <div>
                  <Input
                    label={mode === 'forgot' ? t('auth.newPassword') : t('common.password')}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    error={errors.password}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
                        aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    }
                  />
                  {mode === 'register' && password.length > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex flex-1 gap-1">
                        {[0, 1, 2, 3].map((i) => (
                          <span
                            key={i}
                            className={cn(
                              'h-1 flex-1 rounded-full transition-colors',
                              i < Math.max(1, strength.score)
                                ? strength.score <= 1
                                  ? 'bg-rose-400'
                                  : strength.score === 2
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                                : 'bg-ink/10',
                            )}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-muted">
                        {t(
                          (`auth.strength.${strength.labelKey}` as TranslationKey),
                        )}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {(mode === 'register' || (mode === 'forgot' && resetStep === 2)) && (
                <Input
                  label={t('auth.confirmPassword')}
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder={t('auth.confirmPlaceholder')}
                  error={errors.confirm}
                  autoComplete="new-password"
                />
              )}

              {mode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot')
                      navigate('/forgot')
                    }}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    {t('auth.forgot')}
                  </button>
                </div>
              )}

              {errors.form && (
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
                  {errors.form}
                </div>
              )}

              <Button type="submit" size="lg" loading={busy} className="w-full">
                {mode === 'login'
                  ? t('auth.signIn')
                  : mode === 'register'
                    ? t('auth.signUp')
                    : resetStep === 1
                      ? t('auth.sendReset')
                      : t('auth.resetSubmit')}
                {!busy && <ArrowRight className="ml-1 size-4" />}
              </Button>
            </form>

            {mode === 'login' && backendMode === 'local' && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-line" />
                  <span className="text-[10px] font-medium uppercase tracking-wider text-muted">{t('auth.or')}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
                <Button variant="secondary" size="lg" className="w-full" onClick={handleDemo} disabled={busy} icon={Sparkles}>
                  {t('auth.demo')}
                </Button>
                <p className="mt-2 text-center text-[10px] leading-relaxed text-muted">{t('auth.demoNote')}</p>
              </>
            )}

            <div className="mt-6 text-center text-xs text-muted">
              {mode === 'login' ? (
                <>
                  {t('auth.noAccount')}{' '}
                  <button
                    onClick={() => {
                      setMode('register')
                      navigate('/register')
                    }}
                    className="font-semibold text-brand hover:underline"
                  >
                    {t('auth.toSignUp')}
                  </button>
                </>
              ) : mode === 'register' ? (
                <>
                  {t('auth.hasAccount')}{' '}
                  <button
                    onClick={() => {
                      setMode('login')
                      navigate('/login')
                    }}
                    className="font-semibold text-brand hover:underline"
                  >
                    {t('auth.toSignIn')}
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="size-3" />
                  {t('auth.secureNote')}
                </span>
              )}
            </div>

            <div className="mt-8 flex items-center justify-center gap-2 text-[10px] text-muted/60">
              <ShieldCheck className="size-3.5" />
              {backendMode === 'supabase' ? 'Supabase Auth · RLS' : t('set.localModeTitle')} · {language.toUpperCase()}
            </div>
          </div>
        </div>
      </main>

      <Modal
        open={Boolean(recoveryCode)}
        onClose={finishRecovery}
        title={t('auth.recoveryTitle')}
        description={t('auth.recoveryText')}
        hideClose
        size="sm"
        footer={
          <Button className="w-full" onClick={finishRecovery} disabled={!recoverySaved}>
            {t('auth.continue')}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-brand/25 bg-brand/[0.06] px-4 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-brand/10 text-brand">
                <KeyRound className="size-4" />
              </span>
              <span className="font-mono text-lg font-bold tracking-[0.14em] text-ink">{recoveryCode}</span>
            </div>
            <button
              onClick={copyCode}
              className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
              aria-label={t('auth.copyCode')}
            >
              {copied ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}
            </button>
          </div>
          <p className="rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
            {t('auth.recoveryText')}
          </p>
          <Checkbox checked={recoverySaved} onChange={setRecoverySaved} label={t('auth.recoverySaved')} />
          <p className="flex items-center gap-1.5 text-[10px] text-muted">
            <Mail className="size-3" />
            {email}
          </p>
        </div>
      </Modal>

      <div className="sr-only">
        <Link to="/login">{t('auth.signIn')}</Link>
      </div>
    </div>
  )
}
