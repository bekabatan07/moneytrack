import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Plus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useMoney } from '../hooks/useMoney'
import {
  addMonths,
  categoryTotals,
  daysLeftInMonth,
  formatDate,
  monthKey,
  monthLabel,
  monthName,
  percent,
  relativeDay,
} from '../lib/utils'
import type { TxType } from '../types'
import { categoryMeta } from '../lib/categories'
import { CashflowChart, CategoryDonut, ChartLegend } from '../components/Charts'
import { TransactionModal } from '../components/TransactionModal'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Progress,
  Skeleton,
} from '../components/ui'
import type { TranslationKey } from '../lib/i18n'

export default function Dashboard() {
  const { profile, isDemo, updateProfile } = useAuth()
  const { snapshot, loading } = useData()
  const { t, locale } = useI18n()
  const { fmt, fmtDirect, toDisplay, currency } = useMoney()
  const navigate = useNavigate()
  const [showAmounts, setShowAmounts] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalType, setModalType] = useState<TxType>('expense')

  const data = useMemo(() => {
    const txs = snapshot?.transactions ?? []
    const current = monthKey()
    const prev = addMonths(current, -1)
    const monthTx = txs.filter((tx) => tx.date.startsWith(current))
    const prevTx = txs.filter((tx) => tx.date.startsWith(prev))
    const sum = (list: typeof txs, type: TxType) =>
      list.filter((x) => x.type === type).reduce((s, x) => s + x.amountBase, 0)
    const income = sum(monthTx, 'income')
    const expense = sum(monthTx, 'expense')
    const prevIncome = sum(prevTx, 'income')
    const prevExpense = sum(prevTx, 'expense')
    const balance = txs.reduce((s, x) => s + (x.type === 'income' ? x.amountBase : -x.amountBase), 0)
    const budget = snapshot?.budgets.find((b) => b.month === current)
    const expenseTx = monthTx.filter((x) => x.type === 'expense')
    const categories = categoryTotals(expenseTx, 'expense')
    const top = categories.slice(0, 4)
    const restAmount = categories.slice(4).reduce((s, c) => s + c.amount, 0)
    const donut = [
      ...top.map((c) => ({
        name: t(`cat.${c.category}` as TranslationKey),
        value: toDisplay(c.amount),
        color: categoryMeta(c.category).color,
        category: c.category,
      })),
      ...(restAmount > 0
        ? [
            {
              name: t('cat.other'),
              value: toDisplay(restAmount),
              color: '#94A3B8',
              category: 'other',
            },
          ]
        : []),
    ]
    const months = Array.from({ length: 6 }, (_, i) => {
      const key = addMonths(current, i - 5)
      const list = txs.filter((x) => x.date.startsWith(key))
      const inc = sum(list, 'income')
      const exp = sum(list, 'expense')
      return {
        key,
        label: monthName(Number(key.slice(5, 7)) - 1, locale, true),
        income: toDisplay(inc),
        expense: toDisplay(exp),
        net: toDisplay(inc - exp),
      }
    })
    const goals = (snapshot?.goals ?? [])
      .filter((g) => g.savedAmount < g.targetAmount)
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
    const recent = [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
    return {
      balance,
      income,
      expense,
      prevIncome,
      prevExpense,
      budget,
      budgetSpent: expense,
      categories,
      donut,
      months,
      goals,
      recent,
      hasTx: txs.length > 0,
      totalCategories: toDisplay(expense),
      daysLeft: daysLeftInMonth(),
      savedTotal: (snapshot?.goals ?? []).reduce((s, g) => s + g.savedAmount, 0),
      savedTarget: (snapshot?.goals ?? []).reduce((s, g) => s + g.targetAmount, 0),
    }
  }, [snapshot, t, toDisplay, locale, currency])

  if (loading || !snapshot) return <DashboardSkeleton />

  const greetingKey: TranslationKey =
    new Date().getHours() < 12
      ? 'dash.greetingMorning'
      : new Date().getHours() >= 18
        ? 'dash.greetingEvening'
        : 'dash.greeting'
  const firstName = (profile?.name ?? '').trim().split(/\s+/)[0] || ''
  const hide = !showAmounts
  const money = (value: number, opts?: { sign?: boolean; compact?: boolean }) =>
    hide ? '••••' : fmt(value, opts)

  const delta = (cur: number, prev: number) => {
    if (!prev) return null
    return Math.round(((cur - prev) / prev) * 100)
  }

  const incomeDelta = delta(data.income, data.prevIncome)
  const expenseDelta = delta(data.expense, data.prevExpense)
  const budgetUsage = data.budget ? percent(data.budgetSpent, data.budget.amount) : 0
  const budgetLeft = data.budget ? data.budget.amount - data.budgetSpent : 0
  const perDay = data.budget && data.daysLeft > 0 ? Math.max(0, budgetLeft) / data.daysLeft : 0
  const savingsProgress = percent(data.savedTotal, data.savedTarget)
  const canOnboard = !data.hasTx && !profile?.preferences.onboardingDismissed

  const openModal = (type: TxType) => {
    setModalType(type)
    setModalOpen(true)
  }

  const dismissOnboarding = () => {
    void updateProfile({ preferences: { onboardingDismissed: true } }).catch(() => {})
  }

  return (
    <div>
      <PageHeader
        title={t(greetingKey, { name: firstName })}
        subtitle={t('dash.subtitle')}
        action={
          <>
            <Button variant="secondary" size="md" icon={Plus} onClick={() => openModal('income')} className="hidden sm:inline-flex">
              {t('tx.addIncome')}
            </Button>
            <Button size="md" icon={Plus} onClick={() => openModal('expense')}>
              {t('tx.addExpense')}
            </Button>
          </>
        }
      />

      {isDemo && (
        <div className="mb-5 flex flex-col gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 sm:flex-row sm:items-center">
          <Sparkles className="size-4 shrink-0" />
          <p className="flex-1">{t('dash.demoBanner')}</p>
          <Link to="/settings" className="font-semibold underline underline-offset-2">
            {t('nav.settings')}
          </Link>
        </div>
      )}

      {canOnboard && (
        <div className="relative mb-5 overflow-hidden rounded-2xl border border-brand/20 bg-gradient-to-br from-brand/[0.09] via-surface to-surface p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-brand/10 blur-3xl" />
          <button
            onClick={dismissOnboarding}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-muted transition hover:bg-surface2 hover:text-ink"
            aria-label={t('common.close')}
          >
            <X className="size-4" />
          </button>
          <Badge variant="brand" icon={Sparkles}>
            {t('dash.welcomeTitle')}
          </Badge>
          <h2 className="mt-3 text-lg font-bold tracking-tight text-ink">{t('dash.welcomeTitle')}</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">{t('dash.welcomeText')}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { n: 1, title: t('dash.step1'), desc: t('dash.step1Desc'), action: () => openModal('expense') },
              { n: 2, title: t('dash.step2'), desc: t('dash.step2Desc'), action: () => navigate('/budget') },
              { n: 3, title: t('dash.step3'), desc: t('dash.step3Desc'), action: () => navigate('/goals') },
            ].map((step) => (
              <button
                key={step.n}
                onClick={step.action}
                className="group rounded-xl border border-line bg-surface/80 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-card"
              >
                <span className="grid size-6 place-items-center rounded-lg bg-brand/10 text-[11px] font-bold text-brand">
                  {step.n}
                </span>
                <p className="mt-2 text-xs font-semibold text-ink">{step.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{step.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="relative overflow-hidden border-0 bg-navy-900 p-5 text-white shadow-lift">
          <div className="pointer-events-none absolute -right-16 -top-16 size-44 rounded-full bg-emerald-400/20 blur-2xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.07] dot-grid" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                {t('dash.totalBalance')}
              </p>
              <p className="num mt-2 text-[26px] font-bold leading-none tracking-tight sm:text-[28px]">
                {money(data.balance)}
              </p>
            </div>
            <button
              onClick={() => setShowAmounts((v) => !v)}
              className="rounded-lg p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white"
              aria-label={showAmounts ? t('dash.hideAmounts') : t('dash.showAmounts')}
            >
              {showAmounts ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </button>
          </div>
          <div className="relative mt-4 flex items-center gap-2 text-[11px] text-white/50">
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-medium text-emerald-300">
              <ArrowUpRight className="size-3" />
              {hide ? '••' : fmt(data.income, { compact: true })}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-medium text-white/70">
              <ArrowDownRight className="size-3" />
              {hide ? '••' : fmt(data.expense, { compact: true })}
            </span>
            <span className="ml-auto text-[10px]">{monthLabel(monthKey(), locale)}</span>
          </div>
        </Card>

        <KpiCard
          label={t('dash.monthIncome')}
          value={money(data.income)}
          icon={TrendingUp}
          iconClass="bg-emerald-500/10 text-emerald-500"
          delta={incomeDelta}
          positive="up"
        />
        <KpiCard
          label={t('dash.monthExpense')}
          value={money(data.expense)}
          icon={TrendingDown}
          iconClass="bg-rose-500/10 text-rose-500"
          delta={expenseDelta}
          positive="down"
        />
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <span className="grid size-9 place-items-center rounded-xl bg-sky-500/10 text-sky-500">
              <Wallet className="size-[18px]" />
            </span>
            <Link to="/budget" className="text-[11px] font-semibold text-brand hover:underline">
              {t('nav.budget')}
            </Link>
          </div>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t('dash.budgetLeft')}
          </p>
          <p className="num mt-1 text-xl font-bold tracking-tight text-ink">
            {data.budget ? money(budgetLeft) : t('dash.budgetNotSet')}
          </p>
          {data.budget ? (
            <>
              <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                <span>{t('dash.monthProgress', { percent: budgetUsage })}</span>
                <span>{t('dash.ofBudget', { amount: money(data.budget.amount) })}</span>
              </div>
              <Progress
                value={budgetUsage}
                color={budgetUsage > 100 ? '#F43F5E' : budgetUsage >= 80 ? '#F59E0B' : undefined}
                className="mt-1.5"
                height="h-1.5"
              />
            </>
          ) : (
            <Link to="/budget" className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline">
              {t('dash.setBudget')}
              <ArrowUpRight className="size-3" />
            </Link>
          )}
        </Card>
      </div>

      {/* Charts */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="p-5 xl:col-span-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-ink">{t('dash.cashflow')}</h3>
              <p className="mt-0.5 text-xs text-muted">{t('dash.cashflowSub')}</p>
            </div>
            <ChartLegend
              items={[
                { label: t('common.income'), color: '#10B981' },
                { label: t('common.expense'), color: '#94A3B8' },
              ]}
            />
          </div>
          <div className="mt-2">
            <CashflowChart
              data={data.months}
              fmt={(v) => fmtDirect(v)}
              labels={{ income: t('common.income'), expense: t('common.expense') }}
            />
          </div>
        </Card>

        <Card className="flex flex-col p-5 xl:col-span-4">
          <CardHeader
            className="p-0"
            title={t('dash.byCategory')}
            description={t('dash.byCategorySub')}
            action={
              <Link to="/analytics" className="text-[11px] font-semibold text-brand hover:underline">
                {t('common.more')}
              </Link>
            }
          />
          {data.categories.length === 0 ? (
            <EmptyState
              icon={TrendingDown}
              title={t('dash.emptyChart')}
              className="flex-1 py-8"
            />
          ) : (
            <>
              <CategoryDonut
                data={data.donut}
                total={data.totalCategories}
                centerLabel={t('common.total')}
                fmt={(v) => fmtDirect(v)}
                height={190}
              />
              <div className="mt-1 space-y-2">
                {data.categories.slice(0, 5).map((cat) => {
                  const meta = categoryMeta(cat.category)
                  return (
                    <div key={cat.category} className="flex items-center gap-2.5">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
                      <span className="min-w-0 flex-1 truncate text-xs text-muted">
                        {t(`cat.${cat.category}` as TranslationKey)}
                      </span>
                      <span className="text-[10px] text-muted/70">{percent(cat.amount, data.expense)}%</span>
                      <span className="num text-xs font-semibold text-ink">{money(cat.amount)}</span>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Lower grid */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title={t('dash.recent')}
            action={
              <Link to="/transactions" className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline">
                {t('common.viewAll')}
                <ArrowUpRight className="size-3" />
              </Link>
            }
          />
          {data.recent.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={t('dash.noTx')}
              description={t('dash.noTxDesc')}
              action={<Button size="sm" icon={Plus} onClick={() => openModal('expense')}>{t('dash.addFirst')}</Button>}
            />
          ) : (
            <div className="mt-3 divide-y divide-line px-5 pb-2">
              {data.recent.map((tx) => {
                const meta = categoryMeta(tx.category)
                const Icon = meta.icon
                return (
                  <div key={tx.id} className="flex items-center gap-3 py-3">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl"
                      style={{ backgroundColor: `${meta.color}16`, color: meta.color }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">
                        {tx.comment || t(`cat.${tx.category}` as TranslationKey)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {t(`cat.${tx.category}` as TranslationKey)} ·{' '}
                        {relativeDay(tx.date, { today: t('common.today'), yesterday: t('common.yesterday') }, locale)}
                      </p>
                    </div>
                    <span
                      className={
                        'num shrink-0 text-[13px] font-semibold ' +
                        (tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink')
                      }
                    >
                      {hide ? '••••' : `${tx.type === 'income' ? '+' : '−'}${fmt(tx.amountBase)}`}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <div className="space-y-4 xl:col-span-5">
          <Card className="p-5">
            <CardHeader
              className="p-0"
              title={t('dash.goals')}
              description={`${t('dash.savingsProgress')} · ${savingsProgress}%`}
              action={
                <Link to="/goals" className="text-[11px] font-semibold text-brand hover:underline">
                  {t('common.viewAll')}
                </Link>
              }
            />
            {data.goals.length === 0 ? (
              <EmptyState
                icon={Target}
                title={t('dash.noGoals')}
                description={t('dash.noGoalsDesc')}
                action={<Button size="sm" variant="secondary" onClick={() => navigate('/goals')}>{t('goals.new')}</Button>}
                className="py-7"
              />
            ) : (
              <div className="mt-3 space-y-3.5">
                {data.goals.slice(0, 3).map((goal) => {
                  const progress = percent(goal.savedAmount, goal.targetAmount)
                  return (
                    <Link key={goal.id} to="/goals" className="block group">
                      <div className="flex items-center gap-3">
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-xl text-base"
                          style={{ backgroundColor: `${goal.color}18` }}
                        >
                          {goal.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-ink">{goal.title}</p>
                            <span className="num text-[11px] font-semibold text-muted">{progress}%</span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-muted">
                            {money(goal.savedAmount)} {t('common.of')} {money(goal.targetAmount)}
                          </p>
                        </div>
                      </div>
                      <Progress value={progress} color={goal.color} className="mt-2" height="h-1.5" />
                    </Link>
                  )
                })}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">{t('bud.title')}</h3>
                <p className="mt-0.5 text-xs text-muted">{monthLabel(monthKey(), locale)}</p>
              </div>
              <Link to="/budget" className="text-[11px] font-semibold text-brand hover:underline">
                {t('common.more')}
              </Link>
            </div>
            {data.budget ? (
              <>
                <div className="mt-3 flex items-end justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('bud.spent')}</p>
                    <p className="num mt-0.5 text-lg font-bold text-ink">{money(data.budgetSpent)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('bud.remaining')}</p>
                    <p
                      className={
                        'num mt-0.5 text-lg font-bold ' +
                        (budgetLeft < 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400')
                      }
                    >
                      {money(budgetLeft)}
                    </p>
                  </div>
                </div>
                <Progress
                  value={budgetUsage}
                  color={budgetUsage > 100 ? '#F43F5E' : budgetUsage >= 80 ? '#F59E0B' : undefined}
                  className="mt-2.5"
                  height="h-2"
                />
                <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                  <span>{t('dash.monthProgress', { percent: budgetUsage })}</span>
                  <span>{t('bud.daysLeft')}: {data.daysLeft}</span>
                </div>
                <p className="mt-2 rounded-lg bg-surface2 px-3 py-2 text-[10px] text-muted">
                  {t('dash.perDay', { amount: money(perDay) })}
                </p>
              </>
            ) : (
              <div className="mt-3 rounded-xl border border-dashed border-line px-4 py-4 text-center">
                <p className="text-xs font-medium text-ink">{t('dash.budgetNotSet')}</p>
                <Button size="sm" variant="subtle" className="mt-2" onClick={() => navigate('/budget')}>
                  {t('dash.setBudget')}
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>

      <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} defaultType={modalType} />
    </div>
  )
}

function KpiCard({
  label,
  value,
  icon: Icon,
  iconClass,
  delta,
  positive,
}: {
  label: string
  value: string
  icon: typeof TrendingUp
  iconClass: string
  delta: number | null
  positive: 'up' | 'down'
}) {
  const { t } = useI18n()
  const good = delta === null ? null : positive === 'up' ? delta >= 0 : delta <= 0
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <span className={`grid size-9 place-items-center rounded-xl ${iconClass}`}>
          <Icon className="size-[18px]" />
        </span>
        {delta !== null && (
          <Badge variant={good ? 'success' : 'danger'} icon={delta >= 0 ? ArrowUpRight : ArrowDownRight}>
            {delta > 0 ? '+' : ''}
            {delta}%
          </Badge>
        )}
      </div>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="num mt-1 text-xl font-bold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-[10px] text-muted">{t('dash.vsPrev')}</p>
    </Card>
  )
}

function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 h-4 w-80" />
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[132px] rounded-2xl" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <Skeleton className="h-[360px] rounded-2xl xl:col-span-8" />
        <Skeleton className="h-[360px] rounded-2xl xl:col-span-4" />
      </div>
    </div>
  )
}
