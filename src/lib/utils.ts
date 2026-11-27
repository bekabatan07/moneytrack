import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Currency, Language, Transaction, Goal, Category } from '../types'
import type { TranslationKey } from './i18n'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

export const CURRENCIES: Record<Currency, { symbol: string; label: string; name: Record<Language, string> }> = {
  KZT: { symbol: '₸', label: 'KZT', name: { ru: 'Тенге', kk: 'Теңге', en: 'Tenge' } },
  USD: { symbol: '$', label: 'USD', name: { ru: 'Доллар', kk: 'Доллар', en: 'US Dollar' } },
  EUR: { symbol: '€', label: 'EUR', name: { ru: 'Евро', kk: 'Еуро', en: 'Euro' } },
  RUB: { symbol: '₽', label: 'RUB', name: { ru: 'Рубль', kk: 'Рубль', en: 'Ruble' } },
}

export const DEFAULT_RATES: Record<Currency, number> = {
  KZT: 1,
  USD: 520,
  EUR: 565,
  RUB: 5.6,
}

export const CURRENCY_LIST: Currency[] = ['KZT', 'USD', 'EUR', 'RUB']

/** Convert an amount between currencies using KZT-per-unit rates. */
export function convert(amount: number, from: Currency, to: Currency, rates = DEFAULT_RATES): number {
  if (!Number.isFinite(amount)) return 0
  const fromRate = rates[from] || DEFAULT_RATES[from] || 1
  const toRate = rates[to] || DEFAULT_RATES[to] || 1
  return (amount * fromRate) / toRate
}

export function toBase(amount: number, currency: Currency, rates = DEFAULT_RATES): number {
  return Math.round(convert(amount, currency, 'KZT', rates) * 100) / 100
}

export function formatMoney(
  value: number,
  currency: Currency = 'KZT',
  opts: { compact?: boolean; decimals?: boolean; sign?: boolean } = {},
): string {
  const { compact = false, decimals = false, sign = false } = opts
  const safe = Number.isFinite(value) ? value : 0
  const abs = Math.abs(safe)
  let formatted: string

  if (compact && abs >= 1_000_000) {
    formatted = (abs / 1_000_000).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' млн'
  } else if (compact && abs >= 10_000) {
    formatted = Math.round(abs / 1000).toLocaleString('ru-RU') + ' тыс.'
  } else {
    formatted = abs.toLocaleString('ru-RU', {
      minimumFractionDigits: decimals ? 2 : 0,
      maximumFractionDigits: decimals ? 2 : 0,
    })
  }

  const symbol = CURRENCIES[currency]?.symbol ?? '₸'
  const prefix = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'RUB' ? '₽' : ''
  const body = prefix ? prefix + formatted : formatted + ' ' + symbol
  const negative = safe < 0
  if (sign && safe > 0) return '+' + body
  return (negative ? '−' : '') + body
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return (value / 1_000_000).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + 'м'
  if (abs >= 1_000) return Math.round(value / 1000).toLocaleString('ru-RU') + 'к'
  return String(Math.round(value))
}

export function parseAmount(value: string): number {
  const normalized = value.replace(/\s/g, '').replace(',', '.')
  const num = Number(normalized)
  return Number.isFinite(num) ? num : 0
}

// ---------- Dates (all dates stored as local YYYY-MM-DD) ----------

export function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y || 2000, (m || 1) - 1, d || 1)
}

export function todayISO(): string {
  return toISODate(new Date())
}

export function monthKey(date: Date | string = new Date()): string {
  const d = typeof date === 'string' ? parseISODate(date) : date
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Explicit month/weekday names.
 *
 * Chromium ships incomplete `Intl` data for Kazakh, which renders dates as
 * `2026 M10 31`, `M10 31 00:00` or `Sat`. Using our own tables keeps every
 * locale readable and stable across browsers.
 */
const MONTH_NAMES: Record<Language, { long: string[]; short: string[] }> = {
  ru: {
    long: [
      'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
      'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
    ],
    short: ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'],
  },
  kk: {
    long: [
      'қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым',
      'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан',
    ],
    short: ['қаң.', 'ақп.', 'нау.', 'сәу.', 'мам.', 'мау.', 'шіл.', 'там.', 'қыр.', 'қаз.', 'қар.', 'жел.'],
  },
  en: {
    long: [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ],
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
}

/** Weekdays indexed Monday-first. */
const WEEKDAY_NAMES: Record<Language, { long: string[]; short: string[] }> = {
  ru: {
    long: ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'],
    short: ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'],
  },
  kk: {
    long: ['дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі', 'жексенбі'],
    short: ['дс', 'сс', 'ср', 'бс', 'жм', 'сб', 'жс'],
  },
  en: {
    long: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    short: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  },
}

/** Map a BCP-47 locale such as `kk-KZ` to a supported UI language. */
export function localeLanguage(locale: string): Language {
  const value = locale.toLowerCase()
  if (value.startsWith('kk') || value.startsWith('kz')) return 'kk'
  if (value.startsWith('en')) return 'en'
  return 'ru'
}

export function monthName(index: number, locale = 'ru-RU', short = false): string {
  const names = MONTH_NAMES[localeLanguage(locale)]
  const safe = ((Math.round(index) % 12) + 12) % 12
  return (short ? names.short : names.long)[safe]
}

export function weekdayName(value: string | Date, locale = 'ru-RU', short = true): string {
  const date = typeof value === 'string' ? parseISODate(value.slice(0, 10)) : value
  const names = WEEKDAY_NAMES[localeLanguage(locale)]
  return (short ? names.short : names.long)[(date.getDay() + 6) % 7]
}

/** Format an ISO date as `31 окт.` / `31 окт. 2026` (or `Oct 31` in English). */
export function formatDayMonth(iso: string, locale = 'ru-RU', withYear = false): string {
  const date = parseISODate(iso.slice(0, 10))
  const day = date.getDate()
  const month = monthName(date.getMonth(), locale, true)
  const year = date.getFullYear()
  if (localeLanguage(locale) === 'en') {
    return withYear ? `${month} ${day}, ${year}` : `${month} ${day}`
  }
  return withYear ? `${day} ${month} ${year}` : `${day} ${month}`
}

/** Format an ISO date as `понедельник, 31 октября` (or `Monday, October 31`). */
export function formatLongDate(iso: string, locale = 'ru-RU'): string {
  const date = parseISODate(iso.slice(0, 10))
  const day = date.getDate()
  const month = monthName(date.getMonth(), locale, false)
  const weekday = weekdayName(date, locale, false)
  const datePart = localeLanguage(locale) === 'en' ? `${month} ${day}` : `${day} ${month}`
  return `${weekday}, ${datePart}`
}

export function monthLabel(key: string, locale = 'ru-RU', short = false): string {
  const [y, m] = key.split('-').map(Number)
  return `${monthName((m || 1) - 1, locale, short)} ${y}`
}

export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return monthKey(d)
}

export function prevMonthKey(key = monthKey()): string {
  return addMonths(key, -1)
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** Move a full date by months, keeping the day of month (clamped to month end). */
export function addMonthsToDate(iso: string, delta: number): string {
  const d = parseISODate(iso)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + delta)
  const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, max))
  return toISODate(d)
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO).getTime()
  const b = parseISODate(toISO).getTime()
  return Math.round((b - a) / 86_400_000)
}

export function startOfWeek(iso = todayISO()): string {
  const d = parseISODate(iso)
  const day = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - day)
  return toISODate(d)
}

export function daysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function startOfMonth(key = monthKey()): string {
  return `${key}-01`
}

export function endOfMonth(key = monthKey()): string {
  return `${key}-${String(daysInMonth(key)).padStart(2, '0')}`
}

export function daysLeftInMonth(key = monthKey()): number {
  if (key !== monthKey()) return key > monthKey() ? daysInMonth(key) : 0
  return daysInMonth(key) - new Date().getDate() + 1
}

export function formatDate(iso: string, locale = 'ru-RU', withYear = false): string {
  return formatDayMonth(iso, locale, withYear)
}

export function formatWeekday(iso: string, locale = 'ru-RU', short = true): string {
  return weekdayName(iso, locale, short)
}

export function relativeDay(iso: string, labels: { today: string; yesterday: string }, locale = 'ru-RU'): string {
  const today = todayISO()
  if (iso === today) return labels.today
  if (iso === addDays(today, -1)) return labels.yesterday
  return formatDate(iso, locale, parseISODate(iso).getFullYear() !== new Date().getFullYear())
}

export function formatDateTime(iso: string, locale = 'ru-RU'): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return formatDayMonth(iso, locale)
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${formatDayMonth(toISODate(date), locale)}, ${hh}:${mm}`
}

// ---------- Formatting helpers ----------

export function percent(value: number, total: number): number {
  if (!total) return 0
  return Math.round((value / total) * 100)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export const LOCALES: Record<Language, string> = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }

// ---------- CSV ----------

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v ?? '')
    if (/[",;\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"'
    return s
  }
  const content = '\uFEFF' + rows.map((row) => row.map(escape).join(';')).join('\r\n')
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function transactionsToCSV(
  transactions: Transaction[],
  t: (key: TranslationKey) => string,
  locale: string,
): (string | number)[][] {
  const header = [
    t('common.date'),
    t('csv.type'),
    t('common.category'),
    t('common.amount'),
    t('common.currency'),
    t('common.comment'),
  ]
  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) => [
      formatDayMonth(tx.date, locale, true),
      tx.type === 'income' ? t('common.income') : t('common.expense'),
      t(`cat.${tx.category}` as TranslationKey),
      tx.amount,
      tx.currency,
      tx.comment,
    ])
  return [header, ...rows]
}

export function reportToCSV(
  transactions: Transaction[],
  t: (key: TranslationKey) => string,
  locale: string,
  currency: Currency,
): (string | number)[][] {
  const header = [
    t('common.date'),
    t('csv.type'),
    t('common.category'),
    t('common.comment'),
    `${t('common.amount')} (${currency})`,
  ]
  const rows = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((tx) => [
      formatDayMonth(tx.date, locale, true),
      tx.type === 'income' ? t('common.income') : t('common.expense'),
      t(`cat.${tx.category}` as TranslationKey),
      tx.comment,
      convert(tx.amount, tx.currency, currency),
    ])
  return [header, ...rows]
}

// ---------- Validation ----------

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
}

export function passwordStrength(password: string): { score: number; labelKey: string } {
  let score = 0
  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (/[A-ZА-ЯЁ]/.test(password) && /[a-zа-яё]/.test(password)) score++
  if (/\d/.test(password)) score++
  if (/[^A-Za-zА-Яа-яЁё0-9]/.test(password)) score++
  return { score: Math.min(score, 4), labelKey: ['weak', 'weak', 'medium', 'good', 'strong'][score] ?? 'weak' }
}

export function categoryTotals(
  transactions: Transaction[],
  type: 'expense' | 'income' = 'expense',
): { category: Category; amount: number; count: number }[] {
  const map = new Map<string, { amount: number; count: number }>()
  for (const tx of transactions) {
    if (tx.type !== type) continue
    const cur = map.get(tx.category) ?? { amount: 0, count: 0 }
    cur.amount += tx.amountBase
    cur.count++
    map.set(tx.category, cur)
  }
  return [...map.entries()]
    .map(([category, v]) => ({ category: category as Category, ...v }))
    .sort((a, b) => b.amount - a.amount)
}

export function goalProgress(goal: Goal): number {
  if (!goal.targetAmount) return 0
  return clamp(Math.round((goal.savedAmount / goal.targetAmount) * 100), 0, 100)
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
