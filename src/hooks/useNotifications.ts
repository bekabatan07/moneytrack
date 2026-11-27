import { useMemo } from 'react'
import type { AppNotification } from '../types'
import { useData } from '../contexts/DataContext'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../contexts/I18nContext'
import { useMoney } from './useMoney'
import {
  diffDays,
  formatDayMonth,
  monthKey,
  monthLabel,
  percent,
  prevMonthKey,
  todayISO,
} from '../lib/utils'
import type { TranslationKey } from '../lib/i18n'

const toneRank: Record<AppNotification['tone'], number> = {
  danger: 0,
  warning: 1,
  info: 2,
  success: 3,
}

export function useNotifications(): AppNotification[] {
  const { snapshot } = useData()
  const { profile } = useAuth()
  const { t, locale } = useI18n()
  const { fmt, fmtFrom } = useMoney()

  return useMemo(() => {
    if (!snapshot || !profile) return []
    const prefs = profile.preferences
    const items: AppNotification[] = []
    const today = todayISO()
    const current = monthKey()

    if (prefs.budgetAlerts) {
      const budget = snapshot.budgets.find((b) => b.month === current)
      if (budget && budget.amount > 0) {
        const spent = snapshot.transactions
          .filter((tx) => tx.type === 'expense' && tx.date.startsWith(current))
          .reduce((sum, tx) => sum + tx.amountBase, 0)
        const usage = percent(spent, budget.amount)
        if (spent > budget.amount) {
          items.push({
            id: `budget-100-${current}`,
            kind: 'budget',
            tone: 'danger',
            title: t('notif.budget100Title'),
            description: t('notif.budget100Desc', { amount: fmt(spent - budget.amount) }),
            date: today,
            action: 'budget',
          })
        } else if (usage >= 80) {
          items.push({
            id: `budget-80-${current}`,
            kind: 'budget',
            tone: 'warning',
            title: t('notif.budget80Title', { percent: usage }),
            description: t('notif.budget80Desc', { amount: fmt(budget.amount - spent) }),
            date: today,
            action: 'budget',
          })
        }
      }

      for (const limit of snapshot.limits.filter((l) => l.month === current)) {
        const spent = snapshot.transactions
          .filter(
            (tx) =>
              tx.type === 'expense' &&
              tx.category === limit.category &&
              tx.date.startsWith(current),
          )
          .reduce((sum, tx) => sum + tx.amountBase, 0)
        if (spent > limit.amount) {
          items.push({
            id: `limit-${current}-${limit.category}`,
            kind: 'budget',
            tone: 'danger',
            title: t('notif.limitTitle', {
              category: t(`cat.${limit.category}` as TranslationKey),
            }),
            description: t('notif.limitDesc', {
              spent: fmt(spent),
              limit: fmt(limit.amount),
            }),
            date: today,
            action: 'budget',
          })
        }
      }
    }

    if (prefs.goalAlerts) {
      for (const goal of snapshot.goals) {
        if (goal.savedAmount >= goal.targetAmount) {
          items.push({
            id: `goal-reached-${goal.id}`,
            kind: 'goal',
            tone: 'success',
            title: t('notif.goalReachedTitle', { title: goal.title }),
            description: t('notif.goalReachedDesc', { amount: fmt(goal.targetAmount) }),
            date: today,
            action: 'goals',
          })
          continue
        }
        const days = diffDays(today, goal.deadline)
        if (days <= 14) {
          items.push({
            id: `goal-deadline-${goal.id}-${goal.deadline}`,
            kind: 'goal',
            tone: days < 0 ? 'danger' : 'warning',
            title: t('notif.goalDeadlineTitle', { title: goal.title }),
            description: t('notif.goalDeadlineDesc', {
              days: Math.max(days, 0),
              percent: percent(goal.savedAmount, goal.targetAmount),
            }),
            date: today,
            action: 'goals',
          })
        }
      }
    }

    if (prefs.recurringAlerts) {
      for (const item of snapshot.recurring) {
        if (!item.active) continue
        const days = diffDays(today, item.nextDate)
        if (days <= 7) {
          items.push({
            id: `recurring-${item.id}-${item.nextDate}`,
            kind: 'recurring',
            tone: days < 0 ? 'warning' : 'info',
            title: t('notif.recurringTitle', {
              comment: item.comment || t(`cat.${item.category}` as TranslationKey),
            }),
            description: t('notif.recurringDesc', {
              amount: fmtFrom(item.amount, item.currency),
              date: formatDayMonth(item.nextDate, locale),
            }),
            date: today,
            action: 'recurring',
          })
        }
      }
    }

    if (prefs.reportAlerts) {
      const prev = prevMonthKey()
      const prevTx = snapshot.transactions.filter((tx) => tx.date.startsWith(prev))
      if (prevTx.length) {
        const income = prevTx.filter((tx) => tx.type === 'income').reduce((s, tx) => s + tx.amountBase, 0)
        const expense = prevTx.filter((tx) => tx.type === 'expense').reduce((s, tx) => s + tx.amountBase, 0)
        items.push({
          id: `report-${prev}`,
          kind: 'report',
          tone: 'info',
          title: t('notif.reportTitle', { month: monthLabel(prev, locale) }),
          description: t('notif.reportDesc', {
            income: fmt(income),
            expense: fmt(expense),
          }),
          date: today,
          action: 'analytics',
        })
      }
    }

    return items.sort((a, b) => toneRank[a.tone] - toneRank[b.tone])
  }, [snapshot, profile, t, locale, fmt, fmtFrom])
}
