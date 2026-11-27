import { useEffect, useState } from 'react'
import { Repeat } from 'lucide-react'
import type { Currency, Frequency, RecurringPayment, TxType } from '../types'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../types'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { useI18n } from '../contexts/I18nContext'
import { useToast } from '../contexts/ToastContext'
import { useMoney } from '../hooks/useMoney'
import { CURRENCY_LIST, cn, formatMoney, addDays, todayISO, uid } from '../lib/utils'
import type { TranslationKey } from '../lib/i18n'
import { Button, Input, Modal, Segmented, Select, Switch } from './ui'

const currencies = CURRENCY_LIST

export function RecurringModal({
  open,
  onClose,
  initial,
}: {
  open: boolean
  onClose: () => void
  initial?: RecurringPayment | null
}) {
  const { profile } = useAuth()
  const { saveRecurring } = useData()
  const { t } = useI18n()
  const { success, error: toastError } = useToast()
  const { rates } = useMoney()

  const [type, setType] = useState<TxType>('expense')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>('KZT')
  const [category, setCategory] = useState('entertainment')
  const [comment, setComment] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [nextDate, setNextDate] = useState(addDays(todayISO(), 1))
  const [active, setActive] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const categories = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES

  useEffect(() => {
    if (!open) return
    if (initial) {
      setType(initial.type)
      setAmount(String(initial.amount))
      setCurrency(initial.currency)
      setCategory(initial.category)
      setComment(initial.comment)
      setFrequency(initial.frequency)
      setNextDate(initial.nextDate)
      setActive(initial.active)
    } else {
      setType('expense')
      setAmount('')
      setCurrency(profile?.currency ?? 'KZT')
      setCategory('entertainment')
      setComment('')
      setFrequency('monthly')
      setNextDate(addDays(todayISO(), 1))
      setActive(true)
    }
    setError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id])

  useEffect(() => {
    if (!(categories as readonly string[]).includes(category)) {
      setCategory(type === 'expense' ? 'entertainment' : 'salary')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type])

  const parsed = Number(amount.replace(/\s/g, '').replace(',', '.'))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(t('errors.amount'))
      return
    }
    if (!nextDate) {
      setError(t('errors.date'))
      return
    }
    setSaving(true)
    try {
      await saveRecurring({
        id: initial?.id ?? uid(),
        userId: profile.id,
        type,
        amount: Math.round(parsed * 100) / 100,
        currency,
        category,
        comment: comment.trim(),
        frequency,
        nextDate,
        active,
        createdAt: initial?.createdAt ?? new Date().toISOString(),
      })
      success(initial ? t('tx.recurringUpdated') : t('tx.recurringCreated'))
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
      title={t('tx.editRecurring')}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="recurring-form" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <form id="recurring-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-1">
          {(['expense', 'income'] as TxType[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setType(option)}
              className={cn(
                'h-9 rounded-lg text-xs font-semibold transition',
                type === option ? 'bg-surface shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink',
                type === option && (option === 'expense' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'),
              )}
            >
              {option === 'expense' ? t('common.expense') : t('common.income')}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_100px] gap-3">
          <Input
            label={t('tx.amountLabel')}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))}
            placeholder="0"
            error={error}
          />
          <Select label={t('tx.currencyLabel')} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        {currency !== 'KZT' && parsed > 0 && (
          <p className="-mt-2 text-[11px] text-muted">
            ≈ {formatMoney(parsed * rates[currency], 'KZT')}
          </p>
        )}

        <Select
          label={t('common.category')}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {t(`cat.${c}` as TranslationKey)}
            </option>
          ))}
        </Select>

        <Input
          label={`${t('common.comment')} (${t('common.optional')})`}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Netflix, аренда, подписка…"
          maxLength={80}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted">{t('tx.frequency')}</p>
            <Segmented
              value={frequency}
              onChange={setFrequency}
              options={[
                { value: 'weekly', label: t('tx.weekly') },
                { value: 'monthly', label: t('tx.monthly') },
              ]}
              className="w-full"
            />
          </div>
          <Input
            label={t('tx.nextPayment')}
            type="date"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
          />
        </div>

        <div className="rounded-xl border border-line bg-surface2/50 px-3.5 py-1">
          <Switch checked={active} onChange={setActive} label={active ? t('tx.active') : t('tx.paused')} />
        </div>

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
          <Repeat className="mt-0.5 size-3.5 shrink-0 text-brand" />
          {t('tx.recurringHint')}
        </p>
      </form>
    </Modal>
  )
}
