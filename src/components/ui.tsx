import type { ReactNode } from 'react'
import { cn } from '../lib/utils'

const tones = {
  neutral: 'bg-base-700 text-slate-300 ring-base-600',
  info: 'bg-accent-500/10 text-accent-300 ring-accent-500/30',
  success: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30',
  warning: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
  danger: 'bg-red-500/10 text-red-300 ring-red-500/30',
} as const

export type Tone = keyof typeof tones

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'rounded-xl border border-base-700 bg-base-850 p-5 shadow-sm transition-colors',
        onClick && 'cursor-pointer hover:border-accent-500/50',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function StatCard({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <Card className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</span>
      <span className={cn('text-2xl font-semibold text-slate-100', tone)}>{value}</span>
      {sub && <span className="text-xs text-slate-500">{sub}</span>}
    </Card>
  )
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-base-700 bg-base-900/50 p-10 text-center">
      <p className="text-sm font-medium text-slate-400">{title}</p>
      {hint && <p className="max-w-md text-xs text-slate-600">{hint}</p>}
    </div>
  )
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
      {message}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-lg font-semibold text-slate-100">{children}</h2>
      {action}
    </div>
  )
}

export function ProgressBar({ pct, tone = 'accent' }: { pct: number; tone?: 'accent' | 'ok' | 'err' }) {
  const bg = tone === 'ok' ? 'bg-emerald-400' : tone === 'err' ? 'bg-red-400' : 'bg-accent-400'
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-base-700">
      <div className={cn('h-full rounded-full transition-all duration-500', bg)} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}
