import type { Team } from '@/lib/types'
import { cn } from '@/lib/utils'

export function TeamFilter({ teams, value, onChange }: { teams: Team[]; value: string; onChange: (id: string) => void }) {
  const items = [{ id: 'all', name: 'Semua Tim' }, ...teams]
  return (
    <div className="inline-flex max-w-full flex-wrap gap-1 rounded-md border bg-card p-1" role="tablist">
      {items.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn('rounded px-3 py-1.5 text-sm transition-colors', value === t.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground')}>
          {t.name}
        </button>
      ))}
    </div>
  )
}
