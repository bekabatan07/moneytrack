import { useCallback, useMemo } from 'react'
import { useAuth } from '../contexts/AuthContext'
import type { Currency } from '../types'
import { DEFAULT_RATES, convert, formatMoney } from '../lib/utils'

interface MoneyOptions {
  compact?: boolean
  decimals?: boolean
  sign?: boolean
}

/**
 * All amounts are stored in the KZT base currency. The user's display currency
 * is applied only for presentation, using the exchange rates saved in settings.
 */
export function useMoney() {
  const { profile } = useAuth()
  const currency: Currency = profile?.currency ?? 'KZT'
  const rates = profile?.preferences.rates ?? DEFAULT_RATES

  const toDisplay = useCallback(
    (base: number) => convert(base, 'KZT', currency, rates),
    [currency, rates],
  )

  const toBase = useCallback(
    (value: number) => Math.round(convert(value, currency, 'KZT', rates) * 100) / 100,
    [currency, rates],
  )

  const fmt = useCallback(
    (base: number, opts: MoneyOptions = {}) => formatMoney(toDisplay(base), currency, opts),
    [toDisplay, currency],
  )

  const fmtDirect = useCallback(
    (value: number, opts: MoneyOptions = {}) => formatMoney(value, currency, opts),
    [currency],
  )

  const fmtFrom = useCallback(
    (value: number, from: Currency, opts: MoneyOptions = {}) =>
      formatMoney(convert(value, from, currency, rates), currency, opts),
    [currency, rates],
  )

  return useMemo(
    () => ({ currency, rates, toDisplay, toBase, fmt, fmtDirect, fmtFrom }),
    [currency, rates, toDisplay, toBase, fmt, fmtDirect, fmtFrom],
  )
}
