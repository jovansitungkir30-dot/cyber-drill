import { CirclePause, CirclePlay, FileText, Flag, Square } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { PageHeader } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import type { DrillAction } from '@/lib/ctf/backend-types'
import { ctfBackend } from '@/lib/ctf'
import { DRILL_LABEL } from '@/lib/ctf/types'
import { cn, errMessage, fmtDateTime } from '@/lib/utils'

const MSG: Record<DrillAction, string> = { start: 'Drill dimulai.', pause: 'Drill dijeda.', resume: 'Drill dilanjutkan.', end: 'Drill diakhiri. Skor dibekukan.' }

export default function DrillControl() {
  const { ctf, mutateCtf, ranked } = useCtfData()
  const toast = useToast()
  const [busy, setBusy] = useState<DrillAction | null>(null)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const st = ctf.state.status

  async function run(a: DrillAction) {
    setBusy(a)
    try { await mutateCtf(() => ctfBackend.setDrill(a)); toast('success', MSG[a]); setConfirmEnd(false) }
    catch (e) { toast('error', errMessage(e)) } finally { setBusy(null) }
  }

  return (
    <>
      <PageHeader title="Kontrol Drill" mascot="cape" description="Mulai, jeda, dan akhiri drill. Aksi tercatat di Audit Log." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Kendali" description="Status berlaku untuk seluruh peserta secara langsung." />
          <CardBody className="space-y-4">
            <ol className="flex items-center gap-2 text-xs" aria-label="Tahap drill">
              {(['not_started', 'running', 'ended'] as const).map((k, i) => {
                const order = { not_started: 0, running: 1, paused: 1, ended: 2 }[st]
                const active = order === i, done = order > i
                return (
                  <li key={k} className="flex flex-1 items-center gap-2">
                    <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold', done && 'border-success bg-success/15 text-success', active && 'border-primary bg-primary/15 text-primary')}>{done ? '✓' : i + 1}</span>
                    <span className={cn(active ? 'font-medium text-foreground' : 'text-muted-foreground')}>{k === 'running' && st === 'paused' ? 'Dijeda' : DRILL_LABEL[k]}</span>
                    {i < 2 && <span className={cn('h-px flex-1', done ? 'bg-success/50' : 'bg-border')} />}
                  </li>
                )
              })}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button disabled={st !== 'not_started'} loading={busy === 'start'} onClick={() => void run('start')}><CirclePlay className="h-4 w-4" />Start Drill</Button>
              {st === 'paused'
                ? <Button variant="secondary" loading={busy === 'resume'} onClick={() => void run('resume')}><CirclePlay className="h-4 w-4" />Resume Drill</Button>
                : <Button variant="secondary" disabled={st !== 'running'} loading={busy === 'pause'} onClick={() => void run('pause')}><CirclePause className="h-4 w-4" />Pause Drill</Button>}
              <Button variant="destructive" disabled={st === 'not_started' || st === 'ended'} onClick={() => setConfirmEnd(true)}><Square className="h-4 w-4" />End Drill</Button>
            </div>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li><b className="text-foreground">Berjalan</b> — challenge terbit dapat dikerjakan dan flag diterima.</li>
              <li><b className="text-foreground">Dijeda</b> — submission ditolak sementara; skor tidak berubah.</li>
              <li><b className="text-foreground">Selesai</b> — submission ditutup permanen, skor dan challenge dibekukan, laporan akhir siap diekspor. Tidak dapat dibuka kembali.</li>
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Ringkasan waktu" />
          <CardBody className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Dimulai</span><span className="num">{fmtDateTime(ctf.state.started_at)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Berakhir</span><span className="num">{fmtDateTime(ctf.state.ended_at)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Total submission</span><span className="num">{ctf.submissions.length}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Challenge terbit</span><span className="num">{ctf.challenges.filter((c) => c.published).length} / {ctf.challenges.length}</span></div>
          </CardBody>
        </Card>

        {st === 'ended' && (
          <Card className="border-success/40 lg:col-span-2">
            <CardHeader title="Drill selesai — hasil final" />
            <CardBody className="flex flex-wrap items-center gap-4">
              <div className="min-w-0 flex-1 text-sm">
                {ranked[0] ? <>Juara 1: <b>{ranked[0].participant.name}</b> <span className="num text-muted-foreground">({ranked[0].points} poin)</span></> : 'Tidak ada peserta.'}
              </div>
              <Link to="/ctf/leaderboard"><Button variant="outline"><Flag className="h-4 w-4" />Leaderboard final</Button></Link>
              <Link to="/ctf/reports"><Button><FileText className="h-4 w-4" />Laporan akhir</Button></Link>
            </CardBody>
          </Card>
        )}
      </div>
      <ConfirmDialog open={confirmEnd} title="Akhiri drill?" confirmLabel="Akhiri drill" loading={busy === 'end'} onClose={() => setConfirmEnd(false)} onConfirm={() => void run('end')}
        message="Submission baru akan ditutup, skor dibekukan, dan challenge tidak dapat diubah lagi. Tindakan ini tidak dapat dibatalkan." />
    </>
  )
}
