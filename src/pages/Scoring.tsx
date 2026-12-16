import { ExternalLink, RotateCcw, Save, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TeamBadge, STATUS_STYLE } from '@/components/ui/badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/form'
import { EmptyState, PageHeader, Progress } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { TeamFilter } from '@/components/TeamFilter'
import { useApp } from '@/context/AppContext'
import { backend } from '@/lib/backend'
import { effectivePoints, fmtNum, fmtPct, isRelevant, percentage, round2, scoreParticipant } from '@/lib/scoring'
import { STATUS_LABEL, type EvalStatus, type Evaluation, type Vulnerability } from '@/lib/types'
import { cn, errMessage, isHttpUrl } from '@/lib/utils'

interface Draft { status: EvalStatus; points: number; notes: string; evidence_url: string }
const STATUSES: EvalStatus[] = ['not_started', 'in_progress', 'completed', 'failed']

const fromEval = (v: Vulnerability, e?: Evaluation | null): Draft => ({
  status: e?.status ?? 'not_started',
  points: e ? effectivePoints(v, e.status, e.points) : 0,
  notes: e?.notes ?? '', evidence_url: e?.evidence_url ?? '',
})
const same = (a: Draft, b: Draft) => a.status === b.status && a.points === b.points && a.notes.trim() === b.notes.trim() && a.evidence_url.trim() === b.evidence_url.trim()

export default function Scoring() {
  const { data, myParticipants, mutate, isAdmin } = useApp()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const d = data!
  const [team, setTeam] = useState('all')
  const [q, setQ] = useState('')

  const pool = useMemo(() => myParticipants.filter((p) => p.status === 'active').sort((a, b) => a.code.localeCompare(b.code)), [myParticipants])
  const list = pool.filter((p) => (team === 'all' || p.team_id === team) && (!q.trim() || `${p.name} ${p.code}`.toLowerCase().includes(q.trim().toLowerCase())))
  const teams = d.teams.filter((t) => pool.some((p) => p.team_id === t.id))
  const selectedId = params.get('participant')
  const participant = pool.find((p) => p.id === selectedId) ?? null

  const vulns = useMemo(() => (participant ? d.vulnerabilities.filter((v) => isRelevant(v, participant)).sort((a, b) => a.code.localeCompare(b.code)) : []), [participant, d.vulnerabilities])
  const stored = useMemo(() => {
    const m = new Map<string, Draft>()
    for (const v of vulns) m.set(v.id, fromEval(v, d.evaluations.find((e) => e.participant_id === participant?.id && e.vulnerability_id === v.id)))
    return m
  }, [vulns, d.evaluations, participant])

  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState<string | null>(null)

  // Reset draft saat berpindah peserta atau data tersimpan berubah (setelah simpan).
  useEffect(() => { setDrafts(Object.fromEntries([...stored].map(([k, v]) => [k, { ...v }]))) }, [stored])

  const dirtyIds = vulns.filter((v) => drafts[v.id] && !same(drafts[v.id], stored.get(v.id)!)).map((v) => v.id)
  const invalid = (v: Vulnerability) => {
    const x = drafts[v.id]
    if (!x) return ''
    if (x.evidence_url.trim() && !isHttpUrl(x.evidence_url.trim())) return 'Bukti harus berupa URL http(s) yang valid.'
    if (x.notes.length > 2000) return 'Catatan maksimal 2.000 karakter.'
    if (v.scoring_mode === 'partial' && (x.points < 0 || x.points > v.max_points)) return `Poin harus 0–${fmtNum(v.max_points)}.`
    return ''
  }
  const hasError = vulns.some((v) => invalid(v))

  // Pratinjau skor langsung dari draft memakai fungsi inti yang sama dengan server.
  const preview = useMemo(() => {
    if (!participant) return null
    const evals: Evaluation[] = vulns.flatMap((v) => {
      const x = drafts[v.id]
      return x ? [{ id: v.id, participant_id: participant.id, vulnerability_id: v.id, status: x.status, points: x.points, notes: '', evidence_url: '', evaluator_id: null, completed_at: null, updated_at: '' }] : []
    })
    return scoreParticipant(participant, d.vulnerabilities, evals)
  }, [participant, vulns, drafts, d.vulnerabilities])

  function select(id: string) {
    if (id === selectedId) return
    if (dirtyIds.length) setPending(id)
    else setParams({ participant: id })
  }

  function patch(v: Vulnerability, next: Partial<Draft>) {
    setDrafts((s) => {
      const cur = s[v.id]
      const m = { ...cur, ...next }
      if (next.status && next.status !== cur.status) {
        if (v.scoring_mode === 'binary' || next.status === 'not_started' || next.status === 'failed') m.points = effectivePoints(v, next.status, 0)
        else if (next.status === 'completed') m.points = v.max_points
      }
      return { ...s, [v.id]: m }
    })
  }

  async function save() {
    if (!participant || hasError) return
    setSaving(true)
    try {
      const items = dirtyIds.map((id) => {
        const x = drafts[id]
        return { participant_id: participant.id, vulnerability_id: id, status: x.status, points: x.points, notes: x.notes, evidence_url: x.evidence_url }
      })
      await mutate(() => backend.saveEvaluations(items))
      toast('success', `${items.length} penilaian untuk ${participant.name} disimpan. Skor & leaderboard diperbarui.`)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  if (pool.length === 0) return (
    <>
      <PageHeader title="Penilaian" />
      <Card><EmptyState title="Tidak ada peserta untuk dinilai" description={isAdmin ? 'Tambahkan peserta aktif pada halaman Peserta.' : 'Anda belum ditugaskan ke tim mana pun, atau belum ada peserta aktif. Hubungi administrator.'} /></Card>
    </>
  )

  return (
    <>
      <PageHeader title="Penilaian" mascot="clipboard" description="Pilih peserta, tetapkan status tiap kerentanan, lalu simpan. Skor dihitung otomatis." />
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          {teams.length > 1 && <TeamFilter teams={teams} value={team} onChange={setTeam} />}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Cari peserta…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari peserta" />
          </div>
          <Card className="max-h-[320px] overflow-y-auto lg:max-h-[calc(100vh-14rem)]">
            {list.length === 0 ? <EmptyState title="Tidak ada hasil" /> : (
              <ul className="divide-y">
                {list.map((p) => {
                  const s = scoreParticipant(p, d.vulnerabilities, d.evaluations)
                  const t = d.teams.find((x) => x.id === p.team_id)
                  return (
                    <li key={p.id}>
                      <button onClick={() => select(p.id)} aria-current={p.id === selectedId}
                        className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/50', p.id === selectedId && 'bg-primary/10')}>
                        <span className="h-2 w-2 rounded-full" style={{ background: t?.color }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                          <span className="num text-xs text-muted-foreground">{p.code}</span>
                        </span>
                        <span className="num text-xs">{fmtNum(s.points)}/{fmtNum(s.max)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </aside>

        <section className="min-w-0">
          {!participant || !preview ? (
            <Card><EmptyState mascot="cape" title="Pilih peserta" description="Pilih peserta dari daftar untuk mulai menilai." /></Card>
          ) : (
            <div className="space-y-4">
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Link to={`/participants/${participant.id}`} className="text-lg font-semibold hover:text-primary">{participant.name}</Link>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="num text-xs text-muted-foreground">{participant.code}</span>
                      {(() => { const t = d.teams.find((x) => x.id === participant.team_id); return t && <TeamBadge name={t.name} color={t.color} /> })()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-3xl font-semibold text-primary">{fmtNum(preview.points)}<span className="text-lg text-muted-foreground"> / {fmtNum(preview.max)}</span></div>
                    <div className="num text-sm text-muted-foreground">{fmtPct(percentage(preview.points, preview.max))} · {preview.completed}/{preview.total} selesai</div>
                  </div>
                </div>
                <Progress value={preview.pct} className="mt-4" />
                {dirtyIds.length > 0 && <p className="mt-2 text-xs text-warning">Pratinjau — {dirtyIds.length} perubahan belum disimpan.</p>}
              </Card>

              {vulns.length === 0 ? <Card><EmptyState title="Tidak ada kerentanan relevan" description="Belum ada kerentanan aktif untuk tim peserta ini." /></Card> : vulns.map((v) => {
                const x = drafts[v.id]
                if (!x) return null
                const dirty = dirtyIds.includes(v.id)
                const err = invalid(v)
                const partialEditable = v.scoring_mode === 'partial' && (x.status === 'completed' || x.status === 'in_progress')
                return (
                  <Card key={v.id} className={cn('p-5', dirty && 'border-primary/40')}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold">{v.name} {dirty && <span className="ml-1 align-middle text-[10px] font-normal uppercase tracking-wider text-primary">● diubah</span>}</h3>
                        <p className="num mt-0.5 text-xs text-muted-foreground">{v.code} · maks {fmtNum(v.max_points)} poin · {v.scoring_mode === 'binary' ? 'berhasil/gagal' : 'parsial'}</p>
                      </div>
                      <Badge className={STATUS_STYLE[x.status]}>{fmtNum(x.points)} / {fmtNum(v.max_points)} poin</Badge>
                    </div>
                    {(v.description || v.criteria) && (
                      <p className="mt-2 text-xs text-muted-foreground">{v.description} {v.criteria && <><span className="text-foreground/70">Kriteria:</span> {v.criteria}</>}</p>
                    )}

                    <div className="mt-4 grid grid-cols-2 gap-1 rounded-md border bg-background/50 p-1 sm:grid-cols-4" role="radiogroup" aria-label={`Status ${v.name}`}>
                      {STATUSES.map((s) => (
                        <button key={s} role="radio" aria-checked={x.status === s} onClick={() => patch(v, { status: s })}
                          className={cn('rounded px-2 py-1.5 text-sm transition-colors', x.status === s ? cn('border font-medium', STATUS_STYLE[s]) : 'border border-transparent text-muted-foreground hover:text-foreground')}>
                          {STATUS_LABEL[s]}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 grid gap-4 sm:grid-cols-[140px_1fr]">
                      {v.scoring_mode === 'partial' && (
                        <Field label="Poin" hint={`0 – ${fmtNum(v.max_points)}`}>
                          <Input type="number" min={0} max={v.max_points} step="0.5" disabled={!partialEditable} value={x.points}
                            onChange={(e) => patch(v, { points: round2(Number(e.target.value)) })} />
                        </Field>
                      )}
                      <Field label="Bukti (URL)" className={v.scoring_mode === 'partial' ? '' : 'sm:col-span-2'}>
                        <div className="flex gap-2">
                          <Input value={x.evidence_url} placeholder="https://… (screenshot, log, laporan)" onChange={(e) => patch(v, { evidence_url: e.target.value })} />
                          {isHttpUrl(x.evidence_url.trim()) && <a href={x.evidence_url.trim()} target="_blank" rel="noopener noreferrer" aria-label="Buka bukti"><Button variant="outline" size="icon"><ExternalLink className="h-4 w-4" /></Button></a>}
                        </div>
                      </Field>
                      <Field label="Catatan evaluator" className="sm:col-span-2">
                        <Textarea value={x.notes} maxLength={2000} placeholder="Catatan penilaian, alasan, atau ringkasan temuan…" onChange={(e) => patch(v, { notes: e.target.value })} />
                      </Field>
                    </div>
                    {err && <p className="mt-2 text-xs text-destructive" role="alert">{err}</p>}
                  </Card>
                )
              })}

              <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur lg:mx-0 lg:rounded-lg lg:border">
                <span className="text-sm text-muted-foreground">{dirtyIds.length ? `${dirtyIds.length} perubahan belum disimpan` : 'Tidak ada perubahan'}</span>
                <div className="flex gap-2">
                  <Button variant="outline" disabled={!dirtyIds.length || saving} onClick={() => setDrafts(Object.fromEntries([...stored].map(([k, v]) => [k, { ...v }])))}><RotateCcw className="h-4 w-4" /> Reset</Button>
                  <Button loading={saving} disabled={!dirtyIds.length || hasError} onClick={() => void save()}><Save className="h-4 w-4" /> Simpan penilaian</Button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog open={!!pending} title="Buang perubahan?" confirmLabel="Buang & pindah"
        message="Ada perubahan penilaian yang belum disimpan. Berpindah peserta akan membuangnya."
        onClose={() => setPending(null)} onConfirm={() => { if (pending) setParams({ participant: pending }); setPending(null) }} />
    </>
  )
}
