import { CheckCircle2, CirclePause, CirclePlay, CircleSlash, Flag, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DIFFICULTY_LABEL, DRILL_LABEL, SUBMISSION_LABEL, type Difficulty, type DrillStatus, type SubmissionStatus } from '@/lib/ctf/types'
import { cn } from '@/lib/utils'

export const DIFF_STYLE: Record<Difficulty, string> = {
  easy: 'border-success/30 bg-success/10 text-success',
  medium: 'border-primary/30 bg-primary/10 text-primary',
  hard: 'border-warning/30 bg-warning/10 text-warning',
  critical: 'border-destructive/30 bg-destructive/10 text-destructive',
}
export const DIFF_COLOR: Record<Difficulty, string> = { easy: '#4fb67f', medium: '#4f8dff', hard: '#e5a93d', critical: '#e5584f' }

export const DifficultyBadge = ({ value }: { value: Difficulty }) => <Badge className={DIFF_STYLE[value]}>{DIFFICULTY_LABEL[value]}</Badge>

const SUB_STYLE: Record<SubmissionStatus, string> = {
  accepted: 'border-success/30 bg-success/15 text-success',
  incorrect: 'border-destructive/30 bg-destructive/15 text-destructive',
  already_solved: 'border-warning/30 bg-warning/15 text-warning',
  pending: 'border-primary/30 bg-primary/10 text-primary',
  rejected: 'border-destructive/30 bg-destructive/15 text-destructive',
}
const SUB_ICON = { accepted: CheckCircle2, incorrect: XCircle, already_solved: Flag, pending: Flag, rejected: XCircle }
export function SubmissionBadge({ status }: { status: SubmissionStatus }) {
  const Icon = SUB_ICON[status]
  return <Badge className={SUB_STYLE[status]}><Icon className="h-3 w-3" />{SUBMISSION_LABEL[status]}</Badge>
}

const DRILL_STYLE: Record<DrillStatus, string> = {
  not_started: 'border-input bg-muted text-muted-foreground',
  running: 'border-success/30 bg-success/10 text-success',
  paused: 'border-warning/30 bg-warning/10 text-warning',
  ended: 'border-destructive/30 bg-destructive/10 text-destructive',
}
const DRILL_ICON = { not_started: CircleSlash, running: CirclePlay, paused: CirclePause, ended: CircleSlash }
export function DrillBadge({ status, className }: { status: DrillStatus; className?: string }) {
  const Icon = DRILL_ICON[status]
  return (
    <Badge className={cn(DRILL_STYLE[status], className)}>
      {status === 'running' ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" /> : <Icon className="h-3 w-3" />}
      Drill: {DRILL_LABEL[status]}
    </Badge>
  )
}

/** Atribut cetak Recharts: warna seri konsisten di seluruh grafik CTF. */
export const SERIES = { total: '#8b8e94', accepted: '#4fb67f', incorrect: '#e5584f', solved: '#4fb67f', unsolved: '#3a3d43' }
