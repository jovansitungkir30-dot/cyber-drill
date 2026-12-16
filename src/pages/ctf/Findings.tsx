import { Bug, CheckCircle2, MessageSquareWarning, Plus, ShieldAlert, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { ctfBackend } from '@/lib/ctf'
import { validateLabTarget } from '@/lib/ctf/engine'
import {
  FINDING_KIND_LABEL, FINDING_STATUS_LABEL, SEVERITIES, SEVERITY_LABEL,
  type Finding, type FindingInput, type FindingSeverity, type FindingStatus,
} from '@/lib/ctf/types'
import { cn, errMessage, fmtDateTime } from '@/lib/utils'

const STATUS_STYLE: Record<FindingStatus, string> = {
  pending: 'border-primary/30 bg-primary/10 text-primary',
  need_info: 'border-warning/30 bg-warning/10 text-warning',
  accepted: 'border-success/30 bg-success/10 text-success',
  rejected: 'border-destructive/30 bg-destructive/10 text-destructive',
}
const SEV_STYLE: Record<FindingSeverity, string> = {
  low: 'border-success/30 bg-success/10 text-success', medium: 'border-primary/30 bg-primary/10 text-primary',
  high: 'border-warning/30 bg-warning/10 text-warning', critical: 'border-destructive/30 bg-destructive/10 text-destructive',
}
const StatusBadge = ({ s }: { s: FindingStatus }) => <Badge className={STATUS_STYLE[s]}>{FINDING_STATUS_LABEL[s]}</Badge>
const emptyInput: FindingInput = { kind: 'new_vuln', title: '', severity: 'medium', target: '', description: '', steps: '', impact: '' }

export default function Findings() {
  const { ctf, canReview, myParticipantId, partById, mutateCtf } = useCtfData()
  const toast = useToast()
  const [form, setForm] = useState<{ id?: string; v: FindingInput } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [review, setReview] = useState<Finding | null>(null)
  const [points, setPoints] = useState('20')
  const [note, setNote] = useState('')
  const [filter, setFilter] = useState<'all' | FindingStatus>(canReview ? 'pending' : 'all')
  const open = ctf.state.status === 'running'

  const mine = ctf.findings.filter((f) => canReview || f.participant_id === myParticipantId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const rows = mine.filter((f) => filter === 'all' || f.status === filter)
  const bonus = mine.filter((f) => f.status === 'accepted').reduce((a, f) => a + f.points, 0)
  const pendingCount = ctf.findings.filter((f) => f.status === 'pending').length

  function validate(v: FindingInput) {
    const e: Record<string, string> = {}
    if (v.title.trim().length < 5) e.title = 'Judul minimal 5 karakter.'
    if (!v.target.trim()) e.target = 'Target lab wajib diisi.'
    else { const t = validateLabTarget(v.target); if (t) e.target = t }
    if (v.description.trim().length < 20) e.description = 'Minimal 20 karakter.'
    if (v.steps.trim().length < 20) e.steps = 'Minimal 20 karakter agar GRC dapat mereproduksi.'
    if (!v.impact.trim()) e.impact = 'Dampak wajib diisi.'
    return e
  }
  async function submit() {
    if (!form) return
    const e = validate(form.v); setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      await mutateCtf(() => ctfBackend.submitFinding(form.v, form.id))
      toast('success', form.id ? 'Revisi diajukan ulang.' : 'Temuan diajukan. Menunggu verifikasi GRC.')
      setForm(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }
  async function decide(status: 'accepted' | 'rejected' | 'need_info') {
    if (!review) return
    setSaving(true)
    try {
      await mutateCtf(() => ctfBackend.reviewFinding(review.id, { status, points: status === 'accepted' ? Number(points) : 0, note }))
      toast('success', status === 'accepted' ? `Temuan diterima, +${points} poin bonus.` : status === 'rejected' ? 'Temuan ditolak.' : 'Info tambahan diminta.')
      setReview(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }
  const openReview = (f: Finding) => { setReview(f); setPoints(String(f.points || 20)); setNote(f.reviewer_note) }
  const set = <K extends keyof FindingInput>(k: K, val: FindingInput[K]) => setForm((s) => s && { ...s, v: { ...s.v, [k]: val } })

  return (
    <>
      <PageHeader title="Temuan Baru" mascot="hacker"
        description={canReview ? `Antrean verifikasi · ${pendingCount} menunggu` : `Ajukan zero-day atau kerentanan baru yang Anda temukan di lab · bonus diterima ${bonus} poin`}
        actions={!canReview && <Button onClick={() => { setErrors({}); setForm({ v: emptyInput }) }} disabled={!open}><Plus className="h-4 w-4" />Ajukan temuan</Button>} />

      {!canReview && !open && <p className="mb-4 flex items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-warning"><ShieldAlert className="h-4 w-4" />Pengajuan hanya dibuka saat drill berjalan.</p>}
      {!canReview && <p className="mb-4 text-sm text-muted-foreground">Hanya untuk target lab. Poin bonus ditetapkan GRC setelah temuan dapat direproduksi; detail temuan tidak terlihat oleh tim lain.</p>}

      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {(['all', 'pending', 'need_info', 'accepted', 'rejected'] as const).map((s) => (
          <button key={s} role="tab" aria-selected={filter === s} onClick={() => setFilter(s)}
            className={cn('rounded-md border px-3 py-1.5 text-sm hover:bg-muted', filter === s && 'border-primary/50 bg-primary/10 text-primary')}>
            {s === 'all' ? 'Semua' : FINDING_STATUS_LABEL[s]}
            <span className="num ml-2 text-xs text-muted-foreground">{s === 'all' ? mine.length : mine.filter((f) => f.status === s).length}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card><EmptyState title="Belum ada temuan" mascot="clipboard"
          description={canReview ? 'Tidak ada temuan pada status ini.' : 'Temukan kerentanan baru di lab, lalu ajukan lengkap dengan langkah reproduksi.'} /></Card>
      ) : (
        <div className="space-y-3">
          {rows.map((f) => (
            <Card key={f.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Bug className="h-4 w-4 text-muted-foreground" />
                    <h3 className="text-[15px] font-semibold">{f.title}</h3>
                    <Badge className={SEV_STYLE[f.severity]}>{SEVERITY_LABEL[f.severity]}</Badge>
                    <Badge className="border-input bg-muted text-muted-foreground">{FINDING_KIND_LABEL[f.kind]}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {canReview && <>{partById.get(f.participant_id)?.name ?? 'Peserta'} · </>}<span className="num">{f.target}</span> · {fmtDateTime(f.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {f.status === 'accepted' && <span className="num text-sm font-semibold text-success">+{f.points}</span>}
                  <StatusBadge s={f.status} />
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{f.description}</p>
              {f.reviewer_note && (
                <p className="mt-3 flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"><MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><span><b>Catatan verifikator:</b> {f.reviewer_note}</span></p>
              )}
              <div className="mt-3 flex gap-2">
                {canReview && <Button size="sm" variant={f.status === 'pending' ? 'default' : 'outline'} onClick={() => openReview(f)} disabled={ctf.state.status === 'ended'}>{f.status === 'pending' ? 'Verifikasi' : 'Tinjau ulang'}</Button>}
                {!canReview && f.status === 'need_info' && open && (
                  <Button size="sm" onClick={() => { setErrors({}); setForm({ id: f.id, v: { kind: f.kind, title: f.title, severity: f.severity, target: f.target, description: f.description, steps: f.steps, impact: f.impact } }) }}>Revisi & ajukan ulang</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!form} onClose={() => setForm(null)} wide title={form?.id ? 'Revisi temuan' : 'Ajukan temuan baru'}
        description="Hanya target lab (localhost, IP privat, atau domain .lab/.local/.internal/.test)."
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void submit()}>{form?.id ? 'Ajukan ulang' : 'Ajukan'}</Button></>}>
        {form && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Jenis"><Select value={form.v.kind} onChange={(e) => set('kind', e.target.value as FindingInput['kind'])}>
                <option value="new_vuln">Kerentanan baru</option><option value="zero_day">Zero-day</option></Select></Field>
              <Field label="Tingkat keparahan"><Select value={form.v.severity} onChange={(e) => set('severity', e.target.value as FindingSeverity)}>
                {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}</Select></Field>
            </div>
            <Field label="Judul temuan" error={errors.title}><Input value={form.v.title} maxLength={150} onChange={(e) => set('title', e.target.value)} autoFocus /></Field>
            <Field label="Target lab" error={errors.target} hint="Contoh: reports.lab.local atau 10.10.0.12"><Input value={form.v.target} onChange={(e) => set('target', e.target.value)} /></Field>
            <Field label="Deskripsi" error={errors.description}><Textarea rows={3} value={form.v.description} onChange={(e) => set('description', e.target.value)} /></Field>
            <Field label="Langkah reproduksi / PoC" error={errors.steps}><Textarea rows={4} value={form.v.steps} onChange={(e) => set('steps', e.target.value)} /></Field>
            <Field label="Dampak" error={errors.impact}><Textarea rows={2} value={form.v.impact} onChange={(e) => set('impact', e.target.value)} /></Field>
          </div>
        )}
      </Dialog>

      <Dialog open={!!review} onClose={() => setReview(null)} wide title="Verifikasi temuan" description={review ? `${partById.get(review.participant_id)?.name ?? ''} · ${review.target}` : ''}
        footer={<>
          <Button variant="outline" onClick={() => setReview(null)}>Tutup</Button>
          <Button variant="outline" loading={saving} onClick={() => void decide('need_info')}>Minta info</Button>
          <Button variant="destructive" loading={saving} onClick={() => void decide('rejected')}><XCircle className="h-4 w-4" />Tolak</Button>
          <Button loading={saving} onClick={() => void decide('accepted')}><CheckCircle2 className="h-4 w-4" />Terima</Button>
        </>}>
        {review && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2"><Badge className={SEV_STYLE[review.severity]}>{SEVERITY_LABEL[review.severity]}</Badge><Badge className="border-input bg-muted text-muted-foreground">{FINDING_KIND_LABEL[review.kind]}</Badge><StatusBadge s={review.status} /></div>
            <h3 className="text-base font-semibold">{review.title}</h3>
            {([['Deskripsi', review.description], ['Langkah reproduksi', review.steps], ['Dampak', review.impact]] as const).map(([k, v]) => (
              <div key={k}><div className="label-mono mb-1">{k}</div><p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3">{v}</p></div>
            ))}
            <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
              <Field label="Poin bonus (jika diterima)"><Input type="number" min={1} max={1000} value={points} onChange={(e) => setPoints(e.target.value)} /></Field>
              <Field label="Catatan verifikator" hint="Wajib saat menolak / meminta info."><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            </div>
          </div>
        )}
      </Dialog>
    </>
  )
}
