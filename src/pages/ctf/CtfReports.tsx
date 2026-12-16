import { FileSpreadsheet, FileText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useCtfData } from '@/components/ctf/useCtfData'
import { StatCard, StatGrid } from '@/components/StatCard'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { PageHeader, Progress, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { buildReport, ctfReportPdf, ctfReportXlsx } from '@/lib/ctf/reports'
import { fmtNum, fmtPct } from '@/lib/scoring'
import { errMessage } from '@/lib/utils'

export default function CtfReports() {
  const { ctf, data } = useCtfData()
  const toast = useToast()
  const [busy, setBusy] = useState('')
  const r = useMemo(() => buildReport(data, ctf), [data, ctf])
  const s = r.summary

  async function run(kind: 'pdf' | 'xlsx') {
    setBusy(kind)
    try {
      await (kind === 'pdf' ? ctfReportPdf(data, ctf) : ctfReportXlsx(data, ctf))
    } catch (e) { toast('error', errMessage(e)) } finally { setBusy('') }
  }

  return (
    <>
      <PageHeader title="Laporan Cyber Drill" mascot="clipboard"
        description={ctf.state.status === 'ended' ? 'Laporan akhir — data final dan dibekukan.' : 'Pratinjau laporan. Data belum final karena drill belum berakhir.'}
        actions={<>          <Button variant="outline" size="sm" loading={busy === 'xlsx'} onClick={() => void run('xlsx')}><FileSpreadsheet className="h-4 w-4" />Excel</Button>
          <Button size="sm" loading={busy === 'pdf'} onClick={() => void run('pdf')}><FileText className="h-4 w-4" />PDF</Button></>} />
      <StatGrid>
        <StatCard label="Peserta" value={s.participants} /><StatCard label="Challenge terbit" value={s.challenges} />
        <StatCard label="Submission" value={s.submissions} sub={`${s.accepted} accepted · ${s.incorrect} incorrect · ${s.already} already solved`} />
        <StatCard label="Akurasi submit" value={fmtPct(s.accuracy)} />
      </StatGrid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader title="Performa tim" />
          <ul className="space-y-4 p-5">{r.teams.map((t) => (
            <li key={t.team.id}><div className="mb-1.5 flex justify-between text-sm"><span>{t.team.name}</span><span className="num text-xs text-muted-foreground">{fmtNum(t.points)}/{fmtNum(t.max)} · {fmtPct(t.pct)}</span></div><Progress value={t.pct} /></li>))}</ul></Card>
        <Card><CardHeader title="Analisis skenario" />
          <ul className="space-y-4 p-5">{r.scen.map((x) => (
            <li key={x.scenario.id}><div className="mb-1.5 flex justify-between text-sm"><span>{x.scenario.code} · {x.scenario.name}</span><span className="num text-xs text-muted-foreground">{fmtPct(x.progress)}</span></div><Progress value={x.progress} tone="success" /></li>))}</ul></Card>
        <Card className="lg:col-span-2"><CardHeader title="Skor individu" />
          <Table><thead><tr><Th>Rank</Th><Th>Peserta</Th><Th>Divisi</Th><Th right>Poin</Th><Th right>Persen</Th><Th right>Solved</Th></tr></thead>
            <tbody>{r.ranked.map((x) => (
              <tr key={x.participant.id} className="hover:bg-muted/40"><Td className="num font-semibold">{x.rank}</Td><Td>{x.participant.name}</Td><Td className="text-muted-foreground">{r.teamName(x.participant.team_id)}</Td>
                <Td right className="num">{fmtNum(x.points)}/{fmtNum(x.max)}</Td><Td right className="num">{fmtPct(x.pct)}</Td><Td right className="num">{x.solved}/{x.total}</Td></tr>))}</tbody></Table></Card>
      </div>
    </>
  )
}
