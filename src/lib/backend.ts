import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  Budget,
  BudgetLimit,
  Currency,
  Goal,
  Preferences,
  Profile,
  ProfilePatch,
  RecurringPayment,
  Snapshot,
  Transaction,
} from '../types'
import { DEFAULT_RATES, monthKey, todayISO, uid, addMonths, addDays } from './utils'

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const RAW_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const RAW_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const isSupabaseMode = Boolean(RAW_URL && RAW_KEY && /^https?:\/\//.test(RAW_URL))

export const supabase: SupabaseClient | null = isSupabaseMode
  ? createClient(RAW_URL as string, RAW_KEY as string, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null

export type BackendMode = 'supabase' | 'local'

export class AppError extends Error {
  code: string
  constructor(code: string, message?: string) {
    super(message ?? code)
    this.name = 'AppError'
    this.code = code
  }
}

export function normalizeError(error: unknown): string {
  if (error instanceof AppError) return error.code
  const msg = error instanceof Error ? error.message : String(error ?? '')
  const lower = msg.toLowerCase()
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials'))
    return 'invalidCredentials'
  if (lower.includes('user already registered') || lower.includes('already exists')) return 'emailExists'
  if (lower.includes('email not confirmed')) return 'emailNotConfirmed'
  if (lower.includes('rate limit') || lower.includes('too many')) return 'tooManyRequests'
  if (lower.includes('password should be') || lower.includes('weak password')) return 'weakPassword'
  if (lower.includes('failed to fetch') || lower.includes('network')) return 'network'
  if (lower.includes('jwt') || lower.includes('session')) return 'session'
  return 'generic'
}

// ---------------------------------------------------------------------------
// Local backend (browser storage, hashed credentials)
// ---------------------------------------------------------------------------

const DB_KEY = 'moneytrack.db.v1'
const SESSION_KEY = 'moneytrack.session.v1'

interface LocalUser {
  id: string
  name: string
  email: string
  salt: string
  hash: string
  recoverySalt: string
  recoveryHash: string
  createdAt: string
}

interface LocalDB {
  users: LocalUser[]
  profiles: Record<string, Profile>
  transactions: Transaction[]
  budgets: Budget[]
  limits: BudgetLimit[]
  goals: Goal[]
  recurring: RecurringPayment[]
}

const EMPTY_DB: LocalDB = {
  users: [],
  profiles: {},
  transactions: [],
  budgets: [],
  limits: [],
  goals: [],
  recurring: [],
}

function emptyDB(): LocalDB {
  return { ...EMPTY_DB, users: [], profiles: {}, transactions: [], budgets: [], limits: [], goals: [], recurring: [] }
}

function readDB(): LocalDB {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return emptyDB()
    const parsed = JSON.parse(raw) as Partial<LocalDB>
    return { ...emptyDB(), ...parsed }
  } catch {
    return emptyDB()
  }
}

function writeDB(db: LocalDB) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    throw new AppError('storageFull', 'Storage is full')
  }
}

function bytesToB64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

function fallbackHash(input: string, salt: string): string {
  // Deterministic fallback for environments without Web Crypto (e.g. file://).
  let h1 = 0x811c9dc5
  let h2 = 0x1000193
  const data = salt + ':' + input
  for (let i = 0; i < data.length; i++) {
    h1 ^= data.charCodeAt(i)
    h1 = Math.imul(h1, 0x01000193)
    h2 = Math.imul(h2 ^ data.charCodeAt(data.length - 1 - i), 0x85ebca6b)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

export async function hashSecret(secret: string, salt?: string): Promise<{ salt: string; hash: string }> {
  const useSalt = salt ?? bytesToB64(crypto.getRandomValues(new Uint8Array(16)))
  try {
    if (!crypto?.subtle) return { salt: useSalt, hash: fallbackHash(secret, useSalt) }
    const enc = new TextEncoder()
    const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(useSalt), iterations: 120_000, hash: 'SHA-256' },
      keyMaterial,
      256,
    )
    return { salt: useSalt, hash: bytesToB64(new Uint8Array(bits)) }
  } catch {
    return { salt: useSalt, hash: fallbackHash(secret, useSalt) }
  }
}

async function verifySecret(secret: string, salt: string, expected: string): Promise<boolean> {
  const { hash } = await hashSecret(secret, salt)
  if (hash.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

function normalizeRecovery(code: string): string {
  return code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length])
  return chars.slice(0, 4).join('') + '-' + chars.slice(4).join('')
}

function defaultPreferences(): Preferences {
  return {
    budgetAlerts: true,
    goalAlerts: true,
    reportAlerts: true,
    recurringAlerts: true,
    rates: { ...DEFAULT_RATES },
  }
}

function normalizeProfile(raw: Partial<Profile> & { id: string; email?: string }): Profile {
  const prefs = (raw.preferences ?? {}) as Partial<Preferences>
  return {
    id: raw.id,
    name: raw.name || raw.email?.split('@')[0] || 'User',
    email: raw.email ?? '',
    avatarUrl: raw.avatarUrl ?? '',
    currency: (raw.currency as Currency) || 'KZT',
    language: raw.language || 'ru',
    theme: raw.theme || 'system',
    preferences: { ...defaultPreferences(), ...prefs, rates: { ...DEFAULT_RATES, ...(prefs.rates ?? {}) } },
    createdAt: raw.createdAt || new Date().toISOString(),
  }
}

function localSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

function createDemoData(userId: string): Snapshot {
  let seed = 73
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]
  const amount = (min: number, max: number) => Math.round((min + rand() * (max - min)) / 500) * 500
  const now = new Date()
  const transactions: Transaction[] = []
  const push = (date: string, type: 'income' | 'expense', value: number, category: string, comment: string) => {
    transactions.push({
      id: uid(),
      userId,
      type,
      amount: value,
      currency: 'KZT',
      amountBase: value,
      category,
      comment,
      date,
      createdAt: new Date().toISOString(),
    })
  }
  const dateIn = (monthOffset: number, day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1)
    const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    const safeDay = monthOffset === 0 ? Math.min(day, Math.max(1, now.getDate())) : Math.min(day, max)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`
  }

  for (let m = -5; m <= 0; m++) {
    push(dateIn(m, 5), 'income', 850000 + (m % 2 === 0 ? 0 : 35000), 'salary', 'Зарплата')
    if (m % 3 === 0 || m === -1) push(dateIn(m, 18), 'income', amount(90000, 180000), 'freelance', 'Проект на фрилансе')
    push(dateIn(m, 10), 'expense', 42000, 'utilities', 'Коммунальные услуги')
    push(dateIn(m, 12), 'expense', 18990, 'utilities', 'Интернет и связь')
    const foodComments = ['Продукты', 'Магнум', 'Обед с коллегами', 'Кофе', 'Доставка еды']
    for (let w = 0; w < 4; w++) {
      push(dateIn(m, 3 + w * 6), 'expense', amount(11000, 32000), 'food', foodComments[w])
    }
    push(dateIn(m, 4), 'expense', amount(12000, 24000), 'transport', 'Бензин и такси')
    push(dateIn(m, 16), 'expense', amount(9000, 18000), 'transport', 'Такси')
    push(dateIn(m, 14), 'expense', amount(9000, 26000), 'entertainment', pick(['Кино', 'Концерт', 'Кафе с друзьями']))
    if (m % 2 === 0) push(dateIn(m, 20), 'expense', amount(28000, 95000), 'shopping', pick(['Одежда', 'Техника', 'Дом']))
    if (m % 3 !== 0) push(dateIn(m, 22), 'expense', amount(12000, 38000), 'health', pick(['Аптека', 'Стоматолог', 'Анализы']))
    if (m % 4 === 0) push(dateIn(m, 8), 'expense', amount(60000, 120000), 'education', 'Онлайн-курс')
    push(dateIn(m, 25), 'expense', amount(4000, 9000), 'other', 'Прочее')
  }

  const currentMonth = monthKey()
  const budgets: Budget[] = [{ id: uid(), userId, month: currentMonth, amount: 550000 }]
  const limitData: [string, number][] = [
    ['food', 150000],
    ['transport', 70000],
    ['entertainment', 60000],
    ['shopping', 100000],
    ['utilities', 70000],
    ['health', 50000],
  ]
  const limits: BudgetLimit[] = limitData.map(([category, val]) => ({
    id: uid(),
    userId,
    month: currentMonth,
    category,
    amount: val,
  }))
  const goals: Goal[] = [
    {
      id: uid(),
      userId,
      title: 'MacBook Pro',
      targetAmount: 950000,
      savedAmount: 610000,
      deadline: addMonths(currentMonth, 3) + '-15',
      color: '#10B981',
      icon: '💻',
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      userId,
      title: 'Резервный фонд',
      targetAmount: 3000000,
      savedAmount: 1450000,
      deadline: addMonths(currentMonth, 10) + '-01',
      color: '#3B82F6',
      icon: '🛟',
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      userId,
      title: 'Путешествие в Японию',
      targetAmount: 1800000,
      savedAmount: 520000,
      deadline: addMonths(currentMonth, 7) + '-20',
      color: '#F59E0B',
      icon: '✈️',
      createdAt: new Date().toISOString(),
    },
  ]
  const recurring: RecurringPayment[] = [
    {
      id: uid(),
      userId,
      type: 'expense',
      amount: 4990,
      currency: 'KZT',
      category: 'entertainment',
      comment: 'Netflix',
      frequency: 'monthly',
      nextDate: addDays(todayISO(), 6),
      active: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      userId,
      type: 'expense',
      amount: 2990,
      currency: 'KZT',
      category: 'entertainment',
      comment: 'Spotify',
      frequency: 'monthly',
      nextDate: addDays(todayISO(), 11),
      active: true,
      createdAt: new Date().toISOString(),
    },
  ]
  return { transactions, budgets, limits, goals, recurring }
}

// ---------------------------------------------------------------------------
// Supabase row mappers
// ---------------------------------------------------------------------------

type Row = Record<string, any>

function profileFromRow(row: Row): Profile {
  return normalizeProfile({
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url ?? '',
    currency: row.currency,
    language: row.language,
    theme: row.theme,
    preferences: row.preferences,
    createdAt: row.created_at,
  })
}

function txFromRow(row: Row): Transaction {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    amount: Number(row.amount),
    currency: row.currency,
    amountBase: Number(row.amount_base),
    category: row.category,
    comment: row.comment ?? '',
    date: row.date,
    recurringId: row.recurring_id,
    createdAt: row.created_at,
  }
}

function goalFromRow(row: Row): Goal {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    targetAmount: Number(row.target_amount),
    savedAmount: Number(row.saved_amount),
    deadline: row.deadline,
    color: row.color,
    icon: row.icon,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  }
}

function recurringFromRow(row: Row): RecurringPayment {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    amount: Number(row.amount),
    currency: row.currency,
    category: row.category,
    comment: row.comment ?? '',
    frequency: row.frequency,
    nextDate: row.next_date,
    active: row.active,
    createdAt: row.created_at,
  }
}

function budgetFromRow(row: Row): Budget {
  return { id: row.id, userId: row.user_id, month: row.month, amount: Number(row.amount) }
}

function limitFromRow(row: Row): BudgetLimit {
  return {
    id: row.id,
    userId: row.user_id,
    month: row.month,
    category: row.category,
    amount: Number(row.amount),
  }
}

async function ensureSupabaseProfile(userId: string, email: string): Promise<Profile> {
  if (!supabase) throw new AppError('supabaseConfig')
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  if (data) return profileFromRow(data)

  const { data: authData } = await supabase.auth.getUser()
  const metaName =
    (authData.user?.user_metadata?.full_name as string | undefined) ??
    (authData.user?.user_metadata?.name as string | undefined) ??
    email.split('@')[0]
  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .upsert({
      id: userId,
      name: metaName,
      email,
      currency: 'KZT',
      language: 'ru',
      theme: 'system',
      preferences: defaultPreferences(),
    })
    .select()
    .single()
  if (insertError) throw insertError
  return profileFromRow(inserted)
}

// ---------------------------------------------------------------------------
// Public backend API
// ---------------------------------------------------------------------------

export async function getSessionProfile(): Promise<Profile | null> {
  if (supabase) {
    const { data, error } = await supabase.auth.getSession()
    if (error) return null
    const session = data.session
    if (!session?.user) return null
    return ensureSupabaseProfile(session.user.id, session.user.email ?? '')
  }
  const userId = localSessionUserId()
  if (!userId) return null
  const db = readDB()
  const profile = db.profiles[userId]
  return profile ? normalizeProfile(profile) : null
}

export async function signIn(email: string, password: string): Promise<Profile> {
  const normalizedEmail = email.trim().toLowerCase()
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password })
    if (error) throw new AppError(normalizeError(error), error.message)
    if (!data.user) throw new AppError('invalidCredentials')
    return ensureSupabaseProfile(data.user.id, data.user.email ?? normalizedEmail)
  }
  const db = readDB()
  const user = db.users.find((u) => u.email === normalizedEmail)
  if (!user) throw new AppError('invalidCredentials')
  const ok = await verifySecret(password, user.salt, user.hash)
  if (!ok) throw new AppError('invalidCredentials')
  localStorage.setItem(SESSION_KEY, user.id)
  return normalizeProfile(db.profiles[user.id])
}

export interface SignUpResult {
  profile: Profile | null
  needsConfirmation: boolean
  recoveryCode?: string
}

export async function signUp(name: string, email: string, password: string): Promise<SignUpResult> {
  const normalizedEmail = email.trim().toLowerCase()
  const cleanName = name.trim()
  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { full_name: cleanName } },
    })
    if (error) throw new AppError(normalizeError(error), error.message)
    if (!data.session || !data.user) return { profile: null, needsConfirmation: true }
    const profile = await ensureSupabaseProfile(data.user.id, normalizedEmail)
    if (cleanName && profile.name !== cleanName) {
      const { data: updated } = await supabase
        .from('profiles')
        .update({ name: cleanName })
        .eq('id', data.user.id)
        .select()
        .single()
      if (updated) return { profile: profileFromRow(updated), needsConfirmation: false }
    }
    return { profile, needsConfirmation: false }
  }

  const db = readDB()
  if (db.users.some((u) => u.email === normalizedEmail)) throw new AppError('emailExists')
  const userId = uid()
  const { salt, hash } = await hashSecret(password)
  const recoveryCode = generateRecoveryCode()
  const recovery = await hashSecret(normalizeRecovery(recoveryCode))
  const now = new Date().toISOString()
  const user: LocalUser = {
    id: userId,
    name: cleanName,
    email: normalizedEmail,
    salt,
    hash,
    recoverySalt: recovery.salt,
    recoveryHash: recovery.hash,
    createdAt: now,
  }
  const profile: Profile = normalizeProfile({
    id: userId,
    name: cleanName,
    email: normalizedEmail,
    currency: 'KZT',
    language: 'ru',
    theme: 'system',
    preferences: defaultPreferences(),
    createdAt: now,
  })
  db.users.push(user)
  db.profiles[userId] = profile
  writeDB(db)
  localStorage.setItem(SESSION_KEY, userId)
  return { profile, needsConfirmation: false, recoveryCode }
}

export async function signInDemo(): Promise<Profile> {
  if (supabase) throw new AppError('generic')
  const db = readDB()
  const demoEmail = 'demo@moneytrack.kz'
  let user = db.users.find((u) => u.email === demoEmail)
  if (!user) {
    const userId = uid()
    const { salt, hash } = await hashSecret('demo12345')
    const recovery = await hashSecret('DEMO2026')
    user = {
      id: userId,
      name: 'Алия',
      email: demoEmail,
      salt,
      hash,
      recoverySalt: recovery.salt,
      recoveryHash: recovery.hash,
      createdAt: new Date().toISOString(),
    }
    db.users.push(user)
    db.profiles[user.id] = normalizeProfile({
      id: user.id,
      name: 'Алия',
      email: demoEmail,
      preferences: defaultPreferences(),
    })
    const seed = createDemoData(user.id)
    db.transactions.push(...seed.transactions)
    db.budgets.push(...seed.budgets)
    db.limits.push(...seed.limits)
    db.goals.push(...seed.goals)
    db.recurring.push(...seed.recurring)
    writeDB(db)
  }
  localStorage.setItem(SESSION_KEY, user.id)
  return normalizeProfile(db.profiles[user.id])
}

export async function signOut(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut()
    return
  }
  localStorage.removeItem(SESSION_KEY)
}

export async function requestPasswordReset(email: string): Promise<{ exists: boolean }> {
  const normalizedEmail = email.trim().toLowerCase()
  if (supabase) {
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, { redirectTo })
    if (error) throw new AppError(normalizeError(error), error.message)
    return { exists: true }
  }
  const db = readDB()
  return { exists: db.users.some((u) => u.email === normalizedEmail) }
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  if (supabase) throw new AppError('generic')
  const db = readDB()
  const user = db.users.find((u) => u.email === email.trim().toLowerCase())
  if (!user) throw new AppError('userNotFound')
  const ok = await verifySecret(normalizeRecovery(code), user.recoverySalt, user.recoveryHash)
  if (!ok) throw new AppError('invalidRecovery')
  const { salt, hash } = await hashSecret(newPassword)
  user.salt = salt
  user.hash = hash
  writeDB(db)
}

export async function updatePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (supabase) {
    const { data: userData } = await supabase.auth.getUser()
    const email = userData.user?.email
    if (!email) throw new AppError('session')
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email,
      password: currentPassword,
    })
    if (verifyError) throw new AppError('wrongPassword')
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw new AppError(normalizeError(error), error.message)
    return
  }
  const userId = localSessionUserId()
  if (!userId) throw new AppError('session')
  const db = readDB()
  const user = db.users.find((u) => u.id === userId)
  if (!user) throw new AppError('session')
  const ok = await verifySecret(currentPassword, user.salt, user.hash)
  if (!ok) throw new AppError('wrongPassword')
  const { salt, hash } = await hashSecret(newPassword)
  user.salt = salt
  user.hash = hash
  writeDB(db)
}

/** Used on the Supabase recovery screen, where the session comes from the email link. */
export async function setRecoveredPassword(newPassword: string): Promise<void> {
  if (!supabase) throw new AppError('generic')
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw new AppError(normalizeError(error), error.message)
}

export async function updateProfile(profile: Profile, patch: ProfilePatch): Promise<Profile> {
  const merged: Profile = normalizeProfile({
    ...profile,
    ...patch,
    preferences: { ...profile.preferences, ...(patch.preferences ?? {}) },
  })
  if (supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        name: merged.name,
        avatar_url: merged.avatarUrl,
        currency: merged.currency,
        language: merged.language,
        theme: merged.theme,
        preferences: merged.preferences,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id)
      .select()
      .single()
    if (error) throw error
    return profileFromRow(data)
  }
  const db = readDB()
  db.profiles[profile.id] = merged
  writeDB(db)
  return merged
}

export async function deleteAccount(profile: Profile): Promise<void> {
  if (supabase) {
    const { error } = await supabase.rpc('delete_my_account')
    if (error) throw error
    await supabase.auth.signOut()
    return
  }
  const db = readDB()
  db.users = db.users.filter((u) => u.id !== profile.id)
  delete db.profiles[profile.id]
  db.transactions = db.transactions.filter((x) => x.userId !== profile.id)
  db.budgets = db.budgets.filter((x) => x.userId !== profile.id)
  db.limits = db.limits.filter((x) => x.userId !== profile.id)
  db.goals = db.goals.filter((x) => x.userId !== profile.id)
  db.recurring = db.recurring.filter((x) => x.userId !== profile.id)
  writeDB(db)
  localStorage.removeItem(SESSION_KEY)
}

// ---------------------------------------------------------------------------
// Data operations
// ---------------------------------------------------------------------------

export async function loadSnapshot(userId: string): Promise<Snapshot> {
  if (supabase) {
    const [tx, budgets, limits, goals, recurring] = await Promise.all([
      supabase.from('transactions').select('*').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('budgets').select('*').eq('user_id', userId),
      supabase.from('budget_limits').select('*').eq('user_id', userId),
      supabase.from('goals').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('recurring_payments').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ])
    const error = tx.error || budgets.error || limits.error || goals.error || recurring.error
    if (error) throw error
    return {
      transactions: (tx.data ?? []).map(txFromRow),
      budgets: (budgets.data ?? []).map(budgetFromRow),
      limits: (limits.data ?? []).map(limitFromRow),
      goals: (goals.data ?? []).map(goalFromRow),
      recurring: (recurring.data ?? []).map(recurringFromRow),
    }
  }
  const db = readDB()
  return {
    transactions: db.transactions
      .filter((x) => x.userId === userId)
      .sort((a, b) => b.date.localeCompare(a.date)),
    budgets: db.budgets.filter((x) => x.userId === userId),
    limits: db.limits.filter((x) => x.userId === userId),
    goals: db.goals.filter((x) => x.userId === userId),
    recurring: db.recurring.filter((x) => x.userId === userId),
  }
}

export async function createTransaction(tx: Transaction): Promise<Transaction> {
  if (supabase) {
    const { data, error } = await supabase
      .from('transactions')
      .insert({
        user_id: tx.userId,
        type: tx.type,
        amount: tx.amount,
        currency: tx.currency,
        amount_base: tx.amountBase,
        category: tx.category,
        comment: tx.comment,
        date: tx.date,
        recurring_id: tx.recurringId ?? null,
      })
      .select()
      .single()
    if (error) throw error
    return txFromRow(data)
  }
  const db = readDB()
  db.transactions.push(tx)
  writeDB(db)
  return tx
}

export async function updateTransaction(tx: Transaction): Promise<Transaction> {
  if (supabase) {
    const { data, error } = await supabase
      .from('transactions')
      .update({
        type: tx.type,
        amount: tx.amount,
        currency: tx.currency,
        amount_base: tx.amountBase,
        category: tx.category,
        comment: tx.comment,
        date: tx.date,
      })
      .eq('id', tx.id)
      .select()
      .single()
    if (error) throw error
    return txFromRow(data)
  }
  const db = readDB()
  db.transactions = db.transactions.map((x) => (x.id === tx.id ? tx : x))
  writeDB(db)
  return tx
}

export async function deleteTransaction(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('transactions').delete().eq('id', id)
    if (error) throw error
    return
  }
  const db = readDB()
  db.transactions = db.transactions.filter((x) => x.id !== id)
  writeDB(db)
}

export async function createTransactions(items: Transaction[]): Promise<Transaction[]> {
  if (!items.length) return []
  if (supabase) {
    const { data, error } = await supabase
      .from('transactions')
      .insert(
        items.map((tx) => ({
          user_id: tx.userId,
          type: tx.type,
          amount: tx.amount,
          currency: tx.currency,
          amount_base: tx.amountBase,
          category: tx.category,
          comment: tx.comment,
          date: tx.date,
          recurring_id: tx.recurringId ?? null,
        })),
      )
      .select()
    if (error) throw error
    return (data ?? []).map(txFromRow)
  }
  const db = readDB()
  db.transactions.push(...items)
  writeDB(db)
  return items
}

export async function saveBudget(budget: Budget): Promise<Budget> {
  if (supabase) {
    const { data, error } = await supabase
      .from('budgets')
      .upsert(
        { id: budget.id, user_id: budget.userId, month: budget.month, amount: budget.amount },
        { onConflict: 'user_id,month' },
      )
      .select()
      .single()
    if (error) throw error
    return budgetFromRow(data)
  }
  const db = readDB()
  const idx = db.budgets.findIndex((x) => x.userId === budget.userId && x.month === budget.month)
  if (idx >= 0) db.budgets[idx] = { ...db.budgets[idx], amount: budget.amount, id: db.budgets[idx].id }
  else db.budgets.push(budget)
  writeDB(db)
  return idx >= 0 ? db.budgets[idx] : budget
}

export async function saveLimit(limit: BudgetLimit): Promise<BudgetLimit> {
  if (supabase) {
    const { data, error } = await supabase
      .from('budget_limits')
      .upsert(
        {
          id: limit.id,
          user_id: limit.userId,
          month: limit.month,
          category: limit.category,
          amount: limit.amount,
        },
        { onConflict: 'user_id,month,category' },
      )
      .select()
      .single()
    if (error) throw error
    return limitFromRow(data)
  }
  const db = readDB()
  const idx = db.limits.findIndex(
    (x) => x.userId === limit.userId && x.month === limit.month && x.category === limit.category,
  )
  if (idx >= 0) {
    db.limits[idx] = { ...db.limits[idx], amount: limit.amount }
    writeDB(db)
    return db.limits[idx]
  }
  db.limits.push(limit)
  writeDB(db)
  return limit
}

export async function deleteLimit(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('budget_limits').delete().eq('id', id)
    if (error) throw error
    return
  }
  const db = readDB()
  db.limits = db.limits.filter((x) => x.id !== id)
  writeDB(db)
}

export async function saveGoal(goal: Goal): Promise<Goal> {
  if (supabase) {
    const { data, error } = await supabase
      .from('goals')
      .upsert({
        id: goal.id,
        user_id: goal.userId,
        title: goal.title,
        target_amount: goal.targetAmount,
        saved_amount: goal.savedAmount,
        deadline: goal.deadline,
        color: goal.color,
        icon: goal.icon,
        completed_at: goal.completedAt ?? null,
      })
      .select()
      .single()
    if (error) throw error
    return goalFromRow(data)
  }
  const db = readDB()
  const idx = db.goals.findIndex((x) => x.id === goal.id)
  if (idx >= 0) db.goals[idx] = goal
  else db.goals.push(goal)
  writeDB(db)
  return goal
}

export async function deleteGoal(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('goals').delete().eq('id', id)
    if (error) throw error
    return
  }
  const db = readDB()
  db.goals = db.goals.filter((x) => x.id !== id)
  writeDB(db)
}

export async function saveRecurring(item: RecurringPayment): Promise<RecurringPayment> {
  if (supabase) {
    const { data, error } = await supabase
      .from('recurring_payments')
      .upsert({
        id: item.id,
        user_id: item.userId,
        type: item.type,
        amount: item.amount,
        currency: item.currency,
        category: item.category,
        comment: item.comment,
        frequency: item.frequency,
        next_date: item.nextDate,
        active: item.active,
      })
      .select()
      .single()
    if (error) throw error
    return recurringFromRow(data)
  }
  const db = readDB()
  const idx = db.recurring.findIndex((x) => x.id === item.id)
  if (idx >= 0) db.recurring[idx] = item
  else db.recurring.push(item)
  writeDB(db)
  return item
}

export async function deleteRecurring(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('recurring_payments').delete().eq('id', id)
    if (error) throw error
    return
  }
  const db = readDB()
  db.recurring = db.recurring.filter((x) => x.id !== id)
  writeDB(db)
}

export async function clearFinancialData(userId: string): Promise<void> {
  if (supabase) {
    const results = await Promise.all([
      supabase.from('transactions').delete().eq('user_id', userId),
      supabase.from('budgets').delete().eq('user_id', userId),
      supabase.from('budget_limits').delete().eq('user_id', userId),
      supabase.from('goals').delete().eq('user_id', userId),
      supabase.from('recurring_payments').delete().eq('user_id', userId),
    ])
    const error = results.find((r) => r.error)?.error
    if (error) throw error
    return
  }
  const db = readDB()
  db.transactions = db.transactions.filter((x) => x.userId !== userId)
  db.budgets = db.budgets.filter((x) => x.userId !== userId)
  db.limits = db.limits.filter((x) => x.userId !== userId)
  db.goals = db.goals.filter((x) => x.userId !== userId)
  db.recurring = db.recurring.filter((x) => x.userId !== userId)
  writeDB(db)
}

export async function seedDemoData(userId: string): Promise<Snapshot> {
  const seed = createDemoData(userId)
  if (supabase) {
    await Promise.all([
      createTransactions(seed.transactions),
      ...seed.budgets.map((b) => saveBudget(b)),
      ...seed.limits.map((l) => saveLimit(l)),
      ...seed.goals.map((g) => saveGoal(g)),
      ...seed.recurring.map((r) => saveRecurring(r)),
    ])
  } else {
    const db = readDB()
    db.transactions.push(...seed.transactions)
    db.budgets.push(...seed.budgets)
    db.limits.push(...seed.limits)
    db.goals.push(...seed.goals)
    db.recurring.push(...seed.recurring)
    writeDB(db)
  }
  return seed
}

export function isDemoProfile(profile: Profile | null | undefined): boolean {
  return profile?.email === 'demo@moneytrack.kz'
}

export function onAuthStateChange(callback: (profile: Profile | null) => void): () => void {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_OUT' || !session?.user) {
      callback(null)
      return
    }
    try {
      const profile = await ensureSupabaseProfile(session.user.id, session.user.email ?? '')
      callback(profile)
    } catch {
      callback(null)
    }
  })
  return () => data.subscription.unsubscribe()
}
