import { createPortal } from 'react-dom'
import { BellOff, ChevronRight, FileBarChart, PiggyBank, Target, Wallet } from 'lucide-react'
import type { AppNotification } from '../types'
import { useI18n } from '../contexts/I18nContext'
import { cn, formatDate } from '../lib/utils'
import { Badge, Button } from './ui'

const tones: Record<AppNotification['tone'], string> = {
  danger: 'bg-rose-500/10 text-rose-500',
  warning: 'bg-amber-500/10 text-amber-500',
  info: 'bg-sky-500/10 text-sky-500',
  success: 'bg-emerald-500/10 text-emerald-500',
}

const icons = {
  budget: Wallet,
  goal: Target,
  report: FileBarChart,
  recurring: PiggyBank,
}

export function NotificationsPanel({
  open,
  onClose,
  items,
  onAction,
  onMarkAll,
}: {
  open: boolean
  onClose: () => void
  items: AppNotification[]
  onAction: (item: AppNotification) => void
  onMarkAll: () => void
}) {
  const { t, locale } = useI18n()
  if (!open) return null

  return createPortal(
    <>
      <div className="fixed inset-0 z-[85] bg-navy-950/10 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-0" onClick={onClose} />
      <div className="fixed inset-x-3 top-[72px] z-[90] animate-scale-in overflow-hidden rounded-2xl border border-line bg-surface shadow-lift sm:inset-x-auto sm:right-5 sm:w-[390px]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-ink">{t('notif.title')}</h3>
            {items.length > 0 && <Badge variant="brand">{items.length}</Badge>}
          </div>
          {items.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onMarkAll} className="text-[11px]">
              {t('notif.markAll')}
            </Button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-surface2 text-muted">
              <BellOff className="size-5" />
            </span>
            <p className="text-sm font-semibold text-ink">{t('notif.empty')}</p>
            <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-muted">{t('notif.emptyDesc')}</p>
          </div>
        ) : (
          <div className="max-h-[65vh] overflow-y-auto">
            {items.map((item) => {
              const Icon = icons[item.kind]
              return (
                <button
                  key={item.id}
                  onClick={() => onAction(item)}
                  className="group flex w-full items-start gap-3 border-b border-line px-4 py-3.5 text-left transition last:border-0 hover:bg-surface2/70"
                >
                  <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl', tones[item.tone])}>
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold leading-snug text-ink">{item.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{item.description}</span>
                    <span className="mt-1 block text-[10px] text-muted/70">{formatDate(item.date, locale)}</span>
                  </span>
                  <ChevronRight className="mt-1 size-3.5 shrink-0 text-muted/40 transition group-hover:translate-x-0.5 group-hover:text-muted" />
                </button>
              )
            })}
          </div>
        )}
      </div>
    </>,
    document.body,
  )
}
