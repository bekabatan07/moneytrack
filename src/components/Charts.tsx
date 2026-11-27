import { useMemo, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { cn, formatCompact } from '../lib/utils'

interface TooltipPayloadItem {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string
  payload?: Record<string, unknown>
}

function ChartTooltip({
  active,
  payload,
  label,
  fmt,
  labelFormatter,
}: {
  active?: boolean
  payload?: TooltipPayloadItem[]
  label?: string | number
  fmt: (value: number) => string
  labelFormatter?: (label: string | number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-lift">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {labelFormatter && label !== undefined ? labelFormatter(label) : label}
      </p>
      <div className="space-y-1">
        {payload.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <span className="num font-semibold text-ink">{fmt(Number(item.value ?? 0))}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <span className="size-2 rounded-full" style={{ backgroundColor: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  )
}

export interface MonthPoint {
  key: string
  label: string
  income: number
  expense: number
  net: number
}

export function CashflowChart({
  data,
  fmt,
  labels,
  height = 280,
}: {
  data: MonthPoint[]
  fmt: (v: number) => string
  labels: { income: string; expense: string }
  height?: number
}) {
  const hasData = data.some((d) => d.income > 0 || d.expense > 0)
  return (
    <div className="relative w-full" style={{ height }}>
      {!hasData && (
        <div className="absolute inset-0 z-10 grid place-items-center text-xs text-muted">—</div>
      )}
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 4, left: -18, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="4 6" vertical={false} strokeOpacity={0.7} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} dy={8} />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => formatCompact(v)}
            width={54}
          />
          <Tooltip
            cursor={{ fill: 'rgb(var(--muted) / 0.06)', radius: 8 }}
            content={<ChartTooltip fmt={fmt} />}
          />
          <Bar dataKey="income" name={labels.income} fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={26} />
          <Bar dataKey="expense" name={labels.expense} fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function TrendChart({
  data,
  fmt,
  labels,
  height = 300,
}: {
  data: MonthPoint[]
  fmt: (v: number) => string
  labels: { income: string; expense: string }
  height?: number
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 6" vertical={false} strokeOpacity={0.7} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} dy={8} />
          <YAxis axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCompact(v)} width={54} />
          <Tooltip content={<ChartTooltip fmt={fmt} />} />
          <Area
            type="monotone"
            dataKey="income"
            name={labels.income}
            stroke="#10B981"
            strokeWidth={2.5}
            fill="url(#incomeGradient)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
          />
          <Area
            type="monotone"
            dataKey="expense"
            name={labels.expense}
            stroke="#94A3B8"
            strokeWidth={2.5}
            fill="url(#expenseGradient)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryDonut({
  data,
  fmt,
  total,
  centerLabel,
  height = 220,
}: {
  data: { name: string; value: number; color: string }[]
  fmt: (v: number) => string
  total: number
  centerLabel: string
  height?: number
}) {
  return (
    <div className="relative w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="64%"
            outerRadius="88%"
            paddingAngle={2.5}
            stroke="none"
            startAngle={90}
            endAngle={-270}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0]
              return (
                <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-lift">
                  <p className="text-[11px] text-muted">{p.name}</p>
                  <p className="num text-sm font-semibold text-ink">{fmt(Number(p.value ?? 0))}</p>
                </div>
              )
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{centerLabel}</span>
        <span className="num mt-0.5 text-lg font-bold text-ink">{fmt(total)}</span>
      </div>
    </div>
  )
}

export function DailyBars({
  data,
  fmt,
  height = 260,
  color = '#10B981',
}: {
  data: { label: string; value: number }[]
  fmt: (v: number) => string
  height?: number
  color?: string
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 6" vertical={false} strokeOpacity={0.7} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} dy={8} interval="preserveStartEnd" />
          <YAxis axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCompact(v)} width={54} />
          <Tooltip cursor={{ fill: 'rgb(var(--muted) / 0.06)', radius: 8 }} content={<ChartTooltip fmt={fmt} />} />
          <Bar dataKey="value" name="" fill={color} radius={[5, 5, 0, 0]} maxBarSize={30} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryBars({
  data,
  fmt,
  height = 280,
}: {
  data: { name: string; value: number; color: string }[]
  fmt: (v: number) => string
  height?: number
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 6" horizontal={false} strokeOpacity={0.7} />
          <XAxis type="number" axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCompact(v)} />
          <YAxis
            type="category"
            dataKey="name"
            axisLine={false}
            tickLine={false}
            width={100}
            tick={{ fontSize: 11 }}
          />
          <Tooltip cursor={{ fill: 'rgb(var(--muted) / 0.06)' }} content={<ChartTooltip fmt={fmt} />} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={18}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function MiniSparkline({
  data,
  color = '#10B981',
}: {
  data: { value: number }[]
  color?: string
}) {
  return (
    <div className="h-9 w-20">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.8}
            fill={`url(#spark-${color.replace('#', '')})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ChartFrame({
  children,
  className,
  legend,
}: {
  children: ReactNode
  className?: string
  legend?: ReactNode
}) {
  return (
    <div className={cn('mt-4', className)}>
      {children}
      {legend && <div className="mt-3 flex justify-center">{legend}</div>}
    </div>
  )
}

export { Legend, Line }
