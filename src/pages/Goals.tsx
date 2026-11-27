import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpRight,
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import type { Goal } from '../types'
import { GOAL_COLORS, GOAL_ICONS } from '../types'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import {
  cn,
  daysInMonth,
  diffDays,
  formatDate,
  formatMoney,
  goalProgress,
  percent,
  todayISO,
  uid,
} from '../lib/utils'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Progress,
  Tabs,
} from '../components/ui'

type GoalTab = 'active' | 'completed' | 'all'

export default function Goals() {
  const { snapshot, removeGoal } = useData()
  const { t, locale } = useI18n()
  const { fmt, toDisplay } = useMoney()
  const { success, error: toastError } = useToast()

  const [tab, setTab] = useState<GoalTab>('active')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Goal | null>(null)
  const [fundsGoal, setFundsGoal] = useState<Goal | null>(null)
  const [fundsMode, setFundsMode] = useState<'add' | 'withdraw'>('add')
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null)
  const [deleting, setDeleting] = useState(false)

  const goals = snapshot?.goals ?? []
  const active = useMemo(
    () => goals.filter((g) => g.savedAmount < g.targetAmount).sort((a, b) => a.deadline.localeCompare(b.deadline)),
    [goals],
  )
  const completed = useMemo(
    () =>
      goals
        .filter((g) => g.savedAmount >= g.targetAmount)
        .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)),
    [goals],
  )
  const visible = tab === 'active' ? active : tab === 'completed' ? completed : [...active, ...completed]
  const totalSaved = goals.reduce((s, g) => s + g.savedAmount, 0)
  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0)

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (goal: Goal) => {
    setEditing(goal)
    setFormOpen(true)
  }

  const openFunds = (goal: Goal, mode: 'add' | 'withdraw') => {
    setFundsGoal(goal)
    setFundsMode(mode)
  }

  const confirmDelete = async () => {
    if (!deleteGoal) return
    setDeleting(true)
    try {
      await removeGoal(deleteGoal.id)
      success(t('goals.deleted'))
      setDeleteGoal(null)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title={t('goals.title')}
        subtitle={t('goals.subtitle')}
        action={
          <Button icon={Plus} onClick={openCreate}>
            {t('goals.new')}
          </Button>
        }
      />

      {goals.length > 0 && (
        <Card className="mb-5 p-5">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted sm:text-[10px]">
                {t('goals.saved')}
              </p>
              <p className="num mt-1 truncate text-base font-bold text-ink sm:text-xl">{fmt(totalSaved)}</p>
            </div>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted sm:text-[10px]">
                {t('goals.target')}
              </p>
              <p className="num mt-1 truncate text-base font-bold text-ink sm:text-xl">{fmt(totalTarget)}</p>
            </div>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted sm:text-[10px]">
                {t('dash.savingsProgress')}
              </p>
              <p className="num mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400 sm:text-xl">
                {percent(totalSaved, totalTarget)}%
              </p>
            </div>
          </div>
          <Progress value={percent(totalSaved, totalTarget)} className="mt-4" />
          <p className="mt-2 text-[10px] text-muted">
            {active.length} {t('goals.activeTab').toLowerCase()} · {completed.length} {t('goals.completedTab').toLowerCase()}
          </p>
        </Card>
      )}

      <div className="mb-4 flex items-center justify-between">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'active', label: t('goals.activeTab'), count: active.length },
            { value: 'completed', label: t('goals.completedTab'), count: completed.length },
            { value: 'all', label: t('goals.all'), count: goals.length },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={tab === 'completed' ? Check : Target}
            title={tab === 'completed' ? t('goals.noCompleted') : t('goals.empty')}
            description={tab === 'completed' ? undefined : t('goals.emptyDesc')}
            action={
              tab !== 'completed' ? (
                <Button icon={Plus} onClick={openCreate}>
                  {t('goals.new')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((goal) => {
            const progress = goalProgress(goal)
            const done = goal.savedAmount >= goal.targetAmount
            const days = diffDays(todayISO(), goal.deadline)
            const monthsLeft = Math.max(1, Math.ceil(days / 30))
            const remaining = Math.max(0, goal.targetAmount - goal.savedAmount)
            const monthly = remaining / monthsLeft
            return (
              <Card key={goal.id} className="group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                <div
                  className="pointer-events-none absolute -right-12 -top-12 size-32 rounded-full opacity-[0.09] blur-2xl"
                  style={{ backgroundColor: goal.color }}
                />
                <div className="relative flex items-start justify-between">
                  <span
                    className="grid size-11 place-items-center rounded-2xl text-xl"
                    style={{ backgroundColor: `${goal.color}18` }}
                  >
                    {goal.icon}
                  </span>
                  <div className="flex items-center gap-1">
                    {done ? (
                      <Badge variant="success" icon={Check}>
                        {t('goals.completedBadge')}
                      </Badge>
                    ) : (
                      <Badge variant={days < 0 ? 'danger' : days <= 30 ? 'warning' : 'neutral'} icon={CalendarDays}>
                        {days < 0 ? t('goals.overdue') : days === 0 ? t('common.today') : `${days} ${t('goals.daysShort')}`}
                      </Badge>
                    )}
                    <div className="ml-1 flex items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                      <button
                        onClick={() => openEdit(goal)}
                        className="grid size-7 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
                        aria-label={t('common.edit')}
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        onClick={() => setDeleteGoal(goal)}
                        className="grid size-7 place-items-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                </div>

                <h3 className="relative mt-3 truncate text-[15px] font-semibold text-ink">{goal.title}</h3>
                <p className="relative mt-0.5 text-[10px] text-muted">
                  {t('goals.deadline')}: {formatDate(goal.deadline, locale, true)}
                </p>

                <div className="relative mt-4 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="num truncate text-lg font-bold text-ink">{fmt(goal.savedAmount)}</p>
                    <p className="num mt-0.5 truncate text-[10px] text-muted">
                      {t('common.of')} {fmt(goal.targetAmount)}
                    </p>
                  </div>
                  <span className="num text-xl font-bold" style={{ color: goal.color }}>
                    {progress}%
                  </span>
                </div>

                <Progress value={progress} color={goal.color} className="relative mt-2.5" height="h-2" />

                <div className="relative mt-3 flex items-start justify-between gap-3 rounded-xl bg-surface2/70 px-3 py-2.5">
                  {done ? (
                    <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      {t('goals.reached')}
                    </p>
                  ) : (
                    <>
                      <div>
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">
                          {t('goals.monthlyNeeded')}
                        </p>
                        <p className="num mt-0.5 text-[11px] font-semibold text-ink">{fmt(monthly)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">
                          {t('goals.remaining')}
                        </p>
                        <p className="num mt-0.5 text-[11px] font-semibold text-ink">{fmt(remaining)}</p>
                      </div>
                    </>
                  )}
                </div>

                <div className="relative mt-3 flex items-center gap-2">
                  <Button size="sm" variant="subtle" className="flex-1" icon={Plus} onClick={() => openFunds(goal, 'add')}>
                    {t('goals.addFunds')}
                  </Button>
                  {goal.savedAmount > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openFunds(goal, 'withdraw')}
                      aria-label={t('goals.withdraw')}
                    >
                      <ArrowDownToLine className="size-3.5" />
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <GoalFormModal open={formOpen} onClose={() => setFormOpen(false)} goal={editing} />
      <GoalFundsModal
        open={Boolean(fundsGoal)}
        onClose={() => setFundsGoal(null)}
        goal={fundsGoal}
        mode={fundsMode}
      />

      <ConfirmDialog
        open={Boolean(deleteGoal)}
        onClose={() => setDeleteGoal(null)}
        onConfirm={confirmDelete}
        title={t('goals.deleteTitle')}
        description={t('goals.deleteDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={deleting}
      />
    </div>
  )
}

function GoalFormModal({ open, onClose, goal }: { open: boolean; onClose: () => void; goal: Goal | null }) {
  const { profile } = useAuth()
  const { saveGoal } = useData()
  const { t, locale } = useI18n()
  const { toDisplay, toBase } = useMoney()
  const { success, error: toastError } = useToast()

  const [title, setTitle] = useState('')
  const [target, setTarget] = useState('')
  const [saved, setSaved] = useState('')
  const [deadline, setDeadline] = useState('')
  const [icon, setIcon] = useState(GOAL_ICONS[0])
  const [color, setColor] = useState(GOAL_COLORS[0])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (goal) {
      setTitle(goal.title)
      setTarget(String(Math.round(toDisplay(goal.targetAmount))))
      setSaved(String(Math.round(toDisplay(goal.savedAmount))))
      setDeadline(goal.deadline)
      setIcon(goal.icon)
      setColor(goal.color)
    } else {
      setTitle('')
      setTarget('')
      setSaved('')
      const d = new Date()
      d.setMonth(d.getMonth() + 6)
      setDeadline(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d.getDate(), daysInMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`))).padStart(2, '0')}`)
      setIcon(GOAL_ICONS[0])
      setColor(GOAL_COLORS[0])
    }
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal?.id])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return
    const next: Record<string, string> = {}
    const targetNum = Number(target.replace(/\s/g, '').replace(',', '.'))
    const savedNum = saved ? Number(saved.replace(/\s/g, '').replace(',', '.')) : 0
    if (!title.trim()) next.title = t('errors.name')
    if (!Number.isFinite(targetNum) || targetNum <= 0) next.target = t('goals.targetRequired')
    if (savedNum < 0 || !Number.isFinite(savedNum)) next.saved = t('errors.saved')
    if (!deadline) next.deadline = t('goals.deadlineRequired')
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    try {
      const targetBase = toBase(targetNum)
      const savedBase = goal ? goal.savedAmount : toBase(savedNum)
      await saveGoal({
        id: goal?.id ?? uid(),
        userId: profile.id,
        title: title.trim(),
        targetAmount: targetBase,
        savedAmount: savedBase,
        deadline,
        color,
        icon,
        createdAt: goal?.createdAt ?? new Date().toISOString(),
        completedAt: savedBase >= targetBase ? goal?.completedAt ?? new Date().toISOString() : null,
      })
      success(goal ? t('goals.updated') : t('goals.created'))
      onClose()
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={goal ? t('goals.edit') : t('goals.new')}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="goal-form" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <form id="goal-form" onSubmit={submit} className="space-y-4">
        <Input
          label={t('goals.name')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t('goals.namePlaceholder')}
          error={errors.title}
          maxLength={60}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t('goals.targetAmount')}
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value.replace(/[^\d.,\s]/g, ''))}
            placeholder="0"
            error={errors.target}
          />
          <Input
            label={t('goals.savedAmount')}
            inputMode="decimal"
            value={saved}
            onChange={(e) => setSaved(e.target.value.replace(/[^\d.,\s]/g, ''))}
            placeholder="0"
            error={errors.saved}
            disabled={Boolean(goal)}
            hint={goal ? t('goals.contributeHint') : undefined}
          />
        </div>
        <Input
          label={t('goals.deadline')}
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
          error={errors.deadline}
          min={todayISO()}
        />
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">{t('goals.icon')}</p>
          <div className="flex flex-wrap gap-2">
            {GOAL_ICONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setIcon(item)}
                className={cn(
                  'grid size-10 place-items-center rounded-xl border text-lg transition',
                  icon === item ? 'border-brand bg-brand/10' : 'border-line bg-surface2 hover:border-ink/20',
                )}
                aria-label={item}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">{t('goals.color')}</p>
          <div className="flex flex-wrap gap-2">
            {GOAL_COLORS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setColor(item)}
                className="grid size-8 place-items-center rounded-full transition hover:scale-110"
                style={{ backgroundColor: item }}
                aria-label={item}
              >
                {color === item && <Check className="size-4 text-white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
        {target && deadline && (
          <p className="rounded-xl bg-brand/[0.07] px-3.5 py-2.5 text-[11px] text-muted">
            {t('goals.perMonthHint')}:{' '}
            <span className="font-semibold text-ink">
              {formatMoney(
                (toBase(Number(target.replace(/[^\d.,]/g, '').replace(',', '.')) || 0) -
                  (goal ? goal.savedAmount : toBase(Number(saved.replace(/[^\d.,]/g, '').replace(',', '.')) || 0))) /
                  Math.max(1, Math.ceil(diffDays(todayISO(), deadline) / 30)),
                'KZT',
              )}
            </span>
          </p>
        )}
      </form>
    </Modal>
  )
}

function GoalFundsModal({
  open,
  onClose,
  goal,
  mode,
}: {
  open: boolean
  onClose: () => void
  goal: Goal | null
  mode: 'add' | 'withdraw'
}) {
  const { addFunds, withdrawFunds } = useData()
  const { t, locale } = useI18n()
  const { fmt, toDisplay, toBase } = useMoney()
  const { success, error: toastError } = useToast()
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount('')
    setError('')
  }, [open])

  if (!goal) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = Number(amount.replace(/\s/g, '').replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(t('goals.amountPositive'))
      return
    }
    if (mode === 'withdraw' && toBase(parsed) > goal.savedAmount) {
      setError(t('goals.notEnough'))
      return
    }
    setSaving(true)
    try {
      if (mode === 'add') await addFunds(goal, toBase(parsed))
      else await withdrawFunds(goal, toBase(parsed))
      success(mode === 'add' ? t('goals.fundsAdded') : t('goals.fundsWithdrawn'))
      onClose()
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'add' ? t('goals.contributeTitle') : t('goals.withdrawTitle')}
      description={`${goal.title} · ${t('goals.saved')}: ${fmt(goal.savedAmount)}`}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="funds-form" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <form id="funds-form" onSubmit={submit} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface2/60 p-3.5">
          <span className="grid size-10 place-items-center rounded-xl text-xl" style={{ backgroundColor: `${goal.color}18` }}>
            {goal.icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{goal.title}</p>
            <p className="text-[10px] text-muted">
              {goalProgress(goal)}% · {t('goals.deadline')}: {formatDate(goal.deadline, locale, true)}
            </p>
          </div>
          <ArrowUpRight className="size-4 text-brand" />
        </div>
        <Input
          label={mode === 'add' ? t('goals.contributionAmount') : t('goals.withdrawAmount')}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))}
          placeholder="0"
          error={error}
          autoFocus
          hint={mode === 'withdraw' ? t('goals.contributeHint') : undefined}
        />
        <div className="grid grid-cols-3 gap-2">
          {[0.1, 0.25, 0.5].map((share) => {
            const base =
              mode === 'add' ? goal.targetAmount - goal.savedAmount : goal.savedAmount
            const value = Math.max(0, Math.round(toDisplay(base * share)))
            return (
              <button
                key={share}
                type="button"
                onClick={() => setAmount(String(value))}
                className="rounded-lg border border-line bg-surface2 px-2 py-2 text-[11px] font-medium text-muted transition hover:border-brand/40 hover:text-ink"
              >
                {share * 100}% · {fmt(base * share, { compact: true })}
              </button>
            )
          })}
        </div>
        <p className="flex items-center gap-1.5 text-[10px] text-muted">
          <Sparkles className="size-3 text-brand" />
          {t('goals.contributeHint')}
        </p>
      </form>
    </Modal>
  )
}
