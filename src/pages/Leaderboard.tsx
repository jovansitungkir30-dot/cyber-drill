import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TeamFilter } from '@/components/TeamFilter'
import { TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, PageHeader, Progress, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { fmtNum, fmtPct, rankScores } from '@/lib/scoring'
import { TIE_BREAKER_LABEL } from '@/lib/types'
import { cn, errMessage } from '@/lib/utils'

const medal = ['text-warning', 'text-slate-300', 'text-amber-600']

export default function Leaderboard() {
  const { data, scores } = useApp()
  const toast = useToast()
  const [team, setTeam] = useState('all')
  const [busy, setBusy] = useState('')
  const d = data!

  // Peringkat dihitung ulang dalam konteks filter agar rank tim = urutan di dalam tim.
  const rows = useMemo(
    () => rankScores(team === 'all' ? scores : scores.filter((s) => s.participant.team_id === team), d.settings.tie_breaker),
    [scores, team, d.settings.tie_breaker],
  )
  const teamName = (id: string) => d.teams.find((t) => t.id === id)
  const label = team === 'all' ? 'Semua Tim' : teamName(team)?.name ?? ''

  async function run(kind: 'pdf' | 'xlsx') {
    setBusy(kind)
    try {
      const r = await import('@/lib/reports')
      if (kind === 'pdf') await r.leaderboardPdf(d, rows, label)
      else await r.leaderboardXlsx(d, rows, label)
    } catch (e) { toast('error', errMessage(e)) } finally { setBusy('') }
  }

  return (
    <>
      <PageHeader title="Leaderboard" mascot="badge" description={`Aturan seri: ${TIE_BREAKER_LABEL[d.settings.tie_breaker]}.`}
        actions={<>
          <Button variant="outline" size="sm" loading={busy === 'xlsx'} disabled={!rows.length} onClick={() => void run('xlsx')}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
          <Button variant="outline" size="sm" loading={busy === 'pdf'} disabled={!rows.length} onClick={() => void run('pdf')}><FileText className="h-4 w-4" /> PDF</Button>
        </>} />
      <div className="mb-4"><TeamFilter teams={d.teams} value={team} onChange={setTeam} /></div>
      <Card>
        {rows.length === 0 ? <EmptyState icon={<Download className="h-8 w-8" />} title="Belum ada peserta" description="Tambahkan peserta aktif pada halaman Peserta untuk mulai menilai." /> : (
          <Table>
            <thead><tr><Th className="w-16">Rank</Th><Th>Peserta</Th><Th>ID</Th><Th>Tim</Th><Th right>Poin</Th><Th className="min-w-40">Persentase</Th><Th right>Selesai</Th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const t = teamName(r.participant.team_id)
                return (
                  <tr key={r.participant.id} className="hover:bg-muted/40">
                    <Td><span className={cn('num text-base font-semibold', medal[r.rank - 1])}>{r.rank}</span></Td>
                    <Td><Link to={`/participants/${r.participant.id}`} className="font-medium hover:text-primary">{r.participant.name}</Link></Td>
                    <Td className="num text-muted-foreground">{r.participant.code}</Td>
                    <Td>{t && <TeamBadge name={t.name} color={t.color} />}</Td>
                    <Td right className="num font-semibold">{fmtNum(r.points)}<span className="font-normal text-muted-foreground"> / {fmtNum(r.max)}</span></Td>
                    <Td><div className="flex items-center gap-3"><Progress value={r.pct} className="w-24" /><span className="num w-16 text-xs">{fmtPct(r.pct)}</span></div></Td>
                    <Td right className="num">{r.completed}<span className="text-muted-foreground"> / {r.total}</span></Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  )
}
