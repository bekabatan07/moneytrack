export type Language = 'ru' | 'kk' | 'en'
export type ThemePref = 'light' | 'dark' | 'system'
export type Currency = 'KZT' | 'USD' | 'EUR' | 'RUB'
export type TxType = 'income' | 'expense'
export type Frequency = 'monthly' | 'weekly'

export interface Preferences {
  budgetAlerts: boolean
  goalAlerts: boolean
  reportAlerts: boolean
  recurringAlerts: boolean
  rates: Record<Currency, number>
  onboardingDismissed?: boolean
}

export interface Profile {
  id: string
  name: string
  email: string
  avatarUrl: string
  currency: Currency
  language: Language
  theme: ThemePref
  preferences: Preferences
  createdAt: string
}

export interface Transaction {
  id: string
  userId: string
  type: TxType
  amount: number
  currency: Currency
  amountBase: number
  category: string
  comment: string
  date: string
  recurringId?: string | null
  createdAt: string
}

export interface Budget {
  id: string
  userId: string
  month: string
  amount: number
}

export interface BudgetLimit {
  id: string
  userId: string
  month: string
  category: string
  amount: number
}

export interface Goal {
  id: string
  userId: string
  title: string
  targetAmount: number
  savedAmount: number
  deadline: string
  color: string
  icon: string
  createdAt: string
  completedAt?: string | null
}

export interface RecurringPayment {
  id: string
  userId: string
  type: TxType
  amount: number
  currency: Currency
  category: string
  comment: string
  frequency: Frequency
  nextDate: string
  active: boolean
  createdAt: string
}

export interface Snapshot {
  transactions: Transaction[]
  budgets: Budget[]
  limits: BudgetLimit[]
  goals: Goal[]
  recurring: RecurringPayment[]
}

export interface AppNotification {
  id: string
  title: string
  description: string
  tone: 'info' | 'warning' | 'danger' | 'success'
  date: string
  kind: 'budget' | 'goal' | 'report' | 'recurring'
  action?: 'budget' | 'goals' | 'analytics' | 'recurring'
}

export type ProfilePatch = Partial<
  Pick<Profile, 'name' | 'avatarUrl' | 'currency' | 'language' | 'theme'>
> & { preferences?: Partial<Preferences> }

export const EXPENSE_CATEGORIES = [
  'food',
  'transport',
  'education',
  'entertainment',
  'shopping',
  'health',
  'utilities',
  'other',
] as const

export const INCOME_CATEGORIES = ['salary', 'freelance', 'investment', 'gift', 'otherIncome'] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number]
export type Category = ExpenseCategory | IncomeCategory

export const GOAL_COLORS = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#06B6D4']
export const GOAL_ICONS = ['💻', '🚗', '🎓', '🛟', '✈️', '🏠', '🎁', '📱', '💍', '🌍']
