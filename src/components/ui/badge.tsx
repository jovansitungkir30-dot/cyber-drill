import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
import { PARTICIPANT_STATUS_LABEL, STATUS_LABEL, type EvalStatus, type ParticipantStatus } from '@/lib/types'

export const STATUS_STYLE: Record<EvalStatus, string> = {
  completed: 'bg-success/15 text-success border-success/30',
  in_progress: 'bg-warning/15 text-warning border-warning/30',
  failed: 'bg-destructive/15 text-destructive border-destructive/30',
  not_started: 'bg-muted text-muted-foreground border-input',
}
export const STATUS_DOT: Record<EvalStatus, string> = {
  completed: 'bg-success', in_progress: 'bg-warning', failed: 'bg-destructive', not_started: 'bg-muted-foreground/50',
}

export const Badge = ({ className, ...p }: HTMLAttributes<HTMLSpanElement>) => (
  <span className={cn('inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium', className)} {...p} />
)

export const StatusBadge = ({ status }: { status: EvalStatus }) => (
  <Badge className={STATUS_STYLE[status]}>
    <span className={cn('h-1.5 w-1.5 rounded-full', STATUS_DOT[status])} />
    {STATUS_LABEL[status]}
  </Badge>
)

export const ParticipantStatusBadge = ({ status }: { status: ParticipantStatus }) => (
  <Badge className={status === 'active' ? 'border-success/30 bg-success/15 text-success' : 'border-input bg-muted text-muted-foreground'}>
    {PARTICIPANT_STATUS_LABEL[status]}
  </Badge>
)

export const TeamBadge = ({ name, color }: { name: string; color: string }) => (
  <Badge className="border-input bg-transparent text-foreground">
    <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
    {name}
  </Badge>
)
