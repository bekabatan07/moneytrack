import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Download,
  FileBarChart,
  PiggyBank,
  ReceiptText,
  Target,
  Wallet,
} from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import {
  addMonths,
  categoryTotals,
  daysInMonth,
  downloadCSV,
  monthLabel,
  monthKey,
  percent,
  reportToCSV,
} from '../lib/utils'
import type { TranslationKey } from '../lib/i18n'
import { Button, Card, EmptyState, Modal, Progress } from './ui'
import { categoryColor } from '../lib/categories'

export function ReportModal({
  open,
  onClose,
  initialMonth,
}: {
  open: boolean
  onClose: () => void
  initialMonth?: string
}) {
  const { snapshot } = useData()
  const { t, locale } = useI18n()
  const { success } = useToast()
  const { fmt } = useMoney()
  const [month, setMonth] = useState(initialMonth ?? addMonths(monthKey(), -1))

  useEffect(() => {
    if (open) setMonth(initialMonth ?? addMonths(monthKey(), -1))
  }, [open, initialMonth])

  const report = useMemo(() => {
    const all = snapshot?.transactions ?? []
    const tx = all.filter((x) => x.date.startsWith(month))
    const income = tx.filter((x) => x.type === 'income').reduce((s, x) => s + x.amountBase, 0)
    const expense = tx.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amountBase, 0)
    const prev = addMonths(month, -1)
    const prevExpense = all
      .filter((x) => x.type === 'expense' && x.date.startsWith(prev))
      .reduce((s, x) => s + x.amountBase, 0)
    const top = categoryTotals(tx, 'expense').slice(0, 4)
    const budget = snapshot?.budgets.find((b) => b.month === month)
    const days = month === monthKey() ? new Date().getDate() : daysInMonth(month)
    return {
      tx,
      income,
      expense,
      net: income - expense,
      prevExpense,
      top,
      budget,
      avgDay: days ? expense / days : 0,
      savingsRate: income > 0 ? Math.max(0, Math.round(((income - expense) / income) * 100)) : 0,
      largest: [...tx]
        .filter((x) => x.type === 'expense')
        .sort((a, b) => b.amountBase - a.amountBase)
        .slice(0, 4),
    }
  }, [snapshot, month])

  const canGoNext = month < monthKey()
  const expenseDelta =
    report.prevExpense > 0 ? Math.round(((report.expense - report.prevExpense) / report.prevExpense) * 100) : null

  const download = () => {
    if (!report.tx.length) return
    const rows = reportToCSV(report.tx, t, locale, 'KZT')
    downloadCSV(`moneytrack-report-${month}.csv`, rows)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('report.title')}
      description={monthLabel(month, locale)}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="ghost" onClick={onClose}>
            {t('report.close')}
          </Button>
          <Button variant="secondary" icon={Download} onClick={download} disabled={!report.tx.length}>
            {t('report.download')}
          </Button>
        </div>
      }
    >
      <div className="mb-5 flex items-center justify-between rounded-xl border border-line bg-surface2/60 p-1.5">
        <button
          onClick={() => setMonth(addMonths(month, -1))}
          className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink"
          aria-label={t('report.previous')}
        >
          <ArrowLeft className="size-4" />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold capitalize text-ink">{monthLabel(month, locale)}</p>
        </div>
        <button
          onClick={() => canGoNext && setMonth(addMonths(month, 1))}
          disabled={!canGoNext}
          className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink disabled:opacity-30"
          aria-label={t('report.next')}
        >
          <ArrowRight className="size-4" />
        </button>
      </div>

      {!report.tx.length ? (
        <EmptyState
          icon={FileBarChart}
          title={t('report.empty')}
          description={t('report.emptyDesc')}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricBox label={t('report.income')} value={fmt(report.income)} tone="income" icon={ArrowUpRight} />
            <MetricBox label={t('report.expenses')} value={fmt(report.expense)} tone="expense" icon={ArrowDownRight} />
            <MetricBox
              label={t('report.net')}
              value={fmt(report.net)}
              tone={report.net >= 0 ? 'income' : 'expense'}
              icon={Wallet}
            />
            <MetricBox
              label={t('report.savingsRate')}
              value={`${report.savingsRate}%`}
              tone={report.savingsRate >= 20 ? 'income' : 'neutral'}
              icon={PiggyBank}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-muted">{t('report.avgDay')}</p>
                <ReceiptText className="size-4 text-muted" />
              </div>
              <p className="num mt-1 text-lg font-bold text-ink">{fmt(report.avgDay)}</p>
              <p className="mt-1 text-[11px] text-muted">
                {report.tx.length} {t('tx.count')} · {t('report.vsPrev')}:{' '}
                {expenseDelta === null ? '—' : `${expenseDelta > 0 ? '+' : ''}${expenseDelta}%`}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-muted">{t('report.topCategory')}</p>
                <Target className="size-4 text-muted" />
              </div>
              <p className="mt-1 truncate text-lg font-bold text-ink">
                {report.top[0] ? t(`cat.${report.top[0].category}` as TranslationKey) : '—'}
              </p>
              <p className="num mt-1 text-[11px] text-muted">
                {report.top[0]
                  ? `${fmt(report.top[0].amount)} · ${percent(report.top[0].amount, report.expense)}%`
                  : '—'}
              </p>
            </Card>
          </div>

          {report.budget && (
            <div className="rounded-xl border border-line p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">{t('report.budget')}</span>
                <span className="num text-muted">
                  {fmt(report.expense)} / {fmt(report.budget.amount)}
                </span>
              </div>
              <Progress
                value={percent(report.expense, report.budget.amount)}
                color={report.expense > report.budget.amount ? '#F43F5E' : undefined}
                className="mt-2.5"
              />
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('report.topExpenses')}</p>
            <div className="divide-y divide-line rounded-xl border border-line">
              {report.largest.map((tx) => (
                <div key={tx.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: categoryColor(tx.category) }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink">
                      {tx.comment || t(`cat.${tx.category}` as TranslationKey)}
                    </p>
                    <p className="text-[10px] text-muted">{t(`cat.${tx.category}` as TranslationKey)}</p>
                  </div>
                  <span className="num text-xs font-semibold text-ink">{fmt(tx.amountBase)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

function MetricBox({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string
  value: string
  tone: 'income' | 'expense' | 'neutral'
  icon: typeof Wallet
}) {
  return (
    <div className="rounded-xl border border-line bg-surface2/40 p-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <Icon
          className={
            tone === 'income'
              ? 'size-3.5 text-emerald-500'
              : tone === 'expense'
                ? 'size-3.5 text-rose-500'
                : 'size-3.5 text-muted'
          }
        />
      </div>
      <p
        className={
          'num mt-1.5 truncate text-sm font-bold ' +
          (tone === 'income' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'expense' ? 'text-ink' : 'text-ink')
        }
      >
        {value}
      </p>
    </div>
  )
}
