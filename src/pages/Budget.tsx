import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import type { BudgetLimit } from '../types'
import { EXPENSE_CATEGORIES } from '../types'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import {
  addMonths,
  categoryTotals,
  daysLeftInMonth,
  formatMoney,
  monthKey,
  monthLabel,
  percent,
  prevMonthKey,
  uid,
} from '../lib/utils'
import type { TranslationKey } from '../lib/i18n'
import { categoryMeta } from '../lib/categories'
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
  Select,
} from '../components/ui'

export default function Budget() {
  const { snapshot, setBudget, setLimit, removeLimit } = useData()
  const { t, locale } = useI18n()
  const { fmt, toDisplay, toBase } = useMoney()
  const { success, error: toastError, toast } = useToast()

  const current = monthKey()
  const [month, setMonth] = useState(current)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [budgetValue, setBudgetValue] = useState('')
  const [budgetError, setBudgetError] = useState('')
  const [savingBudget, setSavingBudget] = useState(false)

  const [limitOpen, setLimitOpen] = useState(false)
  const [limitEditing, setLimitEditing] = useState<BudgetLimit | null>(null)
  const [limitCategory, setLimitCategory] = useState<string>('food')
  const [limitValue, setLimitValue] = useState('')
  const [limitError, setLimitError] = useState('')
  const [savingLimit, setSavingLimit] = useState(false)

  const [deleteLimit, setDeleteLimit] = useState<BudgetLimit | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [copying, setCopying] = useState(false)

  const budget = snapshot?.budgets.find((b) => b.month === month)
  const limits = useMemo(
    () => (snapshot?.limits ?? []).filter((l) => l.month === month),
    [snapshot?.limits, month],
  )
  const monthTx = useMemo(
    () => (snapshot?.transactions ?? []).filter((x) => x.type === 'expense' && x.date.startsWith(month)),
    [snapshot?.transactions, month],
  )
  const spent = monthTx.reduce((s, x) => s + x.amountBase, 0)
  const byCategory = categoryTotals(monthTx, 'expense')
  const spentByCategory = (category: string) =>
    byCategory.find((c) => c.category === category)?.amount ?? 0
  const remaining = (budget?.amount ?? 0) - spent
  const usage = budget ? percent(spent, budget.amount) : 0
  const daysLeft = daysLeftInMonth(month)
  const perDay = budget && daysLeft > 0 ? Math.max(0, remaining) / daysLeft : 0
  const limitsTotal = limits.reduce((s, l) => s + l.amount, 0)
  const unallocated = (budget?.amount ?? 0) - limitsTotal
  const isCurrent = month === current
  const prevLimits = (snapshot?.limits ?? []).filter((l) => l.month === prevMonthKey(month))

  const openBudgetModal = () => {
    setBudgetValue(budget ? String(Math.round(toDisplay(budget.amount) * 100) / 100) : '')
    setBudgetError('')
    setBudgetOpen(true)
  }

  const openLimitModal = (limit?: BudgetLimit) => {
    setLimitEditing(limit ?? null)
    setLimitCategory(limit?.category ?? 'food')
    setLimitValue(limit ? String(Math.round(toDisplay(limit.amount) * 100) / 100) : '')
    setLimitError('')
    setLimitOpen(true)
  }

  const saveBudget = async () => {
    const parsed = Number(budgetValue.replace(/\s/g, '').replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setBudgetError(t('errors.budget'))
      return
    }
    setSavingBudget(true)
    try {
      await setBudget(month, toBase(parsed))
      success(t('bud.budgetSaved'))
      setBudgetOpen(false)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setSavingBudget(false)
    }
  }

  const saveLimit = async () => {
    const parsed = Number(limitValue.replace(/\s/g, '').replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setLimitError(t('errors.limit'))
      return
    }
    setSavingLimit(true)
    try {
      await setLimit(month, limitCategory, toBase(parsed))
      success(t('bud.limitSaved'))
      setLimitOpen(false)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setSavingLimit(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteLimit) return
    setDeleting(true)
    try {
      await removeLimit(deleteLimit.id)
      success(t('bud.limitDeleted'))
      setDeleteLimit(null)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setDeleting(false)
    }
  }

  const copyPrevious = async () => {
    if (!prevLimits.length) {
      toast(t('common.noData'), { tone: 'info' })
      return
    }
    setCopying(true)
    try {
      for (const limit of prevLimits) {
        await setLimit(month, limit.category, limit.amount)
      }
      success(t('bud.copied'))
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setCopying(false)
    }
  }

  const warningLevel = budget ? (spent > budget.amount ? 'over' : usage >= 80 ? 'near' : 'ok') : 'none'

  return (
    <div>
      <PageHeader
        title={t('bud.title')}
        subtitle={t('bud.subtitle')}
        action={
          <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
            <button
              onClick={() => setMonth(addMonths(month, -1))}
              className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
              aria-label={t('report.previous')}
            >
              <ArrowLeft className="size-4" />
            </button>
            <span className="min-w-[128px] text-center text-xs font-semibold capitalize text-ink">
              {monthLabel(month, locale)}
            </span>
            <button
              onClick={() => isCurrent || setMonth(addMonths(month, 1))}
              disabled={isCurrent}
              className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink disabled:opacity-30"
              aria-label={t('report.next')}
            >
              <ArrowRight className="size-4" />
            </button>
          </div>
        }
      />

      {!budget ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title={t('bud.noBudget')}
            description={t('bud.noBudgetDesc')}
            action={
              <Button icon={Plus} onClick={openBudgetModal}>
                {t('bud.setBudget')}
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="relative overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand/[0.07] blur-3xl" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {t('bud.forMonth', { month: monthLabel(month, locale) })}
                </p>
                <button
                  onClick={openBudgetModal}
                  className="grid size-7 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
                  aria-label={t('bud.editBudget')}
                >
                  <Pencil className="size-3.5" />
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap items-end gap-3">
                <p className="num text-3xl font-bold tracking-tight text-ink sm:text-4xl">{fmt(budget.amount)}</p>
                <Badge
                  variant={warningLevel === 'over' ? 'danger' : warningLevel === 'near' ? 'warning' : 'success'}
                >
                  {warningLevel === 'over' ? t('bud.overLimit') : warningLevel === 'near' ? t('bud.nearLimit') : t('bud.onTrack')}
                </Badge>
              </div>

              <div className="mt-4 max-w-xl">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-muted">{t('bud.used')}: {percent(spent, budget.amount)}%</span>
                  <span className="num text-muted">
                    {fmt(spent)} / {fmt(budget.amount)}
                  </span>
                </div>
                <Progress
                  value={usage}
                  color={warningLevel === 'over' ? '#F43F5E' : warningLevel === 'near' ? '#F59E0B' : undefined}
                  height="h-2.5"
                />
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">{t('bud.spent')}</p>
                  <p className="num mt-0.5 text-sm font-bold text-ink">{fmt(spent)}</p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">{t('bud.remaining')}</p>
                  <p
                    className={
                      'num mt-0.5 text-sm font-bold ' +
                      (remaining < 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400')
                    }
                  >
                    {fmt(remaining)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">{t('bud.daysLeft')}</p>
                  <p className="num mt-0.5 text-sm font-bold text-ink">{daysLeft}</p>
                </div>
              </div>

              {isCurrent && daysLeft > 0 && (
                <p className="mt-4 inline-flex rounded-lg bg-surface2 px-3 py-2 text-[11px] text-muted">
                  {t('dash.perDay', { amount: fmt(perDay) })}
                </p>
              )}
            </div>

            <UsageRing percent={usage} over={warningLevel === 'over'} near={warningLevel === 'near'} />
          </div>
        </Card>
      )}

      {budget && warningLevel !== 'ok' && (
        <div
          className={
            'mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3.5 ' +
            (warningLevel === 'over'
              ? 'border-rose-500/25 bg-rose-500/[0.07]'
              : 'border-amber-500/25 bg-amber-500/[0.07]')
          }
        >
          <TriangleAlert className={warningLevel === 'over' ? 'mt-0.5 size-4 shrink-0 text-rose-500' : 'mt-0.5 size-4 shrink-0 text-amber-500'} />
          <div className="text-xs leading-relaxed">
            <p className={warningLevel === 'over' ? 'font-semibold text-rose-600 dark:text-rose-400' : 'font-semibold text-amber-700 dark:text-amber-400'}>
              {warningLevel === 'over' ? t('bud.overTitle') : t('bud.warningTitle')}
            </p>
            <p className="mt-0.5 text-muted">
              {warningLevel === 'over'
                ? t('bud.overText', { amount: fmt(Math.abs(remaining)) })
                : t('bud.warningText', { percent: usage, amount: fmt(Math.max(0, remaining)) })}
            </p>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight text-ink">{t('bud.categoryLimits')}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {t('bud.sumLimits')}: {fmt(limitsTotal)}
            {budget && (
              <>
                {' '}· {t('bud.leftToAllocate')}: <span className={unallocated < 0 ? 'font-semibold text-rose-500' : ''}>{fmt(unallocated)}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {prevLimits.length > 0 && (
            <Button variant="secondary" size="sm" icon={Copy} onClick={copyPrevious} loading={copying}>
              {t('bud.copyPrev')}
            </Button>
          )}
          <Button size="sm" icon={Plus} onClick={() => openLimitModal()}>
            {t('bud.addLimit')}
          </Button>
        </div>
      </div>

      {budget && limitsTotal > budget.amount && (
        <p className="mt-3 rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-700 dark:text-amber-300">
          {t('bud.limitSaved')}: {t('bud.sumLimits')} ({fmt(limitsTotal)}) &gt; {t('bud.totalBudget').toLowerCase()} ({fmt(budget.amount)})
        </p>
      )}

      {limits.length === 0 ? (
        <Card className="mt-3">
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand">
              <ReceiptText className="size-5" />
            </span>
            <p className="text-sm font-semibold text-ink">{t('bud.noLimits')}</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">{t('bud.noLimitsDesc')}</p>
            <Button size="sm" variant="secondary" icon={Plus} className="mt-4" onClick={() => openLimitModal()}>
              {t('bud.addLimit')}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {limits.map((limit) => {
            const meta = categoryMeta(limit.category)
            const Icon = meta.icon
            const catSpent = spentByCategory(limit.category)
            const catPercent = percent(catSpent, limit.amount)
            const over = catSpent > limit.amount
            const near = catPercent >= 80 && !over
            return (
              <Card key={limit.id} className="group p-4 transition hover:shadow-lift">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="grid size-9 place-items-center rounded-xl"
                      style={{ backgroundColor: `${meta.color}16`, color: meta.color }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-ink">{t(`cat.${limit.category}` as TranslationKey)}</p>
                      <p className="num mt-0.5 text-[10px] text-muted">
                        {fmt(catSpent)} / {fmt(limit.amount)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                    <button
                      onClick={() => openLimitModal(limit)}
                      className="grid size-7 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
                      aria-label={t('common.edit')}
                    >
                      <Pencil className="size-3" />
                    </button>
                    <button
                      onClick={() => setDeleteLimit(limit)}
                      className="grid size-7 place-items-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-500"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
                <Progress
                  value={catPercent}
                  color={over ? '#F43F5E' : near ? '#F59E0B' : meta.color}
                  className="mt-3"
                  height="h-1.5"
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className={over ? 'text-[10px] font-medium text-rose-500' : near ? 'text-[10px] font-medium text-amber-600 dark:text-amber-400' : 'text-[10px] text-muted'}>
                    {over
                      ? t('bud.over', { amount: fmt(catSpent - limit.amount) })
                      : t('bud.left', { amount: fmt(limit.amount - catSpent) })}
                  </span>
                  <Badge variant={over ? 'danger' : near ? 'warning' : 'success'}>
                    {over ? t('bud.overLimit') : near ? t('bud.nearLimit') : t('bud.onTrack')}
                  </Badge>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Budget modal */}
      <Modal
        open={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        title={budget ? t('bud.editBudget') : t('bud.setBudget')}
        description={t('bud.forMonth', { month: monthLabel(month, locale) })}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBudgetOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={saveBudget} loading={savingBudget}>
              {t('common.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input
            label={t('bud.monthlyBudget')}
            inputMode="decimal"
            value={budgetValue}
            onChange={(e) => setBudgetValue(e.target.value.replace(/[^\d.,\s]/g, ''))}
            placeholder={t('bud.amountPlaceholder')}
            error={budgetError}
            autoFocus
          />
          {budgetValue && (
            <p className="text-[11px] text-muted">
              ≈ {formatMoney(toBase(Number(budgetValue.replace(/[^\d.,]/g, '').replace(',', '.')) || 0), 'KZT')}
            </p>
          )}
          <p className="rounded-xl bg-surface2 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
            {t('bud.dailyAllowance')}: {fmt(Math.max(0, daysLeft > 0 ? (toBase(Number(budgetValue.replace(/[^\d.,]/g, '').replace(',', '.')) || 0) - spent) / daysLeft : 0))}
          </p>
        </div>
      </Modal>

      {/* Limit modal */}
      <Modal
        open={limitOpen}
        onClose={() => setLimitOpen(false)}
        title={limitEditing ? t('bud.editLimit') : t('bud.addLimit')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLimitOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={saveLimit} loading={savingLimit}>
              {t('common.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select
            label={t('common.category')}
            value={limitCategory}
            onChange={(e) => setLimitCategory(e.target.value)}
            disabled={Boolean(limitEditing)}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`cat.${c}` as TranslationKey)}
              </option>
            ))}
          </Select>
          <Input
            label={t('bud.limitAmount')}
            inputMode="decimal"
            value={limitValue}
            onChange={(e) => setLimitValue(e.target.value.replace(/[^\d.,\s]/g, ''))}
            placeholder={t('bud.amountPlaceholder')}
            error={limitError}
            autoFocus
          />
          <p className="rounded-xl bg-surface2 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
            {t('bud.spent')}: {fmt(spentByCategory(limitCategory))}
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteLimit)}
        onClose={() => setDeleteLimit(null)}
        onConfirm={confirmDelete}
        title={t('bud.deleteLimit')}
        description={deleteLimit ? t('bud.deleteLimitDesc', { category: t(`cat.${deleteLimit.category}` as TranslationKey) }) : ''}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={deleting}
      />
    </div>
  )
}

function UsageRing({ percent: value, over, near }: { percent: number; over: boolean; near: boolean }) {
  const { t } = useI18n()
  const safe = Math.max(0, Math.min(100, value))
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (safe / 100) * circumference
  const color = over ? '#F43F5E' : near ? '#F59E0B' : 'rgb(var(--brand))'
  return (
    <div className="relative mx-auto grid size-[136px] shrink-0 place-items-center">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="rgb(var(--border))" strokeWidth="9" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="num text-2xl font-bold text-ink">{value}%</span>
        <span className="text-[10px] text-muted">{t('bud.used')}</span>
      </div>
    </div>
  )
}
