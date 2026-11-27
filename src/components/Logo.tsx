import { cn } from '../lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative grid size-9 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-glow',
        className,
      )}
    >
      <svg viewBox="0 0 32 32" fill="none" className="size-6">
        <path
          d="M5 22V13l6.5 5.5L16 10l4.5 8.5L27 13v9"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="7" r="2" fill="currentColor" />
      </svg>
    </span>
  )
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <div className="leading-none">
          <p className={cn('text-[17px] font-bold tracking-tight', light ? 'text-white' : 'text-ink')}>
            Money<span className="text-brand">Track</span>
          </p>
          <p className={cn('mt-1 text-[9px] font-semibold uppercase tracking-[0.18em]', light ? 'text-white/40' : 'text-muted/80')}>
            Personal finance
          </p>
        </div>
      )}
    </div>
  )
}
