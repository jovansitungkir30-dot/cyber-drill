import { CheckCircle2, Download, Eye, EyeOff, Flag, Lightbulb, Lock, Paperclip, Search, Server, Users, XCircle } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { DIFF_COLOR, DifficultyBadge, SubmissionBadge } from '@/components/ctf/ui'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Badge, TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/form'
import { EmptyState, PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { ctfBackend } from '@/lib/ctf'
import { ATTACHMENT_LABEL, DIFFICULTIES, DIFFICULTY_LABEL, DRILL_LABEL, type Challenge, type SubmitResult } from '@/lib/ctf/types'
import { cn, errMessage, fmtDateTime } from '@/lib/utils'

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type Outcome = { kind: SubmitResult['status'] | 'error'; text: string }

function ChallengeDialog({ ch, onClose }: { ch: Challenge; onClose: () => void }) {
  const { ctf, stats, mySolved, myParticipantId, mutateCtf, teamById, isAdmin } = useCtfData()
  const toast = useToast()
  const [flag, setFlag] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [shown, setShown] = useState(0)
  const solved = mySolved.has(ch.id)
  const canSubmit = !!myParticipantId || isAdmin
  const open = ctf.state.status === 'running'
  const st = stats.find((s) => s.challenge.id === ch.id)
  const team = teamById.get(ch.team_id)
  const scenario = ctf.scenarios.find((s) => s.id === ch.scenario_id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!flag.trim()) return
    setBusy(true); setOutcome(null)
    try {
      if (isAdmin) {
        // Mode verifikator: hanya mengecek kebenaran flag, tidak dicatat dan tanpa poin.
        const ok = await ctfBackend.verifyFlag(ch.id, flag)
        setOutcome({ kind: ok ? 'accepted' : 'incorrect', text: ok ? 'Flag BENAR (verifikasi — tidak dicatat, tanpa poin).' : 'Flag SALAH (verifikasi — tidak dicatat).' })
        return
      }
      const r = await mutateCtf(() => ctfBackend.submitFlag(ch.id, flag, note))
      setOutcome({ kind: r.status, text: r.message })
      toast(r.status === 'incorrect' ? 'error' : 'success', r.status === 'accepted' ? `Accepted · +${r.points} poin` : r.status === 'pending' ? 'Flag benar · menunggu persetujuan GRC' : r.status === 'incorrect' ? 'Incorrect Flag' : 'Already Solved')
      if (r.status !== 'incorrect') { setFlag(''); setNote('') }
    } catch (err) {
      setOutcome({ kind: 'error', text: errMessage(err) })
    } finally { setBusy(false) }
  }

  const tone = outcome?.kind === 'accepted' ? 'border-success/40 bg-success/10 text-success'
    : outcome?.kind === 'pending' ? 'border-primary/40 bg-primary/10 text-primary'
    : outcome?.kind === 'already_solved' ? 'border-warning/40 bg-warning/10 text-warning' : 'border-destructive/40 bg-destructive/10 text-destructive'

  return (
    <Dialog open onClose={onClose} wide title={ch.title} description={`${ch.code} · ${ch.category}`}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <DifficultyBadge value={ch.difficulty} />
          <Badge className="border-input bg-muted num">{ch.points} poin</Badge>
          {team && <TeamBadge name={team.name} color={team.color} />}
          {scenario && <Badge className="border-primary/30 bg-primary/10 text-primary">{scenario.code}</Badge>}
          {solved && <Badge className="border-success/30 bg-success/15 text-success"><CheckCircle2 className="h-3 w-3" />Solved</Badge>}
          <span className="num ml-auto flex items-center gap-1 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />{st?.solvers ?? 0}/{st?.eligible ?? 0} selesai</span>
        </div>

        <p className="whitespace-pre-wrap text-sm leading-relaxed">{ch.description}</p>

        {ch.target && (
          <div className="rounded-md border bg-background/60 px-3 py-2.5">
            <div className="label-mono mb-1 flex items-center gap-1.5"><Server className="h-3.5 w-3.5" />Target simulasi · lab terisolasi</div>
            <code className="num select-all text-sm text-primary">{ch.target}</code>
            <p className="mt-1 text-xs text-muted-foreground">Hanya uji target ini. Dilarang menyerang sistem di luar lab.</p>
          </div>
        )}

        {ch.attachments.length > 0 && (
          <div>
            <div className="label-mono mb-2 flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" />Lampiran</div>
            <ul className="space-y-1.5">
              {ch.attachments.map((a, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="min-w-0 truncate"><span className="font-medium">{a.name}</span> <span className="text-xs text-muted-foreground">· {ATTACHMENT_LABEL[a.kind]}</span></span>
                  {a.content !== undefined ? <Button size="sm" variant="outline" onClick={() => download(a.name, a.content!)}><Download className="h-3.5 w-3.5" />Unduh</Button>
                    : a.url ? <a className="text-xs text-primary hover:underline" href={a.url} target="_blank" rel="noopener noreferrer">Buka</a> : null}
                </li>
              ))}
            </ul>
            {ch.attachments.some((a) => a.content) && (
              <details className="mt-2 rounded-md border bg-background/60 text-xs">
                <summary className="cursor-pointer px-3 py-2 text-muted-foreground">Pratinjau lampiran teks</summary>
                {ch.attachments.filter((a) => a.content).map((a, i) => (
                  <pre key={i} className="num max-h-56 overflow-auto whitespace-pre-wrap border-t px-3 py-2 text-[11px] leading-relaxed">{`# ${a.name}\n${a.content}`}</pre>
                ))}
              </details>
            )}
          </div>
        )}

        {ch.hints.length > 0 && (
          <div>
            <div className="label-mono mb-2 flex items-center gap-1.5"><Lightbulb className="h-3.5 w-3.5" />Petunjuk ({shown}/{ch.hints.length})</div>
            <ol className="space-y-1.5">
              {ch.hints.slice(0, shown).map((h, i) => <li key={i} className="rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm">{i + 1}. {h}</li>)}
            </ol>
            {shown < ch.hints.length && <Button size="sm" variant="outline" className="mt-2" onClick={() => setShown(shown + 1)}><Eye className="h-3.5 w-3.5" />Tampilkan petunjuk {shown + 1}</Button>}
            {shown > 0 && <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShown(0)}><EyeOff className="h-3.5 w-3.5" />Sembunyikan</Button>}
          </div>
        )}

        <form onSubmit={(e) => void submit(e)} className="space-y-2.5 border-t pt-4">
          <label className="label-mono block" htmlFor="flag-input">{isAdmin ? 'Verifikasi jawaban (admin)' : 'Submit jawaban'}</label>
          <div className="flex gap-2">
            <Input id="flag-input" className="num flex-1" placeholder="Ketik jawaban Anda…" value={flag} onChange={(e) => setFlag(e.target.value)}
              autoComplete="off" spellCheck={false} disabled={!canSubmit || (!open && !isAdmin) || busy} maxLength={200} />
            <Button type="submit" loading={busy} disabled={!canSubmit || (!open && !isAdmin) || !flag.trim()}><Flag className="h-4 w-4" />{isAdmin ? 'Verifikasi' : 'Submit'}</Button>
          </div>
          {!isAdmin && <textarea className="min-h-[64px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" placeholder="Catatan penyelesaian untuk GRC (opsional): bagaimana Anda menemukan jawabannya"
            value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} disabled={!canSubmit || !open || busy} aria-label="Catatan penyelesaian" />}
          {isAdmin && <p className="text-xs text-muted-foreground">Anda verifikator: dapat memeriksa kebenaran flag tanpa memengaruhi skor. Submission resmi hanya dari akun tim.</p>}
          {canSubmit && !isAdmin && !open && <p className="flex items-center gap-1.5 text-xs text-warning"><Lock className="h-3.5 w-3.5" />Submission ditutup — drill {DRILL_LABEL[ctf.state.status].toLowerCase()}.</p>}
          {solved && !outcome && <p className="text-xs text-muted-foreground">Sudah Anda selesaikan. Submit ulang dicatat sebagai Already Solved tanpa poin tambahan.</p>}
          {outcome && (
            <div role="status" className={cn('flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium', tone)}>
              {outcome.kind === 'accepted' ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{outcome.text}
            </div>
          )}
        </form>
      </div>
    </Dialog>
  )
}

export default function Challenges() {
  const { division: div } = useParams()
  const { data: d0 } = useCtfData()
  if (!d0.teams.some((t) => t.code === div)) return <Navigate to="/ctf" replace />
  return <TeamSubmit key={div} />
}

const ARENA_NAME: Record<string, string> = { pentest: 'Pentest Arena', monitoring: 'SOC Arena', grc: 'GRC Arena' }

function TeamSubmit() {
  const { ctf, stats, mySolved, myParticipantId, partById, data, isAdmin, chalById } = useCtfData()
  const { division } = useParams()
  const team0 = data.teams.find((t) => t.code === division)!
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [state, setState] = useState<'all' | 'solved' | 'unsolved'>('all')
  const [openId, setOpenId] = useState<string | null>(null)

  const myTeam = team0?.id
  const team = 'all'
  const visible = useMemo(() => ctf.challenges.filter((c) => (isAdmin || c.published) && (!myTeam || c.team_id === myTeam)), [ctf.challenges, myTeam, isAdmin])
  const cats = useMemo(() => [...new Set(visible.filter((c) => team === 'all' || c.team_id === team).map((c) => c.category))], [visible, team])
  const rows = visible.filter((c) => {
    const s = q.trim().toLowerCase()
    return (!s || `${c.title} ${c.code} ${c.category}`.toLowerCase().includes(s))
      && (team === 'all' || c.team_id === team) && (cat === 'all' || c.category === cat)
      && (state === 'all' || (state === 'solved') === mySolved.has(c.id))
  })
  const recent = isAdmin ? [...ctf.submissions].reverse().filter((x) => chalById.get(x.challenge_id)?.team_id === team0.id).slice(0, 10) : []
  const opened = ctf.challenges.find((c) => c.id === openId)
  const solvedPts = visible.filter((c) => mySolved.has(c.id) && c.published).reduce((a, c) => a + c.points, 0)
  const totalPts = visible.filter((c) => c.published).reduce((a, c) => a + c.points, 0)

  return (
    <>
      <PageHeader title={ARENA_NAME[team0.code] ?? `${team0.name} Arena`} mascot="hacker"
        description={myParticipantId ? `${solvedPts}/${totalPts} poin diraih` : `Mode verifikator · ${totalPts} poin tersedia`} />
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Cari challenge…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari challenge" />
        </div>
        <div className="w-full sm:w-48"><Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter kategori">
          <option value="all">Semua kategori</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</Select></div>
        {myParticipantId && <div className="w-full sm:w-40"><Select value={state} onChange={(e) => setState(e.target.value as typeof state)} aria-label="Filter status">
          <option value="all">Semua status</option><option value="unsolved">Belum selesai</option><option value="solved">Selesai</option></Select></div>}
      </div>

      {rows.length === 0 ? <Card><EmptyState title="Tidak ada challenge" description={visible.length ? 'Ubah kata kunci atau filter.' : 'Belum ada challenge yang diterbitkan untuk divisi ini.'} mascot="clipboard" /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const st = stats.find((s) => s.challenge.id === c.id)
            const done = mySolved.has(c.id)
            return (
              <button key={c.id} onClick={() => setOpenId(c.id)}
                className={cn('group relative flex flex-col gap-3 overflow-hidden rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  done && 'border-success/40 bg-success/[0.04]')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs text-muted-foreground">{c.category}</div>
                    <h3 className="mt-0.5 text-[15px] font-semibold leading-snug group-hover:text-primary">{c.title}</h3>
                  </div>
                  <div className="shrink-0 text-right leading-none">
                    <div className="num text-xl font-semibold">{c.points}</div>
                    <div className="mt-1 text-[11px] text-muted-foreground">poin</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="flex items-center gap-1.5" title={`Level ${DIFFICULTY_LABEL[c.difficulty]}`} aria-label={`Level ${DIFFICULTY_LABEL[c.difficulty]}`}>
                    {DIFFICULTIES.map((d, i) => <span key={d} className="h-1.5 w-3.5 rounded-full" style={{ background: i <= DIFFICULTIES.indexOf(c.difficulty) ? DIFF_COLOR[c.difficulty] : 'hsl(var(--muted))' }} />)}
                    <span className="ml-1 font-medium" style={{ color: DIFF_COLOR[c.difficulty] }}>{DIFFICULTY_LABEL[c.difficulty]}</span>
                  </span>
                  {!c.published && <Badge className="border-warning/30 bg-warning/10 text-warning">Draft</Badge>}
                  <span className="num ml-auto text-muted-foreground">{c.code}</span>
                </div>
                <div className="mt-auto space-y-1.5 border-t pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1 text-muted-foreground"><Users className="h-3.5 w-3.5" />{st?.solvers ?? 0} dari {st?.eligible ?? 0} selesai</span>
                    {done ? <span className="flex items-center gap-1 font-medium text-success"><CheckCircle2 className="h-3.5 w-3.5" />Selesai</span>
                      : myParticipantId && <span className="text-muted-foreground">Belum selesai</span>}
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${st?.rate ?? 0}%` }} /></div>
                </div>
              </button>
            )
          })}
        </div>
      )}
      {myParticipantId && ctf.state.status === 'not_started' && <p className="mt-4 text-center text-xs text-muted-foreground">Drill belum dimulai — challenge terbuka untuk dibaca, tetapi submission baru dibuka saat drill berjalan.</p>}
      {isAdmin && (
        <Card className="mt-6">
          <div className="border-b px-5 py-3 text-sm font-semibold">Submission terbaru tim ini</div>
          {recent.length === 0 ? <EmptyState title="Belum ada submission" /> : (
            <Table><thead><tr><Th>Waktu</Th><Th>Peserta</Th><Th>Challenge</Th><Th>Hasil</Th></tr></thead>
              <tbody>{recent.map((x) => (
                <tr key={x.id}><Td className="num text-xs text-muted-foreground">{fmtDateTime(x.at)}</Td><Td>{partById.get(x.participant_id)?.name}</Td>
                  <Td>{chalById.get(x.challenge_id)?.title}</Td><Td><SubmissionBadge status={x.status} /></Td></tr>))}</tbody></Table>
          )}
        </Card>
      )}
      {opened && <ChallengeDialog ch={opened} onClose={() => setOpenId(null)} />}
    </>
  )
}
