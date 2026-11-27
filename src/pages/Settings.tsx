import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  Camera,
  Check,
  Cloud,
  Database,
  Download,
  HardDrive,
  Languages,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  TriangleAlert,
  Upload,
  UserRound,
  Wallet,
} from 'lucide-react'
import type { Currency, Language, ThemePref } from '../types'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import { LANGUAGE_LABELS, type TranslationKey } from '../lib/i18n'
import {
  CURRENCY_LIST,
  CURRENCIES,
  DEFAULT_RATES,
  cn,
  downloadCSV,
  formatDate,
  formatMoney,
  todayISO,
  transactionsToCSV,
} from '../lib/utils'
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  PageHeader,
  Select,
  Switch,
} from '../components/ui'

export default function Settings() {
  const {
    profile,
    mode,
    updateProfile,
    updatePassword,
    deleteAccount,
    signOut,
  } = useAuth()
  const { snapshot, loadDemo, clearData } = useData()
  const { t, locale, language, setLanguage } = useI18n()
  const { setPref } = useTheme()
  const { toast, success, error: toastError } = useToast()

  const [name, setName] = useState(profile?.name ?? '')
  const [avatar, setAvatar] = useState(profile?.avatarUrl ?? '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [rates, setRates] = useState<Record<Currency, string>>({
    KZT: '1',
    USD: String(profile?.preferences.rates.USD ?? DEFAULT_RATES.USD),
    EUR: String(profile?.preferences.rates.EUR ?? DEFAULT_RATES.EUR),
    RUB: String(profile?.preferences.rates.RUB ?? DEFAULT_RATES.RUB),
  })
  const [savingRates, setSavingRates] = useState(false)
  const [ratesError, setRatesError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({})
  const [savingPw, setSavingPw] = useState(false)

  const [clearOpen, setClearOpen] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [loadingDemo, setLoadingDemo] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteWord, setDeleteWord] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    setName(profile?.name ?? '')
    setAvatar(profile?.avatarUrl ?? '')
  }, [profile?.id, profile?.name, profile?.avatarUrl])

  useEffect(() => {
    if (!profile) return
    setRates({
      KZT: '1',
      USD: String(profile.preferences.rates.USD),
      EUR: String(profile.preferences.rates.EUR),
      RUB: String(profile.preferences.rates.RUB),
    })
  }, [profile?.preferences.rates.USD, profile?.preferences.rates.EUR, profile?.preferences.rates.RUB])

  const transactions = snapshot?.transactions ?? []
  const storageSize = useMemo(() => {
    if (mode !== 'local') return null
    try {
      const raw = localStorage.getItem('moneytrack.db.v1') ?? ''
      return `${(new Blob([raw]).size / 1024).toFixed(1)} KB`
    } catch {
      return null
    }
  }, [mode, snapshot])

  if (!profile) return null

  const saveProfile = async () => {
    if (!name.trim()) {
      toastError(t('errors.name'))
      return
    }
    setSavingProfile(true)
    try {
      await updateProfile({ name: name.trim(), avatarUrl: avatar })
      success(t('set.saved'))
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setSavingProfile(false)
    }
  }

  const handleAvatar = (file?: File) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toastError(t('set.avatarTypeError'))
      return
    }
    if (file.size > 300 * 1024) {
      toastError(t('set.avatarSizeError'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => setAvatar(String(reader.result))
    reader.onerror = () => toastError(t('errors.generic'))
    reader.readAsDataURL(file)
  }

  const handleTheme = async (theme: ThemePref) => {
    setPref(theme)
    try {
      await updateProfile({ theme })
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const handleLanguage = async (lang: Language) => {
    setLanguage(lang)
    try {
      await updateProfile({ language: lang })
      success(t('set.languageSaved'))
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const handleCurrency = async (currency: Currency) => {
    try {
      await updateProfile({ currency })
      success(t('set.currencySaved'))
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const saveRates = async () => {
    const parsed = {} as Record<Currency, number>
    for (const c of CURRENCY_LIST) {
      const val = Number(rates[c].replace(',', '.'))
      if (!Number.isFinite(val) || val <= 0) {
        setRatesError(t('set.rateError'))
        return
      }
      parsed[c] = c === 'KZT' ? 1 : val
    }
    setRatesError('')
    setSavingRates(true)
    try {
      await updateProfile({ preferences: { rates: parsed } })
      success(t('set.saved'))
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setSavingRates(false)
    }
  }

  const resetRates = async () => {
    setRates({
      KZT: '1',
      USD: String(DEFAULT_RATES.USD),
      EUR: String(DEFAULT_RATES.EUR),
      RUB: String(DEFAULT_RATES.RUB),
    })
    try {
      await updateProfile({ preferences: { rates: { ...DEFAULT_RATES } } })
      success(t('set.saved'))
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const togglePref = async (key: keyof typeof profile.preferences, value: boolean) => {
    try {
      await updateProfile({ preferences: { [key]: value } })
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    const errors: Record<string, string> = {}
    if (!currentPw) errors.current = t('errors.required')
    if (newPw.length < 8) errors.new = t('errors.password')
    if (newPw !== confirmPw) errors.confirm = t('errors.passwordMismatch')
    setPwErrors(errors)
    if (Object.keys(errors).length) return
    setSavingPw(true)
    try {
      await updatePassword(currentPw, newPw)
      success(t('set.passwordChanged'))
      setCurrentPw('')
      setNewPw('')
      setConfirmPw('')
    } catch (err) {
      const msg = t('errors.generic')
      setPwErrors({ form: msg })
      toastError(t('errors.generic'))
    } finally {
      setSavingPw(false)
    }
  }

  const exportAll = () => {
    if (!transactions.length) {
      toastError(t('set.exportEmpty'))
      return
    }
    downloadCSV(`moneytrack-all-${todayISO()}.csv`, transactionsToCSV(transactions, t, locale))
  }

  const handleClear = async () => {
    setClearing(true)
    try {
      await clearData()
      success(t('set.dataCleared'))
      setClearOpen(false)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setClearing(false)
    }
  }

  const handleDemo = async () => {
    setLoadingDemo(true)
    try {
      await loadDemo()
      setDemoOpen(false)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setLoadingDemo(false)
    }
  }

  const handleDelete = async () => {
    if (deleteWord !== t('set.deleteConfirmWord')) {
      toastError(t('set.deleteWordError'))
      return
    }
    setDeleting(true)
    try {
      await deleteAccount()
      toast(t('set.accountDeleted'), { tone: 'info' })
      navigate('/login', { replace: true })
    } catch {
      toastError(t('errors.generic'))
      setDeleting(false)
    }
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await signOut()
      navigate('/login')
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div>
      <PageHeader title={t('set.title')} subtitle={t('set.subtitle')} />

      <div className="space-y-4">
        {/* Profile */}
        <SettingsSection icon={UserRound} title={t('set.profile')} description={t('set.profileSub')}>
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="flex flex-row items-center gap-4 sm:flex-col sm:items-start">
              <Avatar name={name || profile.name} src={avatar} size={76} className="ring-4 ring-surface2" />
              <div className="flex flex-col gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handleAvatar(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <Button size="sm" variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()}>
                  {t('set.upload')}
                </Button>
                {avatar && (
                  <button
                    onClick={() => setAvatar('')}
                    className="text-[10px] font-medium text-muted transition hover:text-rose-500"
                  >
                    {t('set.removeAvatar')}
                  </button>
                )}
                <p className="hidden text-[9px] leading-relaxed text-muted sm:block">{t('set.avatarHint')}</p>
              </div>
            </div>

            <div className="flex-1 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label={t('common.name')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                />
                <Input
                  label={t('common.email')}
                  value={profile.email}
                  disabled
                  hint={t('set.emailReadonly')}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={saveProfile} loading={savingProfile}>
                  {t('common.save')}
                </Button>
                <Badge variant="neutral">{t('set.memberSince', { date: formatDate(profile.createdAt.slice(0, 10), locale, true) })}</Badge>
              </div>
            </div>
          </div>
        </SettingsSection>

        <div className="grid gap-4 xl:grid-cols-2">
          {/* Appearance */}
          <SettingsSection icon={Palette} title={t('set.appearance')} description={t('set.appearanceSub')}>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted">{t('set.theme')}</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'light', label: t('set.themeLight'), icon: Sun },
                    { value: 'dark', label: t('set.themeDark'), icon: Moon },
                    { value: 'system', label: t('set.themeSystem'), icon: Monitor },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon
                  const active = profile.theme === option.value
                  return (
                    <button
                      key={option.value}
                      onClick={() => handleTheme(option.value)}
                      className={cn(
                        'flex flex-col items-center gap-2 rounded-xl border p-3.5 text-xs font-medium transition',
                        active
                          ? 'border-brand/50 bg-brand/[0.06] text-ink ring-1 ring-brand/30'
                          : 'border-line bg-surface2/50 text-muted hover:border-ink/20 hover:text-ink',
                      )}
                    >
                      <Icon className={cn('size-4', active && 'text-brand')} />
                      {option.label}
                      {active && <span className="size-1 rounded-full bg-brand" />}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <Select
                label={t('set.language')}
                value={language}
                onChange={(e) => handleLanguage(e.target.value as Language)}
              >
                {(Object.keys(LANGUAGE_LABELS) as Language[]).map((lang) => (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang]}
                  </option>
                ))}
              </Select>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
                <Languages className="size-3" />
                {t('app.tagline')}
              </p>
            </div>
          </SettingsSection>

          {/* Currency */}
          <SettingsSection icon={Wallet} title={t('set.currency')} description={t('set.currencySub')}>
            <Select
              label={t('common.currency')}
              value={profile.currency}
              onChange={(e) => handleCurrency(e.target.value as Currency)}
            >
              {CURRENCY_LIST.map((currency) => (
                <option key={currency} value={currency}>
                  {CURRENCIES[currency].label} — {CURRENCIES[currency].name[language]}
                </option>
              ))}
            </Select>
            <div className="rounded-xl border border-line p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-ink">{t('set.rates')}</p>
                <button onClick={resetRates} className="text-[10px] font-medium text-brand hover:underline">
                  {t('set.resetRates')}
                </button>
              </div>
              <p className="mt-0.5 text-[10px] text-muted">{t('set.ratesSub')}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CURRENCY_LIST.map((currency) => (
                  <div key={currency}>
                    <label className="mb-1 block text-[10px] font-semibold text-muted">{currency}</label>
                    <input
                      inputMode="decimal"
                      value={rates[currency]}
                      onChange={(e) => setRates((prev) => ({ ...prev, [currency]: e.target.value.replace(/[^\d.,]/g, '') }))}
                      disabled={currency === 'KZT'}
                      className="h-9 w-full rounded-lg border border-line bg-surface2 px-2.5 text-xs text-ink outline-none focus:border-brand/60 focus:ring-2 focus:ring-brand/10 disabled:opacity-60"
                    />
                  </div>
                ))}
              </div>
              {ratesError && <p className="mt-2 text-[10px] text-rose-500">{ratesError}</p>}
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-[9px] leading-relaxed text-muted">{t('set.ratesHint')}</p>
                <Button size="sm" variant="secondary" onClick={saveRates} loading={savingRates}>
                  {t('common.save')}
                </Button>
              </div>
            </div>
          </SettingsSection>
        </div>

        {/* Notifications */}
        <SettingsSection icon={Bell} title={t('set.notifications')} description={t('set.notificationsSub')}>
          <div className="divide-y divide-line">
            <Switch
              checked={profile.preferences.budgetAlerts}
              onChange={(v) => void togglePref('budgetAlerts', v)}
              label={t('set.budgetAlerts')}
              description={t('set.budgetAlertsDesc')}
            />
            <Switch
              checked={profile.preferences.goalAlerts}
              onChange={(v) => void togglePref('goalAlerts', v)}
              label={t('set.goalAlerts')}
              description={t('set.goalAlertsDesc')}
            />
            <Switch
              checked={profile.preferences.reportAlerts}
              onChange={(v) => void togglePref('reportAlerts', v)}
              label={t('set.reportAlerts')}
              description={t('set.reportAlertsDesc')}
            />
            <Switch
              checked={profile.preferences.recurringAlerts}
              onChange={(v) => void togglePref('recurringAlerts', v)}
              label={t('set.recurringAlerts')}
              description={t('set.recurringAlertsDesc')}
            />
          </div>
        </SettingsSection>

        <div className="grid gap-4 xl:grid-cols-2">
          {/* Account */}
          <SettingsSection icon={Lock} title={t('set.account')} description={t('set.accountSub')}>
            <form onSubmit={changePassword} className="space-y-3">
              <p className="text-xs font-semibold text-ink">{t('set.changePassword')}</p>
              <Input
                label={t('set.currentPassword')}
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                error={pwErrors.current}
                autoComplete="current-password"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={t('set.newPassword')}
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  error={pwErrors.new}
                  autoComplete="new-password"
                />
                <Input
                  label={t('set.confirmNewPassword')}
                  type="password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  error={pwErrors.confirm}
                  autoComplete="new-password"
                />
              </div>
              {pwErrors.form && <p className="text-xs text-rose-500">{pwErrors.form}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="secondary" loading={savingPw}>
                  {t('set.changePassword')}
                </Button>
                <Button type="button" variant="ghost" icon={LogOut} onClick={handleLogout} loading={loggingOut}>
                  {t('common.logout')}
                </Button>
              </div>
            </form>

            <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <TriangleAlert className="size-3.5" />
                {t('set.dangerZone')}
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted">{t('set.deleteAccountSub')}</p>
              <Button
                size="sm"
                variant="ghost"
                icon={Trash2}
                className="mt-2 text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
                onClick={() => {
                  setDeleteWord('')
                  setDeleteOpen(true)
                }}
              >
                {t('set.deleteAccountBtn')}
              </Button>
            </div>
          </SettingsSection>

          {/* Data */}
          <SettingsSection icon={Database} title={t('set.data')} description={t('set.dataSub')}>
            <div className="space-y-3">
              <div className="rounded-xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-ink">{t('set.exportAll')}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{t('set.exportAllDesc')}</p>
                  </div>
                  <Button size="sm" variant="secondary" icon={Download} onClick={exportAll}>
                    CSV
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-ink">{t('set.demoData')}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{t('set.demoDataDesc')}</p>
                  </div>
                  <Button size="sm" variant="secondary" icon={Sparkles} onClick={() => setDemoOpen(true)}>
                    {t('set.loadDemo')}
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-ink">{t('set.clearData')}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{t('set.clearDataDesc')}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-500 hover:bg-rose-500/10"
                    onClick={() => setClearOpen(true)}
                  >
                    {t('set.clearDataBtn')}
                  </Button>
                </div>
              </div>

              {mode === 'local' && storageSize && (
                <p className="flex items-center gap-1.5 px-1 text-[10px] text-muted">
                  <HardDrive className="size-3" />
                  {t('set.storageUsed')}: {storageSize} · {t('set.offlineNote')}
                </p>
              )}
            </div>
          </SettingsSection>
        </div>

        {/* Storage mode */}
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
            {mode === 'supabase' ? <Cloud className="size-4" /> : <ShieldCheck className="size-4" />}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">
              {mode === 'supabase' ? t('set.cloudModeTitle') : t('set.localModeTitle')}
            </p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-muted">
              {mode === 'supabase' ? t('set.cloudModeDesc') : t('set.localModeDesc')}
            </p>
            <p className="mt-1 text-[9px] text-muted/70">{t('set.securityNote')}</p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={handleClear}
        title={t('set.clearTitle')}
        description={t('set.clearDesc')}
        confirmLabel={t('set.clearDataBtn')}
        cancelLabel={t('common.cancel')}
        loading={clearing}
      />

      <ConfirmDialog
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        onConfirm={handleDemo}
        title={t('set.demoData')}
        description={t('set.demoDataDesc')}
        confirmLabel={t('set.loadDemo')}
        cancelLabel={t('common.cancel')}
        loading={loadingDemo}
        danger={false}
      />

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('set.deleteTitle')}
        description={t('set.deleteDesc')}
        size="sm"
        footer={
          <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={handleDelete}
              loading={deleting}
              disabled={deleteWord !== t('set.deleteConfirmWord')}
            >
              {t('set.deleteAccountBtn')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-3.5 py-3 text-[11px] leading-relaxed text-rose-600 dark:text-rose-300">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {t('set.deleteDesc')}
          </div>
          <Input
            label={t('set.deleteConfirmLabel')}
            value={deleteWord}
            onChange={(e) => setDeleteWord(e.target.value)}
            placeholder={t('set.deleteConfirmWord')}
            autoFocus
          />
        </div>
      </Modal>
    </div>
  )
}

function SettingsSection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof UserRound
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-[11px] text-muted">{description}</p>}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  )
}
