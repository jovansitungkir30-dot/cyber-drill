import { Crown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useCtfData } from '@/components/ctf/useCtfData'
import { TeamBadge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState, PageHeader, Progress, Table, Td, Th } from '@/components/ui/misc'
import { rankCtf, type RankedCtfScore } from '@/lib/ctf/engine'
import { fmtNum, fmtPct } from '@/lib/scoring'
import { cn, fmtDateTime } from '@/lib/utils'

const initials = (n: string) => n.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

function Podium({ top }: { top: RankedCtfScore[] }) {
  // Urutan visual 2 – 1 – 3; tinggi balok menandai peringkat dan naik sekali saat halaman dibuka.
  const slots = [{ r: top[1], h: 96, n: 2, d: 150 }, { r: top[0], h: 132, n: 1, d: 0 }, { r: top[2], h: 68, n: 3, d: 300 }]
  return (
    <div className="mx-auto mb-8 grid max-w-3xl grid-cols-3 items-end gap-3 sm:gap-5" role="list" aria-label="Tiga besar">
      {slots.map(({ r, h, n, d }) => {
        return (
          <div key={n} role="listitem" className="flex min-w-0 flex-col items-center text-center">
            {r && <>
              <div className="relative mb-2">
                <div className={cn('flex items-center justify-center rounded-full border bg-muted font-semibold', n === 1 ? 'h-16 w-16 text-lg' : 'h-12 w-12 text-sm')} >{initials(r.participant.name)}</div>
                {n === 1 && <Crown className="absolute -top-4 left-1/2 h-5 w-5 -translate-x-1/2 text-warning" />}
              </div>
              <div className="w-full truncate text-sm font-semibold">{r.participant.name}</div>
              <div className="w-full truncate text-xs text-muted-foreground">{r.solved}/{r.total} challenge</div>
            </>}
            <div className="podium-rise mt-3 flex w-full flex-col items-center justify-center rounded-t-md border border-b-0 bg-card" style={{ height: h, animationDelay: `${d}ms` }}>
              {r ? <><span className="num text-xl font-semibold leading-none">{fmtNum(r.points)}</span><span className="mt-1 text-xs text-muted-foreground">poin</span></> : null}
              <span className={cn('num mt-2 text-xs font-medium', n === 1 ? 'text-warning' : 'text-muted-foreground')}>#{n}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function CtfLeaderboard() {
  const { ctf, data, ranked, scores, teamById } = useCtfData()
  const [tab, setTab] = useState('all')
  const rows = useMemo(() => (tab === 'all' ? ranked : rankCtf(scores.filter((s) => s.participant.team_id === tab))), [tab, ranked, scores])
  const tabs = [{ id: 'all', label: 'Overall' }, ...data.teams.map((t) => ({ id: t.id, label: t.name }))]

  return (
    <>
      <PageHeader title="Live Leaderboard" mascot="badge"
        description={ctf.state.status === 'ended' ? 'Leaderboard final — skor dibekukan.' : 'Diperbarui otomatis saat flag diterima.'} />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={cn('rounded-md border px-3 py-1.5 text-sm transition-colors hover:bg-muted', tab === t.id && 'border-primary/50 bg-primary/10 text-primary')}>{t.label}</button>
        ))}
      </div>

      {rows.length === 0 ? <Card><EmptyState title="Belum ada peserta" mascot="badge" /></Card> : <>
        {rows.some((r) => r.points > 0) && <Podium top={rows.slice(0, 3)} />}
        <Card>
          <Table>
            <thead><tr><Th className="w-16">Rank</Th><Th>Peserta</Th><Th>Divisi</Th><Th right>Poin</Th><Th className="min-w-44">Persentase</Th><Th right>Solved</Th><Th>Solve terakhir</Th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const t = teamById.get(r.participant.team_id)
                return (
                  <tr key={r.participant.id} className="transition-colors hover:bg-muted/40">
                    <Td><span className={cn('num text-base font-semibold', ['text-warning', 'text-slate-300', 'text-amber-600'][r.rank - 1])}>{r.rank}</span></Td>
                    <Td><div className="font-medium">{r.participant.name}</div><div className="num text-xs text-muted-foreground">{r.participant.code}</div></Td>
                    <Td>{t && <TeamBadge name={t.name} color={t.color} />}</Td>
                    <Td right className="num font-semibold">{fmtNum(r.points)}<span className="font-normal text-muted-foreground"> / {fmtNum(r.max)}</span>{r.bonus > 0 && <div className="text-xs font-normal text-success">termasuk +{fmtNum(r.bonus)} bonus temuan</div>}</Td>
                    <Td><div className="flex items-center gap-3"><Progress value={r.pct} tone={r.pct >= 100 ? 'success' : 'primary'} className="w-24" /><span className="num w-14 text-xs">{fmtPct(r.pct)}</span></div></Td>
                    <Td right className="num">{r.solved}<span className="text-muted-foreground"> / {r.total}</span></Td>
                    <Td className="num whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(r.lastSolveAt)}</Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </Card>
        <p className="mt-3 text-xs text-muted-foreground">Urutan: poin tertinggi, lalu solve terakhir yang paling awal. Persentase = poin ÷ total poin challenge terbit pada divisi peserta.</p>
      </>}
    </>
  )
}
