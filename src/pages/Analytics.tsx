import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  FileBarChart,
  PieChart,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useMoney } from '../hooks/useMoney'
import {
  addDays,
  addMonths,
  categoryTotals,
  daysInMonth,
  endOfMonth,
  formatDate,
  monthKey,
  monthLabel,
  monthName,
  percent,
  prevMonthKey,
  startOfWeek,
  todayISO,
  weekdayName,
} from '../lib/utils'
import type { TranslationKey } from '../lib/i18n'
import { categoryMeta } from '../lib/categories'
import { CategoryDonut, ChartLegend, DailyBars, TrendChart } from '../components/Charts'
import { ReportModal } from '../components/ReportModal'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Progress,
  Segmented,
} from '../components/ui'

type Period = 'week' | 'month' | 'year'

export default function Analytics() {
  const { snapshot } = useData()
  const { t, locale } = useI18n()
  const { fmt, fmtDirect, toDisplay } = useMoney()
  const [period, setPeriod] = useState<Period>('month')
  const [reportOpen, setReportOpen] = useState(false)

  const calc = useMemo(() => {
    const txs = snapshot?.transactions ?? []
    const today = todayISO()
    const currentMonth = monthKey()

    let start: string
    let end = today
    let prevStart: string
    let prevEnd: string

    if (period === 'week') {
      start = startOfWeek(today)
      prevStart = addDays(start, -7)
      prevEnd = addDays(start, -1)
    } else if (period === 'month') {
      start = `${currentMonth}-01`
      const prev = prevMonthKey()
      prevStart = `${prev}-01`
      prevEnd = endOfMonth(prev)
    } else {
      start = `${today.slice(0, 4)}-01-01`
      const y = Number(today.slice(0, 4)) - 1
      prevStart = `${y}-01-01`
      prevEnd = `${y}-12-31`
    }

    const inRange = (date: string, a: string, b: string) => date >= a && date <= b
    const periodTx = txs.filter((x) => inRange(x.date, start, end))
    const prevTx = txs.filter((x) => inRange(x.date, prevStart, prevEnd))
    const sum = (list: typeof txs, type: 'income' | 'expense') =>
      list.filter((x) => x.type === type).reduce((s, x) => s + x.amountBase, 0)
    const income = sum(periodTx, 'income')
    const expense = sum(periodTx, 'expense')
    const prevExpense = sum(prevTx, 'expense')
    const prevIncome = sum(prevTx, 'income')
    const delta = prevExpense > 0 ? Math.round(((expense - prevExpense) / prevExpense) * 100) : null
    const elapsedDays =
      period === 'week'
        ? 7
        : period === 'month'
          ? Number(today.slice(8, 10))
          : Math.ceil((new Date(today).getTime() - new Date(`${today.slice(0, 4)}-01-01`).getTime()) / 86_400_000) + 1

    const categories = categoryTotals(periodTx, 'expense')
    const donut = categories.slice(0, 5).map((c) => ({
      name: t(`cat.${c.category}` as TranslationKey),
      value: toDisplay(c.amount),
      color: categoryMeta(c.category).color,
      category: c.category,
    }))

    const months = Array.from({ length: 6 }, (_, i) => {
      const key = addMonths(currentMonth, i - 5)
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

    let daily: { label: string; value: number }[] = []
    if (period === 'week') {
      for (let i = 0; i < 7; i++) {
        const d = addDays(start, i)
        const val = periodTx
          .filter((x) => x.type === 'expense' && x.date === d)
          .reduce((s, x) => s + x.amountBase, 0)
        daily.push({
          label: weekdayName(d, locale, true),
          value: toDisplay(val),
        })
      }
    } else if (period === 'month') {
      const days = daysInMonth(currentMonth)
      for (let i = 1; i <= days; i++) {
        const d = `${currentMonth}-${String(i).padStart(2, '0')}`
        const val = periodTx
          .filter((x) => x.type === 'expense' && x.date === d)
          .reduce((s, x) => s + x.amountBase, 0)
        daily.push({ label: String(i), value: toDisplay(val) })
      }
    } else {
      for (let i = 0; i < 12; i++) {
        const key = addMonths(`${today.slice(0, 4)}-01`, i)
        const val = periodTx
          .filter((x) => x.type === 'expense' && x.date.startsWith(key))
          .reduce((s, x) => s + x.amountBase, 0)
        daily.push({
          label: monthName(Number(key.slice(5, 7)) - 1, locale, true),
          value: toDisplay(val),
        })
      }
    }

    const largest = [...periodTx]
      .filter((x) => x.type === 'expense')
      .sort((a, b) => b.amountBase - a.amountBase)[0]

    return {
      start,
      end,
      periodTx,
      income,
      expense,
      prevIncome,
      prevExpense,
      delta,
      incomeDelta: prevIncome > 0 ? Math.round(((income - prevIncome) / prevIncome) * 100) : null,
      categories,
      donut,
      months,
      daily,
      largest,
      avgDay: elapsedDays > 0 ? expense / elapsedDays : 0,
      savingsRate: income > 0 ? Math.round(((income - expense) / income) * 100) : 0,
      count: periodTx.length,
    }
  }, [snapshot, period, t, locale, toDisplay])

  const periodLabel =
    period === 'week'
      ? `${formatDate(calc.start, locale)} – ${formatDate(calc.end, locale, true)}`
      : period === 'month'
        ? monthLabel(monthKey(), locale)
        : new Date().getFullYear().toString()

  const addLink = (
    <Link to="/transactions">
      <Button size="sm" icon={Plus}>
        {t('tx.addExpense')}
      </Button>
    </Link>
  )

  return (
    <div>
      <PageHeader
        title={t('an.title')}
        subtitle={t('an.subtitle')}
        action={
          <>
            <Button variant="secondary" icon={FileBarChart} onClick={() => setReportOpen(true)}>
              {t('an.monthReport')}
            </Button>
            {addLink}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-2.5 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'week', label: t('an.week') },
            { value: 'month', label: t('an.month') },
            { value: 'year', label: t('an.year') },
          ]}
          className="w-full sm:w-auto"
        />
        <div className="flex items-center gap-2 px-1 text-[11px] text-muted">
          <ChartNoAxesCombined className="size-3.5 text-brand" />
          <span className="capitalize">{periodLabel}</span>
          <span className="text-muted/40">·</span>
          <span>
            {calc.count} {t('tx.count')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label={t('an.totalExpenses')}
          value={fmt(calc.expense)}
          icon={TrendingDown}
          iconClass="bg-rose-500/10 text-rose-500"
          delta={calc.delta}
          deltaPositive="down"
          hint={t('an.vsPrev')}
        />
        <MetricCard
          label={t('an.income')}
          value={fmt(calc.income)}
          icon={TrendingUp}
          iconClass="bg-emerald-500/10 text-emerald-500"
          delta={calc.incomeDelta}
          deltaPositive="up"
          hint={t('an.vsPrev')}
        />
        <MetricCard
          label={t('an.savingsRate')}
          value={`${calc.savingsRate}%`}
          icon={Wallet}
          iconClass="bg-sky-500/10 text-sky-500"
          hint={t('an.net') + ': ' + fmt(calc.income - calc.expense)}
        />
        <MetricCard
          label={t('an.avgPerDay')}
          value={fmt(calc.avgDay)}
          icon={PieChart}
          iconClass="bg-violet-500/10 text-violet-500"
          hint={period === 'week' ? t('an.weeklyExpenses') : period === 'month' ? t('an.monthlyExpenses') : t('an.yearlyExpenses')}
        />
      </div>

      {calc.count === 0 ? (
        <Card className="mt-4">
          <EmptyState
            icon={ChartNoAxesCombined}
            title={t('an.noData')}
            description={t('an.noDataDesc')}
            action={addLink}
          />
        </Card>
      ) : (
        <>
          <div className="mt-4 grid gap-4 xl:grid-cols-12">
            <Card className="p-5 xl:col-span-8">
              <CardHeader
                className="p-0"
                title={t('an.comparison')}
                description={t('an.comparisonSub')}
                action={
                  <ChartLegend
                    items={[
                      { label: t('an.income'), color: '#10B981' },
                      { label: t('an.expenses'), color: '#94A3B8' },
                    ]}
                  />
                }
              />
              <div className="mt-2">
                <TrendChart
                  data={calc.months}
                  fmt={fmtDirect}
                  labels={{ income: t('an.income'), expense: t('an.expenses') }}
                  height={290}
                />
              </div>
            </Card>

            <Card className="flex flex-col p-5 xl:col-span-4">
              <CardHeader
                className="p-0"
                title={t('an.topCategories')}
                description={t('an.topSub')}
              />
              <CategoryDonut
                data={calc.donut}
                total={toDisplay(calc.expense)}
                centerLabel={t('an.expenses')}
                fmt={fmtDirect}
                height={190}
              />
              <div className="space-y-2.5">
                {calc.categories.slice(0, 5).map((cat) => {
                  const meta = categoryMeta(cat.category)
                  return (
                    <div key={cat.category} className="flex items-center gap-2.5">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
                      <span className="min-w-0 flex-1 truncate text-xs text-muted">
                        {t(`cat.${cat.category}` as TranslationKey)}
                      </span>
                      <span className="num text-xs font-semibold text-ink">{fmt(cat.amount)}</span>
                      <span className="w-8 text-right text-[10px] text-muted">
                        {percent(cat.amount, calc.expense)}%
                      </span>
                    </div>
                  )
                })}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-12">
            <Card className="p-5 xl:col-span-7">
              <CardHeader
                className="p-0"
                title={
                  period === 'week'
                    ? t('an.weeklyExpenses')
                    : period === 'month'
                      ? t('an.monthlyExpenses')
                      : t('an.yearlyExpenses')
                }
                description={t('an.byDay')}
              />
              <div className="mt-2">
                <DailyBars data={calc.daily} fmt={fmtDirect} height={270} />
              </div>
            </Card>

            <Card className="overflow-hidden xl:col-span-5">
              <CardHeader
                title={t('an.topCategories')}
                description={t('an.topSub')}
              />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-y border-line bg-surface2/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      <th className="px-5 py-2.5">{t('an.category')}</th>
                      <th className="px-2 py-2.5 text-center">{t('an.operations')}</th>
                      <th className="px-5 py-2.5 text-right">{t('an.amount')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {calc.categories.map((cat) => {
                      const meta = categoryMeta(cat.category)
                      return (
                        <tr key={cat.category} className="text-xs">
                          <td className="px-5 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="size-2 rounded-full" style={{ backgroundColor: meta.color }} />
                              <span className="text-ink">{t(`cat.${cat.category}` as TranslationKey)}</span>
                            </div>
                            <Progress
                              value={percent(cat.amount, calc.expense)}
                              color={meta.color}
                              className="mt-1.5 max-w-[110px]"
                              height="h-1"
                            />
                          </td>
                          <td className="px-2 py-2.5 text-center text-muted">{cat.count}</td>
                          <td className="num px-5 py-2.5 text-right font-semibold text-ink">{fmt(cat.amount)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {calc.largest && (
                <div className="mx-5 mb-5 mt-3 rounded-xl bg-surface2 px-3.5 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('an.biggest')}</p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="truncate text-xs text-ink">
                      {calc.largest.comment || t(`cat.${calc.largest.category}` as TranslationKey)}
                      <span className="ml-1.5 text-muted">
                        · {formatDate(calc.largest.date, locale)}
                      </span>
                    </p>
                    <p className="num shrink-0 text-xs font-bold text-ink">{fmt(calc.largest.amountBase)}</p>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} initialMonth={prevMonthKey()} />
    </div>
  )
}

function MetricCard({
  label,
  value,
  icon: Icon,
  iconClass,
  delta,
  deltaPositive,
  hint,
}: {
  label: string
  value: string
  icon: typeof TrendingUp
  iconClass: string
  delta?: number | null
  deltaPositive?: 'up' | 'down'
  hint?: string
}) {
  const { t } = useI18n()
  const good = delta === undefined || delta === null ? null : deltaPositive === 'up' ? delta >= 0 : delta <= 0
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className={`grid size-8 place-items-center rounded-lg sm:size-9 sm:rounded-xl ${iconClass}`}>
          <Icon className="size-4" />
        </span>
        {delta !== undefined && delta !== null && (
          <Badge variant={good ? 'success' : 'danger'} icon={delta >= 0 ? ArrowUpRight : ArrowDownRight}>
            {delta > 0 ? '+' : ''}
            {delta}%
          </Badge>
        )}
      </div>
      <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-muted sm:text-[11px]">{label}</p>
      <p className="num mt-1 truncate text-lg font-bold tracking-tight text-ink sm:text-xl">{value}</p>
      {hint && <p className="mt-1 truncate text-[10px] text-muted">{hint}</p>}
    </Card>
  )
}
