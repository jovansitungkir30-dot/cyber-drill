import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Panel statistik menyatu: sel-sel dipisah garis tipis, bukan kartu terpisah. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4', className)}>{children}</div>
}

export function StatCard({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="min-w-0 bg-card px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-muted-foreground/60">{icon}</span>
      </div>
      <div className="num mt-1.5 text-2xl font-semibold leading-none tracking-tight">{value}</div>
      {sub && <div className="mt-1.5 truncate text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
}
