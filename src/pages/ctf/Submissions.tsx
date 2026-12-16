import { Check, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { SubmissionBadge } from '@/components/ctf/ui'
import { useCtfData } from '@/components/ctf/useCtfData'
import { TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/form'
import { EmptyState, PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { ctfBackend } from '@/lib/ctf'
import { SUBMISSION_LABEL, type SubmissionStatus } from '@/lib/ctf/types'
import { errMessage, fmtDateTime } from '@/lib/utils'

const PAGE = 100

export default function Submissions() {
  const { ctf, data, myParticipantId: myPid, canReview, partById, chalById, teamById, mutateCtf } = useCtfData()
  // Reviewer (GRC/admin) melihat semua submission; akun tim hanya miliknya sendiri.
  const myParticipantId = canReview ? null : myPid
  const toast = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [status, setStatus] = useState<'all' | SubmissionStatus>(canReview ? 'pending' : 'all')
  const [team, setTeam] = useState('all')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return [...ctf.submissions].reverse().filter((x) => {
      const p = partById.get(x.participant_id), c = chalById.get(x.challenge_id)
      return (!myParticipantId || x.participant_id === myParticipantId)
        && (status === 'all' || x.status === status) && (team === 'all' || p?.team_id === team)
        && (!s || `${p?.name} ${p?.code} ${c?.title} ${c?.code}`.toLowerCase().includes(s))
    })
  }, [ctf.submissions, myParticipantId, status, team, q, partById, chalById])

  const pendingCount = ctf.submissions.filter((s) => s.status === 'pending').length
  async function decide(id: string, approve: boolean) {
    setBusyId(id)
    try {
      await mutateCtf(() => ctfBackend.reviewSubmission(id, approve))
      toast('success', approve ? 'Submission disetujui, poin dihitung.' : 'Submission ditolak.')
    } catch (err) { toast('error', errMessage(err)) } finally { setBusyId(null) }
  }

  return (
    <>
      <PageHeader title={canReview ? 'Persetujuan Submission' : 'Submission History'} mascot="monitor"
        description={canReview ? `Flag benar dari Pentest & SOC menunggu persetujuan GRC · ${pendingCount} menunggu` : myParticipantId ? 'Seluruh percobaan flag Anda. Flag yang benar berstatus Menunggu GRC sampai disetujui.' : 'Setiap percobaan flag tercatat: waktu, peserta, challenge, dan hasil. Isi flag tidak disimpan.'} />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="w-full sm:w-72" placeholder="Cari peserta atau challenge…" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} aria-label="Cari submission" />
        <div className="w-full sm:w-44"><Select value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setLimit(PAGE) }} aria-label="Filter status">
          <option value="all">Semua status</option>{Object.entries(SUBMISSION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
        {!myParticipantId && <div className="w-full sm:w-48"><Select value={team} onChange={(e) => { setTeam(e.target.value); setLimit(PAGE) }} aria-label="Filter divisi">
          <option value="all">Semua divisi</option>{data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></div>}
      </div>
      <Card>
        {rows.length === 0 ? <EmptyState title="Belum ada submission" description="Percobaan flag akan muncul di sini." mascot="monitor" /> : (<>
          <Table>
            <thead><tr><Th>Waktu</Th>{!myParticipantId && <><Th>Peserta</Th><Th>Divisi</Th></>}<Th>Challenge</Th><Th>Hasil</Th>{canReview && <><Th>Jawaban peserta</Th><Th>Aksi</Th></>}</tr></thead>
            <tbody>
              {rows.slice(0, limit).map((s) => {
                const p = partById.get(s.participant_id), c = chalById.get(s.challenge_id), t = p && teamById.get(p.team_id)
                return (
                  <tr key={s.id} className="hover:bg-muted/40">
                    <Td className="num whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(s.at)}</Td>
                    {!myParticipantId && <><Td className="font-medium">{p?.name ?? '—'}</Td><Td>{t && <TeamBadge name={t.name} color={t.color} />}</Td></>}
                    <Td><span className="font-medium">{c?.title ?? '—'}</span> <span className="num text-xs text-muted-foreground">{c?.code}</span></Td>
                    <Td><SubmissionBadge status={s.status} /></Td>
                    {canReview && <Td className="max-w-[360px]">{s.answer ? (<>
                      <code className="num break-all rounded bg-muted px-1.5 py-0.5 text-xs">{s.answer}</code>
                      {s.note && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{s.note}</p>}
                    </>) : <span className="text-xs text-muted-foreground">—</span>}</Td>}
                    {canReview && <Td>{s.status === 'pending' && (
                      <div className="flex gap-2">
                        <Button size="sm" loading={busyId === s.id} disabled={ctf.state.status === 'ended'} onClick={() => void decide(s.id, true)}><Check className="h-4 w-4" />Setujui</Button>
                        <Button size="sm" variant="outline" disabled={busyId === s.id || ctf.state.status === 'ended'} onClick={() => void decide(s.id, false)}><X className="h-4 w-4" />Tolak</Button>
                      </div>)}</Td>}
                  </tr>
                )
              })}
            </tbody>
          </Table>
          {rows.length > limit && <div className="border-t p-3 text-center"><Button variant="ghost" size="sm" onClick={() => setLimit(limit + PAGE)}>Tampilkan lebih banyak ({rows.length - limit})</Button></div>}
        </>)}
      </Card>
    </>
  )
}
