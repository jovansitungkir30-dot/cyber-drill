import { Activity } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { fmtClock, useNow } from '@/components/ctf/useNow'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { teamStats } from '@/lib/ctf/engine'
import { DRILL_LABEL, type SubmissionStatus } from '@/lib/ctf/types'
import { fmtNum, fmtPct } from '@/lib/scoring'
import { cn, fmtRelative } from '@/lib/utils'

const VERB: Record<SubmissionStatus, string> = { accepted: 'menyelesaikan', incorrect: 'salah flag di', already_solved: 'mengirim ulang', pending: 'mengirim flag benar (menunggu GRC) di', rejected: 'ditolak GRC di' }
const DOT: Record<SubmissionStatus, string> = { accepted: 'bg-success', incorrect: 'bg-destructive', already_solved: 'bg-warning', pending: 'bg-primary', rejected: 'bg-destructive' }

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0 px-5 py-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="num mt-1 text-2xl font-semibold leading-none tracking-tight">{value}</div>
      {sub && <div className="mt-1.5 truncate text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
}

export default function CtfHome() {
  const { ctf, data, ranked, scores, myParticipantId, partById, chalById, teamById } = useCtfData()
  const now = useNow(1000)
  const me = ranked.find((r) => r.participant.id === myParticipantId)
  const ts = useMemo(() => teamStats(data.teams, scores, ctf.submissions, ctf.challenges), [data.teams, scores, ctf])
  const accepted = ctf.submissions.filter((s) => s.status === 'accepted').length
  const incorrect = ctf.submissions.filter((s) => s.status === 'incorrect').length
  const published = ctf.challenges.filter((c) => c.published)
  const recent = [...ctf.submissions].slice(-9).reverse()
  const { status, started_at, ended_at } = ctf.state
  const elapsed = started_at ? (ended_at ? Date.parse(ended_at) : now) - Date.parse(started_at) : 0
  const live = status === 'running'

  return (
    <>
      <PageHeader title="Beranda" mascot="hacker" description={data.settings.event_name} />

      {/* Papan utama: jam drill + angka kunci dalam satu panel */}
      <Card className="mb-6 overflow-hidden">
        <div className="grid divide-y lg:grid-cols-[minmax(240px,1.1fr)_repeat(3,1fr)] lg:divide-x lg:divide-y-0">
          <div className="relative px-5 py-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className={cn('h-2 w-2 rounded-full', live ? 'animate-pulse bg-success' : status === 'paused' ? 'bg-warning' : 'bg-muted-foreground/50')} />
              {started_at ? (status === 'ended' ? 'Durasi drill' : 'Berjalan sejak dimulai') : 'Drill belum dimulai'}
            </div>
            <div className="num mt-1 text-4xl font-semibold tracking-tight" aria-label="Waktu drill">{started_at ? fmtClock(elapsed) : '--:--:--'}</div>
            <div className="mt-1.5 text-xs text-muted-foreground">{DRILL_LABEL[status]}</div>
          </div>
          {me ? <>
            <Stat label="Skor tim Anda" value={<>{fmtNum(me.points)}<span className="text-base font-normal text-muted-foreground">/{fmtNum(me.max)}</span></>} sub={fmtPct(me.pct)} />
            <Stat label="Peringkat" value={`#${me.rank}`} sub={`dari ${ranked.length} peserta`} />
            <Stat label="Challenge selesai" value={`${me.solved}/${me.total}`} sub={`${me.incorrect} percobaan salah`} />
          </> : <>
            <Stat label="Peserta aktif" value={scores.length} sub={`${data.teams.length} divisi`} />
            <Stat label="Challenge terbit" value={published.length} sub={`${fmtNum(published.reduce((a, c) => a + c.points, 0))} poin total`} />
            <Stat label="Submission" value={ctf.submissions.length}
              sub={<><span className="text-success">{accepted} benar</span> · <span className="text-destructive">{incorrect} salah</span></>} />
          </>}
        </div>
      </Card>

      {/* Tiga jalur divisi */}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {ts.map((t) => {
          const members = ranked.filter((r) => r.participant.team_id === t.team.id)
          const lead = members[0]
          return (
            <Card key={t.team.id} className="relative overflow-hidden p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">{t.team.name}</h2>
                <span className="num text-xs text-muted-foreground">{t.solved}/{t.possible} solve</span>
              </div>
              <div className="num mt-3 text-3xl font-semibold leading-none">{fmtPct(t.pct)}</div>
              <div className="mt-1 text-xs text-muted-foreground">{fmtNum(t.points)} dari {fmtNum(t.max)} poin</div>
              {/* Satu batang per peserta: tinggi = persentase skor */}
              <div className="mt-4 flex h-14 items-end gap-1.5" role="img" aria-label={`Skor tiap peserta ${t.team.name}`}>
                {members.map((m) => (
                  <div key={m.participant.id} className="group relative flex-1" title={`${m.participant.name}: ${fmtPct(m.pct)}`}>
                    <div className="w-full rounded-t-sm transition-all duration-500" style={{ height: `${Math.max(6, m.pct * 0.56)}px`, background: "hsl(var(--primary))", opacity: m.pct === 0 ? 0.2 : 0.35 + m.pct / 200 }} />
                  </div>
                ))}
              </div>
              <div className="mt-3 truncate border-t pt-3 text-xs text-muted-foreground">
                {lead && lead.points > 0 ? <>Terdepan: <span className="font-medium text-foreground">{lead.participant.name}</span> ({fmtNum(lead.points)})</> : 'Belum ada skor'}
              </div>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Aktivitas langsung" action={<Link to="/ctf/submissions" className="text-xs text-primary hover:underline">Riwayat lengkap</Link>} />
          {recent.length === 0 ? <EmptyState title="Belum ada submission" description="Aktivitas muncul di sini saat tim mulai mengirim flag." icon={<Activity className="h-8 w-8" />} /> : (
            <ul className="divide-y">
              {recent.map((s, i) => {
                const p = partById.get(s.participant_id)
                const t = p && teamById.get(p.team_id)
                return (
                  <li key={s.id} className={cn('flex items-center gap-3 px-5 py-2.5 text-sm', i === 0 && 'feed-new')}>
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', DOT[s.status])} />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{p?.name ?? '—'}</span>{' '}
                      <span className="text-muted-foreground">{VERB[s.status]}</span>{' '}
                      <span>{chalById.get(s.challenge_id)?.title ?? '—'}</span>
                    </span>
                    {t && <span className="hidden h-2 w-2 shrink-0 rounded-sm sm:block" style={{ background: t.color }} title={t.name} />}
                    <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">{fmtRelative(s.at, now)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Lima teratas" action={<Link to="/ctf/leaderboard" className="text-xs text-primary hover:underline">Leaderboard</Link>} />
          {ranked.length === 0 ? <EmptyState title="Belum ada skor" /> : (
            <ol className="divide-y">
              {ranked.slice(0, 5).map((r) => (
                <li key={r.participant.id} className="flex items-center gap-3 px-5 py-3">
                  <span className={cn('num w-5 text-sm font-semibold', r.rank === 1 ? 'text-warning' : 'text-muted-foreground')}>{r.rank}</span>
                  <span className="h-2 w-2 rounded-full" style={{ background: teamById.get(r.participant.team_id)?.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{r.participant.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{teamById.get(r.participant.team_id)?.name}</div>
                  </div>
                  <span className="num text-sm font-semibold">{fmtNum(r.points)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  )
}
