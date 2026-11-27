import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowUpDown,
  CalendarDays,
  Download,
  FilterX,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react'
import type { RecurringPayment, Transaction, TxType } from '../types'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../types'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import {
  addDays,
  addMonths,
  cn,
  downloadCSV,
  formatDate,
  formatWeekday,
  monthKey,
  relativeDay,
  todayISO,
  transactionsToCSV,
} from '../lib/utils'
import { categoryMeta } from '../lib/categories'
import type { TranslationKey } from '../lib/i18n'
import { TransactionModal } from '../components/TransactionModal'
import { RecurringModal } from '../components/RecurringModal'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Switch,
  Tabs,
} from '../components/ui'

type Period = 'all' | '7' | '30' | 'month' | 'prevMonth' | 'year' | 'custom'
type Sort = 'new' | 'old' | 'amount'

const PAGE_SIZE = 20

export default function Transactions() {
  const { snapshot, toggleRecurring, removeRecurring } = useData()
  const { t, locale } = useI18n()
  const { fmt, fmtFrom } = useMoney()
  const { error: toastError, success } = useToast()
  const [params, setParams] = useSearchParams()

  const [tab, setTab] = useState<'operations' | 'recurring'>(params.get('tab') === 'recurring' ? 'recurring' : 'operations')
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [type, setType] = useState<'all' | TxType>('all')
  const [category, setCategory] = useState('all')
  const [period, setPeriod] = useState<Period>('all')
  const [sort, setSort] = useState<Sort>('new')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)

  const [txOpen, setTxOpen] = useState(false)
  const [txEditing, setTxEditing] = useState<Transaction | null>(null)
  const [txType, setTxType] = useState<TxType>('expense')
  const [recOpen, setRecOpen] = useState(false)
  const [recEditing, setRecEditing] = useState<RecurringPayment | null>(null)
  const [deleteRec, setDeleteRec] = useState<RecurringPayment | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const q = params.get('q')
    if (q !== null) setSearch(q)
    if (params.get('tab') === 'recurring') setTab('recurring')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  useEffect(() => {
    setLimit(PAGE_SIZE)
  }, [search, type, category, period, sort, from, to])

  const allTx = snapshot?.transactions ?? []

  const range = useMemo(() => {
    const today = todayISO()
    if (period === '7') return { start: addDays(today, -6), end: today }
    if (period === '30') return { start: addDays(today, -29), end: today }
    if (period === 'month') return { start: `${monthKey()}-01`, end: today }
    if (period === 'prevMonth') {
      const prev = addMonths(monthKey(), -1)
      return { start: `${prev}-01`, end: `${prev}-31` }
    }
    if (period === 'year') return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` }
    if (period === 'custom') return { start: from, end: to }
    return null
  }, [period, from, to])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = allTx.filter((tx) => {
      if (type !== 'all' && tx.type !== type) return false
      if (category !== 'all' && tx.category !== category) return false
      if (range?.start && tx.date < range.start) return false
      if (range?.end && tx.date > range.end) return false
      if (q) {
        const haystack = [
          tx.comment,
          t(`cat.${tx.category}` as TranslationKey),
          String(tx.amount),
          tx.currency,
          tx.date,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
    return rows.sort((a, b) => {
      if (sort === 'amount') return b.amountBase - a.amountBase
      if (sort === 'old') return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
      return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    })
  }, [allTx, type, category, range, search, sort, t])

  const totals = useMemo(() => {
    const income = filtered.filter((x) => x.type === 'income').reduce((s, x) => s + x.amountBase, 0)
    const expense = filtered.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amountBase, 0)
    return { income, expense, net: income - expense }
  }, [filtered])

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const tx of filtered.slice(0, limit)) {
      const list = map.get(tx.date) ?? []
      list.push(tx)
      map.set(tx.date, list)
    }
    return [...map.entries()]
  }, [filtered, limit])

  const recurring = snapshot?.recurring ?? []
  const hasFilters = type !== 'all' || category !== 'all' || period !== 'all' || search.trim() !== '' || from || to

  const resetFilters = () => {
    setSearch('')
    setType('all')
    setCategory('all')
    setPeriod('all')
    setSort('new')
    setFrom('')
    setTo('')
    setParams({})
  }

  const openNew = (kind: TxType) => {
    setTxEditing(null)
    setTxType(kind)
    setTxOpen(true)
  }

  const openEdit = (tx: Transaction) => {
    setTxEditing(tx)
    setTxOpen(true)
  }

  const exportCSV = () => {
    if (!filtered.length) {
      toastError(t('set.exportEmpty'))
      return
    }
    downloadCSV(`moneytrack-transactions-${todayISO()}.csv`, transactionsToCSV(filtered, t, locale))
  }

  const handleDeleteRecurring = async () => {
    if (!deleteRec) return
    setDeleting(true)
    try {
      await removeRecurring(deleteRec.id)
      success(t('tx.recurringDeleted'))
      setDeleteRec(null)
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setDeleting(false)
    }
  }

  const handleToggleRecurring = async (item: RecurringPayment) => {
    try {
      await toggleRecurring(item)
    } catch {
      toastError(t('errors.generic'))
    }
  }

  const changeTab = (next: 'operations' | 'recurring') => {
    setTab(next)
    const p = new URLSearchParams(params)
    if (next === 'recurring') p.set('tab', 'recurring')
    else p.delete('tab')
    setParams(p, { replace: true })
  }

  return (
    <div>
      <PageHeader
        title={t('tx.title')}
        subtitle={t('tx.subtitle')}
        action={
          tab === 'operations' ? (
            <>
              <Button variant="secondary" icon={Download} onClick={exportCSV} className="hidden sm:inline-flex">
                {t('tx.export')}
              </Button>
              <Button variant="secondary" icon={Plus} onClick={() => openNew('income')} className="hidden md:inline-flex">
                {t('tx.addIncome')}
              </Button>
              <Button icon={Plus} onClick={() => openNew('expense')}>
                {t('tx.addExpense')}
              </Button>
            </>
          ) : (
            <Button
              icon={Plus}
              onClick={() => {
                setRecEditing(null)
                setRecOpen(true)
              }}
            >
              {t('tx.addRecurring')}
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={tab}
          onChange={changeTab}
          tabs={[
            { value: 'operations', label: t('tx.tabOperations'), count: allTx.length },
            { value: 'recurring', label: t('tx.tabRecurring'), count: recurring.length },
          ]}
        />
        {tab === 'operations' && (
          <div className="grid grid-cols-3 gap-2 text-center sm:flex sm:gap-5">
            <div className="rounded-xl border border-line bg-surface px-3 py-2 sm:border-0 sm:bg-transparent sm:p-0 sm:text-right">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">{t('common.income')}</p>
              <p className="num text-xs font-bold text-emerald-600 dark:text-emerald-400 sm:text-sm">
                {fmt(totals.income)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface px-3 py-2 sm:border-0 sm:bg-transparent sm:p-0 sm:text-right">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">{t('common.expense')}</p>
              <p className="num text-xs font-bold text-ink sm:text-sm">{fmt(totals.expense)}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface px-3 py-2 sm:border-0 sm:bg-transparent sm:p-0 sm:text-right">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">{t('common.total')}</p>
              <p className="num text-xs font-bold text-ink sm:text-sm">{filtered.length}</p>
            </div>
          </div>
        )}
      </div>

      {tab === 'operations' ? (
        <>
          <Card className="mb-4 p-3 sm:p-3.5">
            <div className="flex flex-col gap-2 lg:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('tx.searchPlaceholder')}
                  className="h-11 w-full rounded-xl border border-line bg-surface2 pl-9 pr-3 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand/60 focus:bg-surface focus:ring-4 focus:ring-brand/10"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 lg:flex">
                <Select value={type} onChange={(e) => setType(e.target.value as 'all' | TxType)} className="lg:w-[140px]">
                  <option value="all">{t('tx.allTypes')}</option>
                  <option value="expense">{t('common.expense')}</option>
                  <option value="income">{t('common.income')}</option>
                </Select>
                <Select value={category} onChange={(e) => setCategory(e.target.value)} className="lg:w-[170px]">
                  <option value="all">{t('common.category')}: {t('common.all').toLowerCase()}</option>
                  <optgroup label={t('common.expense')}>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t(`cat.${c}` as TranslationKey)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t('common.income')}>
                    {INCOME_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t(`cat.${c}` as TranslationKey)}
                      </option>
                    ))}
                  </optgroup>
                </Select>
                <Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="lg:w-[150px]">
                  <option value="all">{t('tx.periodAll')}</option>
                  <option value="7">{t('tx.period7')}</option>
                  <option value="30">{t('tx.period30')}</option>
                  <option value="month">{t('tx.periodMonth')}</option>
                  <option value="prevMonth">{t('tx.periodPrevMonth')}</option>
                  <option value="year">{t('tx.periodYear')}</option>
                  <option value="custom">{t('tx.customRange')}</option>
                </Select>
                <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="lg:w-[160px]">
                  <option value="new">{t('tx.sortNew')}</option>
                  <option value="old">{t('tx.sortOld')}</option>
                  <option value="amount">{t('tx.sortAmount')}</option>
                </Select>
              </div>
              {hasFilters && (
                <button
                  onClick={resetFilters}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-muted transition hover:border-rose-400/40 hover:text-rose-500"
                >
                  <FilterX className="size-4" />
                  <span className="lg:hidden xl:inline">{t('common.reset')}</span>
                </button>
              )}
            </div>

            {period === 'custom' && (
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-3 sm:max-w-md">
                <Input label={t('tx.startDate')} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                <Input label={t('tx.endDate')} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            )}
          </Card>

          {filtered.length === 0 ? (
            <Card>
              {allTx.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title={t('tx.empty')}
                  description={t('tx.emptyDesc')}
                  action={
                    <Button icon={Plus} onClick={() => openNew('expense')}>
                      {t('tx.addExpense')}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Search}
                  title={t('tx.emptyFiltered')}
                  description={t('tx.emptyFilteredDesc')}
                  action={
                    <Button variant="secondary" icon={FilterX} onClick={resetFilters}>
                      {t('tx.resetFilters')}
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <>
              <Card className="overflow-clip">
                {groups.map(([date, items]) => {
                  const dayExpense = items.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amountBase, 0)
                  return (
                    <div key={date}>
                      <div className="sticky top-16 z-10 flex items-center justify-between border-y border-line bg-surface2/80 px-5 py-2 backdrop-blur first:border-t-0 lg:top-[76px]">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="size-3.5 text-muted" />
                          <span className="text-[11px] font-semibold text-ink">
                            {relativeDay(date, { today: t('common.today'), yesterday: t('common.yesterday') }, locale)}
                          </span>
                          <span className="text-[10px] capitalize text-muted">· {formatWeekday(date, locale)}</span>
                        </div>
                        <span className="num text-[10px] text-muted">
                          {fmt(dayExpense, { compact: true })} · {items.length}
                        </span>
                      </div>
                      <div className="divide-y divide-line">
                        {items.map((tx) => {
                          const meta = categoryMeta(tx.category)
                          const Icon = meta.icon
                          return (
                            <button
                              key={tx.id}
                              onClick={() => openEdit(tx)}
                              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface2/60 sm:px-5"
                            >
                              <span
                                className="grid size-10 shrink-0 place-items-center rounded-xl"
                                style={{ backgroundColor: `${meta.color}16`, color: meta.color }}
                              >
                                <Icon className="size-[18px]" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-medium text-ink">
                                  {tx.comment || t(`cat.${tx.category}` as TranslationKey)}
                                </p>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                                  <span>{t(`cat.${tx.category}` as TranslationKey)}</span>
                                  {tx.recurringId && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/10 px-1 py-px text-[9px] font-medium text-sky-600 dark:text-sky-400">
                                      <Repeat className="size-2.5" />
                                    </span>
                                  )}
                                  <span className="text-muted/50">·</span>
                                  <span>{tx.currency}</span>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <p
                                  className={cn(
                                    'num text-[13px] font-semibold',
                                    tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink',
                                  )}
                                >
                                  {tx.type === 'income' ? '+' : '−'}
                                  {fmt(tx.amountBase)}
                                </p>
                                <p className="text-[10px] text-muted">{formatDate(tx.date, locale, true)}</p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </Card>

              <div className="mt-4 flex flex-col items-center gap-3">
                <p className="text-[11px] text-muted">
                  {t('tx.showing', { shown: Math.min(limit, filtered.length), total: filtered.length })}
                </p>
                {limit < filtered.length && (
                  <Button variant="secondary" size="sm" icon={ArrowUpDown} onClick={() => setLimit((v) => v + PAGE_SIZE)}>
                    {t('common.more')}
                  </Button>
                )}
              </div>
            </>
          )}
        </>
      ) : (
        <div className="space-y-3">
          {recurring.length === 0 ? (
            <Card>
              <EmptyState
                icon={Repeat}
                title={t('tx.recurringEmpty')}
                description={t('tx.recurringEmptyDesc')}
                action={
                  <Button
                    icon={Plus}
                    onClick={() => {
                      setRecEditing(null)
                      setRecOpen(true)
                    }}
                  >
                    {t('tx.addRecurring')}
                  </Button>
                }
              />
            </Card>
          ) : (
            recurring.map((item) => {
              const meta = categoryMeta(item.category)
              const Icon = meta.icon
              return (
                <Card key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-xl"
                      style={{ backgroundColor: `${meta.color}16`, color: meta.color }}
                    >
                      <Icon className="size-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-ink">
                          {item.comment || t(`cat.${item.category}` as TranslationKey)}
                        </p>
                        <Badge variant={item.active ? 'success' : 'neutral'}>
                          {item.active ? t('tx.active') : t('tx.paused')}
                        </Badge>
                        <Badge variant="info" icon={Repeat}>
                          {item.frequency === 'monthly' ? t('tx.monthly') : t('tx.weekly')}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {t(`cat.${item.category}` as TranslationKey)} · {t('tx.nextPayment').toLowerCase()}:{' '}
                        {formatDate(item.nextDate, locale, true)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-line pt-3 sm:border-0 sm:pt-0">
                    <p
                      className={cn(
                        'num text-sm font-bold',
                        item.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink',
                      )}
                    >
                      {item.type === 'income' ? '+' : '−'}
                      {fmtFrom(item.amount, item.currency)}
                    </p>
                    <div className="flex items-center gap-1">
                      <Switch
                        checked={item.active}
                        onChange={() => void handleToggleRecurring(item)}
                        label=""
                      />
                      <button
                        onClick={() => {
                          setRecEditing(item)
                          setRecOpen(true)
                        }}
                        className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface2 hover:text-ink"
                        aria-label={t('common.edit')}
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteRec(item)}
                        className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </Card>
              )
            })
          )}
        </div>
      )}

      <TransactionModal
        open={txOpen}
        onClose={() => setTxOpen(false)}
        initial={txEditing}
        defaultType={txType}
      />

      <RecurringModal open={recOpen} onClose={() => setRecOpen(false)} initial={recEditing} />

      <ConfirmDialog
        open={Boolean(deleteRec)}
        onClose={() => setDeleteRec(null)}
        title={t('common.delete')}
        description={
          deleteRec
            ? `${deleteRec.comment || t(`cat.${deleteRec.category}` as TranslationKey)} · ${fmtFrom(deleteRec.amount, deleteRec.currency)}`
            : ''
        }
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={deleting}
        onConfirm={handleDeleteRecurring}
      />
    </div>
  )
}
