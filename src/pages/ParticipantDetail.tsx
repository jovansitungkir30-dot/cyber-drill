import { ArrowLeft, ClipboardCheck, ExternalLink, FileText } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, ParticipantStatusBadge, StatusBadge, TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { EmptyState, Progress, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { describeAudit } from '@/lib/audit'
import { fmtNum, fmtPct, scoreParticipant } from '@/lib/scoring'
import { errMessage, fmtDateTime, isHttpUrl } from '@/lib/utils'

export default function ParticipantDetail() {
  const { id } = useParams()
  const { data, ranked, canManageTeam } = useApp()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const d = data!
  const p = d.participants.find((x) => x.id === id)

  if (!p) return <Card><EmptyState title="Peserta tidak ditemukan" action={<Link to="/participants"><Button variant="outline">Kembali</Button></Link>} /></Card>

  const s = scoreParticipant(p, d.vulnerabilities, d.evaluations)
  const team = d.teams.find((t) => t.id === p.team_id)
  const rank = ranked.find((r) => r.participant.id === p.id)
  const history = d.audit.filter((a) => a.entity === 'evaluations' && a.participant_id === p.id)

  async function report() {
    setBusy(true)
    try { await (await import('@/lib/reports')).participantPdf(d, s, rank?.rank ?? null, ranked.length) }
    catch (e) { toast('error', errMessage(e)) } finally { setBusy(false) }
  }

  return (
    <>
      <Link to="/participants" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Peserta</Link>

      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">{p.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="num text-sm text-muted-foreground">{p.code}</span>
              {team && <TeamBadge name={team.name} color={team.color} />}
              <ParticipantStatusBadge status={p.status} />
              {rank && <Badge className="border-primary/30 bg-primary/10 text-primary">Peringkat #{rank.rank} dari {ranked.length}</Badge>}
            </div>
          </div>
          <div className="flex gap-2">
            {p.status === 'active' && canManageTeam(p.team_id) && <Link to={`/scoring?participant=${p.id}`}><Button variant="outline" size="sm"><ClipboardCheck className="h-4 w-4" /> Nilai</Button></Link>}
            <Button variant="outline" size="sm" loading={busy} onClick={() => void report()}><FileText className="h-4 w-4" /> Laporan PDF</Button>
          </div>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
          <div>
            <div className="label-mono">Total skor</div>
            <div className="num text-4xl font-semibold text-primary">{fmtNum(s.points)}<span className="text-xl text-muted-foreground"> / {fmtNum(s.max)}</span></div>
          </div>
          <div>
            <div className="mb-2 flex justify-between text-sm"><span className="text-muted-foreground">Pencapaian</span><span className="num font-semibold">{fmtPct(s.pct)}</span></div>
            <Progress value={s.pct} className="h-2.5" />
            <div className="num mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <span className="text-success">● {s.completed} completed</span><span className="text-warning">● {s.inProgress} in progress</span>
              <span className="text-destructive">● {s.failed} failed</span><span>● {s.total - s.completed - s.inProgress - s.failed} not started</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader title="Hasil per kerentanan" />
          {s.rows.length === 0 ? <EmptyState title="Tidak ada kerentanan relevan" /> : (
            <Table>
              <thead><tr><Th>Kerentanan</Th><Th>Status</Th><Th className="min-w-36">Poin</Th><Th>Catatan</Th></tr></thead>
              <tbody>
                {s.rows.map((r) => (
                  <tr key={r.vulnerability.id}>
                    <Td><div className="font-medium">{r.vulnerability.name}</div><div className="num text-xs text-muted-foreground">{r.vulnerability.code}</div></Td>
                    <Td><StatusBadge status={r.status} /></Td>
                    <Td><div className="num mb-1 text-sm">{fmtNum(r.points)} <span className="text-muted-foreground">/ {fmtNum(r.max)}</span></div>
                      <Progress value={r.max ? (r.points / r.max) * 100 : 0} tone={r.status === 'completed' ? 'success' : 'primary'} /></Td>
                    <Td className="max-w-xs text-xs text-muted-foreground">
                      {r.evaluation?.notes || '—'}
                      {r.evaluation && isHttpUrl(r.evaluation.evidence_url) && <a href={r.evaluation.evidence_url} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 text-primary hover:underline">bukti <ExternalLink className="h-3 w-3" /></a>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Riwayat perubahan nilai" description="Dari audit log" />
          {history.length === 0 ? <EmptyState title="Belum ada riwayat" description="Perubahan nilai akan tercatat otomatis." /> : (
            <CardBody className="max-h-[480px] overflow-y-auto">
              <ol className="relative space-y-4 border-l pl-5">
                {history.map((a) => {
                  const v = describeAudit(a, d)
                  return (
                    <li key={a.id} className="relative">
                      <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-primary" />
                      <div className="num text-xs text-muted-foreground">{fmtDateTime(a.at)} · {a.actor_name || 'system'}</div>
                      <div className="mt-0.5 text-sm font-medium">{d.vulnerabilities.find((x) => x.id === a.vulnerability_id)?.name ?? 'Kerentanan (dihapus)'}</div>
                      <div className="num text-xs text-muted-foreground">{v.detail}</div>
                    </li>
                  )
                })}
              </ol>
            </CardBody>
          )}
        </Card>
      </div>
    </>
  )
}
