import { useEffect, useId, useMemo, useState } from 'react'
import { CalendarDays, Check, Repeat, Trash2 } from 'lucide-react'
import type { Currency, Frequency, Transaction, TxType } from '../types'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../types'
import { cn, convert, formatLongDate, formatMoney, todayISO, addMonthsToDate, addDays, CURRENCY_LIST, CURRENCIES, uid } from '../lib/utils'
import { categoryMeta } from '../lib/categories'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import { Badge, Button, Checkbox, ConfirmDialog, Input, Modal, Segmented, Textarea } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  initial?: Transaction | null
  defaultType?: TxType
}

export function TransactionModal({ open, onClose, initial, defaultType = 'expense' }: Props) {
  const { profile } = useAuth()
  const { addTransaction, editTransaction, removeTransaction, saveRecurring } = useData()
  const { t, locale } = useI18n()
  const { success, error: toastError } = useToast()
  const { rates } = useMoney()
  const formId = useId()

  const [type, setType] = useState<TxType>(defaultType)
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>(profile?.currency ?? 'KZT')
  const [category, setCategory] = useState<string>('')
  const [date, setDate] = useState(todayISO())
  const [comment, setComment] = useState('')
  const [recurring, setRecurring] = useState(false)
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const categories = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES

  useEffect(() => {
    if (!open) return
    if (initial) {
      setType(initial.type)
      setAmount(String(initial.amount))
      setCurrency(initial.currency)
      setCategory(initial.category)
      setDate(initial.date)
      setComment(initial.comment)
      setRecurring(false)
    } else {
      setType(defaultType)
      setAmount('')
      setCurrency(profile?.currency ?? 'KZT')
      setCategory(defaultType === 'expense' ? 'food' : 'salary')
      setDate(todayISO())
      setComment('')
      setRecurring(false)
      setFrequency('monthly')
    }
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id, defaultType])

  useEffect(() => {
    if (!open) return
    const first = type === 'expense' ? 'food' : 'salary'
    if (!(categories as readonly string[]).includes(category)) setCategory(first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, open])

  const parsedAmount = Number(amount.replace(/\s/g, '').replace(',', '.'))
  const basePreview = useMemo(
    () => (Number.isFinite(parsedAmount) ? convert(parsedAmount, currency, 'KZT', rates) : 0),
    [parsedAmount, currency, rates],
  )

  const validate = () => {
    const next: Record<string, string> = {}
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) next.amount = t('errors.amount')
    if (!category) next.category = t('tx.categoryRequired')
    if (!date) next.date = t('errors.date')
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate() || !profile) return
    setSaving(true)
    try {
      const payload = {
        type,
        amount: Math.round(parsedAmount * 100) / 100,
        currency,
        amountBase: Math.round(basePreview * 100) / 100,
        category,
        comment: comment.trim(),
        date,
      }
      if (initial) {
        await editTransaction({ ...initial, ...payload })
        success(t('tx.updated'))
      } else {
        await addTransaction(payload)
        if (recurring) {
          await saveRecurring({
            id: uid(),
            userId: profile.id,
            type,
            amount: payload.amount,
            currency,
            category,
            comment: comment.trim(),
            frequency,
            nextDate: frequency === 'monthly' ? addMonthsToDate(date, 1) : addDays(date, 7),
            active: true,
            createdAt: new Date().toISOString(),
          })
          success(t('tx.added'), t('tx.recurringCreated'))
        } else {
          success(t('tx.added'))
        }
      }
      onClose()
    } catch (err) {
      toastError(t('errors.generic'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!initial) return
    setDeleting(true)
    try {
      await removeTransaction(initial.id)
      success(t('tx.deleted'))
      setConfirmDelete(false)
      onClose()
    } catch {
      toastError(t('errors.generic'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={initial ? t('tx.formEdit') : t('tx.formNew')}
        size="md"
        footer={
          <div className="flex items-center gap-2">
            {initial && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmDelete(true)}
                className="mr-auto text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
                aria-label={t('common.delete')}
              >
                <Trash2 className="size-4" />
                <span className="hidden sm:inline">{t('common.delete')}</span>
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onClose} className="ml-auto">
              {t('common.cancel')}
            </Button>
            <Button type="submit" form={formId} loading={saving}>
              {t('common.save')}
            </Button>
          </div>
        }
      >
        <form id={formId} onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-1">
            {(['expense', 'income'] as TxType[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setType(option)}
                className={cn(
                  'flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition',
                  type === option
                    ? option === 'expense'
                      ? 'bg-surface text-rose-500 shadow-sm ring-1 ring-line'
                      : 'bg-surface text-emerald-600 shadow-sm ring-1 ring-line dark:text-emerald-400'
                    : 'text-muted hover:text-ink',
                )}
              >
                {type === option && <Check className="size-3.5" />}
                {option === 'expense' ? t('common.expense') : t('common.income')}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('tx.amountLabel')}</label>
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl border border-line bg-surface2 px-4 py-3 transition focus-within:border-brand/60 focus-within:bg-surface focus-within:ring-4 focus-within:ring-brand/10',
                errors.amount && 'border-rose-400/70',
              )}
            >
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))}
                placeholder="0"
                className="num min-w-0 flex-1 bg-transparent text-2xl font-bold tracking-tight text-ink outline-none placeholder:text-muted/40"
                aria-label={t('tx.amountLabel')}
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="h-8 cursor-pointer rounded-lg border border-line bg-surface px-2 text-xs font-semibold text-ink outline-none"
                aria-label={t('tx.currencyLabel')}
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {errors.amount ? (
              <p className="mt-1.5 text-xs font-medium text-rose-500">{errors.amount}</p>
            ) : currency !== 'KZT' && parsedAmount > 0 ? (
              <p className="mt-1.5 text-xs text-muted">
                {t('tx.converted', { amount: formatMoney(basePreview, 'KZT') })} · 1 {currency} ={' '}
                {formatMoney(rates[currency], 'KZT')}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-muted">
                1 {currency} = {formatMoney(rates[currency], 'KZT')}
              </p>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold text-muted">{t('common.category')}</label>
              {errors.category && <span className="text-xs font-medium text-rose-500">{errors.category}</span>}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {categories.map((cat) => {
                const meta = categoryMeta(cat)
                const Icon = meta.icon
                const selected = category === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition',
                      selected
                        ? 'border-transparent shadow-sm ring-1'
                        : 'border-line bg-surface2/60 hover:border-ink/15 hover:bg-surface2',
                    )}
                    style={
                      selected
                        ? {
                            backgroundColor: `${meta.color}14`,
                            color: meta.color,
                            boxShadow: `inset 0 0 0 1px ${meta.color}80`,
                          }
                        : undefined
                    }
                  >
                    <Icon className="size-4" style={{ color: meta.color }} />
                    <span className={cn('text-[10px] font-medium leading-tight', selected ? 'text-ink' : 'text-muted')}>
                      {t(`cat.${cat}`)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Input
                label={t('common.date')}
                type="date"
                value={date}
                max="2100-12-31"
                onChange={(e) => setDate(e.target.value)}
                error={errors.date}
              />
            </div>
            <div className="flex items-end pb-1">
              <div className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface2 px-3.5 py-2.5 text-xs text-muted">
                <CalendarDays className="size-4 shrink-0 text-brand" />
                {formatLongDate(date, locale)}
              </div>
            </div>
          </div>

          <Textarea
            label={`${t('common.comment')} (${t('common.optional')})`}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t('tx.commentPlaceholder')}
            rows={2}
            maxLength={140}
          />

          {!initial && (
            <div className="rounded-xl border border-line bg-surface2/50 p-3.5">
              <Checkbox
                checked={recurring}
                onChange={setRecurring}
                label={
                  <span className="flex items-center gap-1.5">
                    <Repeat className="size-3.5 text-brand" />
                    <span className="font-medium text-ink">{t('tx.recurringToggle')}</span>
                    <span className="text-muted">— {t('tx.recurringHint')}</span>
                  </span>
                }
              />
              {recurring && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Segmented
                    size="sm"
                    value={frequency}
                    onChange={setFrequency}
                    options={[
                      { value: 'weekly', label: t('tx.weekly') },
                      { value: 'monthly', label: t('tx.monthly') },
                    ]}
                  />
                  <Badge variant="brand">
                    {t('tx.nextPayment')}:{' '}
                    {frequency === 'monthly' ? addMonthsToDate(date || todayISO(), 1) : addDays(date || todayISO(), 7)}
                  </Badge>
                </div>
              )}
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title={t('tx.deleteTitle')}
        description={t('tx.deleteDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={deleting}
      />
    </>
  )
}
