import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type {
  Budget,
  BudgetLimit,
  Goal,
  RecurringPayment,
  Snapshot,
  Transaction,
} from '../types'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'
import { useI18n } from './I18nContext'
import {
  clearFinancialData,
  createTransaction as apiCreateTransaction,
  createTransactions as apiCreateTransactions,
  deleteGoal as apiDeleteGoal,
  deleteLimit as apiDeleteLimit,
  deleteRecurring as apiDeleteRecurring,
  deleteTransaction as apiDeleteTransaction,
  loadSnapshot,
  saveBudget as apiSaveBudget,
  saveGoal as apiSaveGoal,
  saveLimit as apiSaveLimit,
  saveRecurring as apiSaveRecurring,
  seedDemoData,
  updateTransaction as apiUpdateTransaction,
} from '../lib/backend'
import {
  addDays,
  addMonthsToDate,
  monthKey,
  toBase,
  todayISO,
  uid,
} from '../lib/utils'

interface DataContextValue {
  snapshot: Snapshot | null
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  addTransaction: (input: Omit<Transaction, 'id' | 'userId' | 'createdAt'>) => Promise<Transaction>
  editTransaction: (tx: Transaction) => Promise<Transaction>
  removeTransaction: (id: string) => Promise<void>
  setBudget: (month: string, amount: number) => Promise<void>
  setLimit: (month: string, category: string, amount: number) => Promise<void>
  removeLimit: (id: string) => Promise<void>
  saveGoal: (goal: Goal) => Promise<void>
  removeGoal: (id: string) => Promise<void>
  addFunds: (goal: Goal, amount: number) => Promise<void>
  withdrawFunds: (goal: Goal, amount: number) => Promise<void>
  saveRecurring: (item: RecurringPayment) => Promise<void>
  removeRecurring: (id: string) => Promise<void>
  toggleRecurring: (item: RecurringPayment) => Promise<void>
  clearData: () => Promise<void>
  loadDemo: () => Promise<void>
}

const DataContext = createContext<DataContextValue | null>(null)
const postingUsers = new Set<string>()

const EMPTY: Snapshot = { transactions: [], budgets: [], limits: [], goals: [], recurring: [] }

export function DataProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const { success, error: toastError, toast } = useToast()
  const { t } = useI18n()
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const userId = profile?.id ?? null
  const rates = profile?.preferences.rates
  const ratesRef = useRef(rates)
  ratesRef.current = rates

  const load = useCallback(async () => {
    if (!userId) {
      setSnapshot(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await loadSnapshot(userId)
      setSnapshot(data)
    } catch {
      setError('load')
      setSnapshot(EMPTY)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  // Post due recurring payments exactly once per user per session.
  useEffect(() => {
    if (!snapshot || !profile || postingUsers.has(profile.id)) return
    const today = todayISO()
    const due = snapshot.recurring.filter((r) => r.active && r.nextDate <= today)
    if (!due.length) return

    postingUsers.add(profile.id)
    const run = async () => {
      try {
        const newTx: Transaction[] = []
        const updated: RecurringPayment[] = []
        for (const item of due) {
          let cursor = item.nextDate
          let guard = 0
          while (cursor <= today && guard < 24) {
            newTx.push({
              id: uid(),
              userId: item.userId,
              type: item.type,
              amount: item.amount,
              currency: item.currency,
              amountBase: toBase(item.amount, item.currency, ratesRef.current),
              category: item.category,
              comment: item.comment,
              date: cursor,
              recurringId: item.id,
              createdAt: new Date().toISOString(),
            })
            cursor = item.frequency === 'weekly' ? addDays(cursor, 7) : addMonthsToDate(cursor, 1)
            guard++
          }
          updated.push({ ...item, nextDate: cursor })
        }
        const created = await apiCreateTransactions(newTx)
        await Promise.all(updated.map((item) => apiSaveRecurring(item)))
        setSnapshot((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            transactions: [...created, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
            recurring: prev.recurring.map((r) => updated.find((u) => u.id === r.id) ?? r),
          }
        })
        toast(t('tx.recurringPosted', { count: created.length }), { tone: 'info' })
      } catch {
        toastError(t('errors.generic'))
      } finally {
        postingUsers.delete(profile.id)
      }
    }
    void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot?.recurring.length, profile?.id])

  const addTransaction = useCallback(
    async (input: Omit<Transaction, 'id' | 'userId' | 'createdAt'>) => {
      if (!profile) throw new Error('Not authenticated')
      const full: Transaction = {
        ...input,
        id: uid(),
        userId: profile.id,
        createdAt: new Date().toISOString(),
      }
      const saved = await apiCreateTransaction(full)
      setSnapshot((prev) =>
        prev
          ? { ...prev, transactions: [saved, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)) }
          : prev,
      )
      return saved
    },
    [profile],
  )

  const editTransaction = useCallback(async (tx: Transaction) => {
    const saved = await apiUpdateTransaction(tx)
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            transactions: prev.transactions
              .map((x) => (x.id === saved.id ? saved : x))
              .sort((a, b) => b.date.localeCompare(a.date)),
          }
        : prev,
    )
    return saved
  }, [])

  const removeTransaction = useCallback(async (id: string) => {
    await apiDeleteTransaction(id)
    setSnapshot((prev) =>
      prev ? { ...prev, transactions: prev.transactions.filter((x) => x.id !== id) } : prev,
    )
  }, [])

  const setBudget = useCallback(
    async (month: string, amount: number) => {
      if (!profile) return
      const existing = snapshot?.budgets.find((b) => b.month === month)
      const budget: Budget = {
        id: existing?.id ?? uid(),
        userId: profile.id,
        month,
        amount,
      }
      const saved = await apiSaveBudget(budget)
      setSnapshot((prev) => {
        if (!prev) return prev
        const exists = prev.budgets.some((b) => b.month === month)
        return {
          ...prev,
          budgets: exists
            ? prev.budgets.map((b) => (b.month === month ? saved : b))
            : [...prev.budgets, saved],
        }
      })
    },
    [profile, snapshot?.budgets],
  )

  const setLimit = useCallback(
    async (month: string, category: string, amount: number) => {
      if (!profile) return
      const existing = snapshot?.limits.find((l) => l.month === month && l.category === category)
      const limit: BudgetLimit = {
        id: existing?.id ?? uid(),
        userId: profile.id,
        month,
        category,
        amount,
      }
      const saved = await apiSaveLimit(limit)
      setSnapshot((prev) => {
        if (!prev) return prev
        const exists = prev.limits.some((l) => l.month === month && l.category === category)
        return {
          ...prev,
          limits: exists
            ? prev.limits.map((l) => (l.month === month && l.category === category ? saved : l))
            : [...prev.limits, saved],
        }
      })
    },
    [profile, snapshot?.limits],
  )

  const removeLimit = useCallback(async (id: string) => {
    await apiDeleteLimit(id)
    setSnapshot((prev) => (prev ? { ...prev, limits: prev.limits.filter((l) => l.id !== id) } : prev))
  }, [])

  const saveGoal = useCallback(async (goal: Goal) => {
    const saved = await apiSaveGoal(goal)
    setSnapshot((prev) => {
      if (!prev) return prev
      const exists = prev.goals.some((g) => g.id === goal.id)
      return {
        ...prev,
        goals: exists ? prev.goals.map((g) => (g.id === goal.id ? saved : g)) : [saved, ...prev.goals],
      }
    })
  }, [])

  const removeGoal = useCallback(async (id: string) => {
    await apiDeleteGoal(id)
    setSnapshot((prev) => (prev ? { ...prev, goals: prev.goals.filter((g) => g.id !== id) } : prev))
  }, [])

  const updateGoalAmount = useCallback(
    async (goal: Goal, nextSaved: number) => {
      const saved = await apiSaveGoal({
        ...goal,
        savedAmount: nextSaved,
        completedAt: nextSaved >= goal.targetAmount ? goal.completedAt ?? new Date().toISOString() : null,
      })
      setSnapshot((prev) => (prev ? { ...prev, goals: prev.goals.map((g) => (g.id === goal.id ? saved : g)) } : prev))
    },
    [],
  )

  const addFunds = useCallback(
    async (goal: Goal, amount: number) => {
      await updateGoalAmount(goal, Math.round((goal.savedAmount + amount) * 100) / 100)
    },
    [updateGoalAmount],
  )

  const withdrawFunds = useCallback(
    async (goal: Goal, amount: number) => {
      await updateGoalAmount(goal, Math.max(0, Math.round((goal.savedAmount - amount) * 100) / 100))
    },
    [updateGoalAmount],
  )

  const saveRecurring = useCallback(async (item: RecurringPayment) => {
    const saved = await apiSaveRecurring(item)
    setSnapshot((prev) => {
      if (!prev) return prev
      const exists = prev.recurring.some((r) => r.id === item.id)
      return {
        ...prev,
        recurring: exists ? prev.recurring.map((r) => (r.id === item.id ? saved : r)) : [saved, ...prev.recurring],
      }
    })
  }, [])

  const removeRecurring = useCallback(async (id: string) => {
    await apiDeleteRecurring(id)
    setSnapshot((prev) => (prev ? { ...prev, recurring: prev.recurring.filter((r) => r.id !== id) } : prev))
  }, [])

  const toggleRecurring = useCallback(
    async (item: RecurringPayment) => {
      await saveRecurring({ ...item, active: !item.active })
    },
    [saveRecurring],
  )

  const clearData = useCallback(async () => {
    if (!profile) return
    await clearFinancialData(profile.id)
    setSnapshot(EMPTY)
  }, [profile])

  const loadDemo = useCallback(async () => {
    if (!profile) return
    await seedDemoData(profile.id)
    await load()
    success(t('set.demoLoaded'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, load, success, t])

  const value = useMemo<DataContextValue>(
    () => ({
      snapshot,
      loading,
      error,
      reload: load,
      addTransaction,
      editTransaction,
      removeTransaction,
      setBudget,
      setLimit,
      removeLimit,
      saveGoal,
      removeGoal,
      addFunds,
      withdrawFunds,
      saveRecurring,
      removeRecurring,
      toggleRecurring,
      clearData,
      loadDemo,
    }),
    [
      snapshot,
      loading,
      error,
      load,
      addTransaction,
      editTransaction,
      removeTransaction,
      setBudget,
      setLimit,
      removeLimit,
      saveGoal,
      removeGoal,
      addFunds,
      withdrawFunds,
      saveRecurring,
      removeRecurring,
      toggleRecurring,
      clearData,
      loadDemo,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
