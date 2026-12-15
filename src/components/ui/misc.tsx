import { Inbox, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './button'
import { cn } from '@/lib/utils'

export function Progress({ value, className, tone = 'primary' }: { value: number; className?: string; tone?: 'primary' | 'success' | 'warning' | 'destructive' }) {
  const v = Math.max(0, Math.min(100, value))
  const color = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', destructive: 'bg-destructive' }[tone]
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-all duration-500', color)} style={{ width: `${v}%` }} />
    </div>
  )
}

export const Spinner = ({ label = 'Memuat data…' }: { label?: string }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" role="status">
    <Loader2 className="h-4 w-4 animate-spin" /> {label}
  </div>
)

export const mascotSrc = (name: string) => `/mascot/${name}.png`

export const EmptyState = ({ title, description, action, icon, mascot }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode; mascot?: string }) => (
  <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
    {mascot ? <img src={mascotSrc(mascot)} alt="" className="mb-1 h-28 w-auto select-none" loading="lazy" draggable={false} />
      : <div className="text-muted-foreground/60">{icon ?? <Inbox className="h-8 w-8" />}</div>}
    <p className="text-sm font-medium">{title}</p>
    {description && <p className="max-w-sm text-xs text-muted-foreground">{description}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
)

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="flex flex-col items-center gap-3 px-6 py-14 text-center" role="alert">
    <img src={mascotSrc('alarm')} alt="" className="h-28 w-auto select-none" draggable={false} />
    <p className="text-sm font-medium">Gagal memuat data</p>
    <p className="max-w-md text-xs text-muted-foreground">{message}</p>
    {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Coba lagi</Button>}
  </div>
)

export const PageHeader = ({ title, description, actions, mascot }: { title: string; description?: string; actions?: ReactNode; mascot?: string }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
    <div className="flex min-w-0 items-center gap-4">
      {mascot && <img src={mascotSrc(mascot)} alt="" className="hidden h-[104px] w-auto max-w-[150px] object-contain shrink-0 select-none sm:block" draggable={false} />}
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
)

export const Table = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('overflow-x-auto', className)}><table className="w-full text-sm">{children}</table></div>
)
export const Th = ({ children, className, right }: { children?: ReactNode; className?: string; right?: boolean }) => (
  <th className={cn('whitespace-nowrap border-b px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground', right ? 'text-right' : 'text-left', className)}>{children}</th>
)
export const Td = ({ children, className, right }: { children?: ReactNode; className?: string; right?: boolean }) => (
  <td className={cn('border-b border-border/60 px-4 py-3 align-middle', right && 'text-right', className)}>{children}</td>
)
