import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react'
import { cn, uid } from '../lib/utils'

type ToastTone = 'success' | 'error' | 'info' | 'warning'

interface ToastItem {
  id: string
  title: string
  description?: string
  tone: ToastTone
}

interface ToastContextValue {
  toast: (title: string, options?: { description?: string; tone?: ToastTone }) => void
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: TriangleAlert,
}

const tones: Record<ToastTone, string> = {
  success: 'text-emerald-500 bg-emerald-500/10',
  error: 'text-rose-500 bg-rose-500/10',
  info: 'text-sky-500 bg-sky-500/10',
  warning: 'text-amber-500 bg-amber-500/10',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id))
    if (timers.current[id]) {
      clearTimeout(timers.current[id])
      delete timers.current[id]
    }
  }, [])

  const toast = useCallback(
    (title: string, options?: { description?: string; tone?: ToastTone }) => {
      const item: ToastItem = {
        id: uid(),
        title,
        description: options?.description,
        tone: options?.tone ?? 'success',
      }
      setItems((prev) => [...prev.slice(-3), item])
      timers.current[item.id] = setTimeout(() => remove(item.id), 4600)
    },
    [remove],
  )

  const success = useCallback((title: string, description?: string) => toast(title, { description }), [toast])
  const error = useCallback(
    (title: string, description?: string) => toast(title, { description, tone: 'error' }),
    [toast],
  )

  const value = useMemo(() => ({ toast, success, error }), [toast, success, error])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[200] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:left-auto sm:right-6 sm:items-end sm:px-0"
      >
        {items.map((item) => {
          const Icon = icons[item.tone]
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex w-full max-w-sm animate-slide-in items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-lift"
            >
              <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl', tones[item.tone])}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{item.title}</p>
                {item.description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.description}</p>}
              </div>
              <button
                onClick={() => remove(item.id)}
                className="rounded-lg p-1 text-muted transition hover:bg-surface2 hover:text-ink"
                aria-label="Close"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
