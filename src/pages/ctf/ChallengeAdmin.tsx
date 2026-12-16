import { KeyRound, Pencil, Plus, ShieldAlert, Trash2, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { NavLink, useParams } from 'react-router-dom'
import { DifficultyBadge } from '@/components/ctf/ui'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form'
import { EmptyState, PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { ctfBackend } from '@/lib/ctf'
import { isValidAnswer, validateLabTarget } from '@/lib/ctf/engine'
import {
  ATTACHMENT_LABEL, CATEGORIES, DIFFICULTIES, DIFFICULTY_LABEL, SKILLS, type Attachment, type AttachmentKind, type Challenge, type ChallengeInput, type Difficulty,
} from '@/lib/ctf/types'
import { cn, errMessage, newId } from '@/lib/utils'

interface Draft extends ChallengeInput { isNew: boolean; hintsText: string }

const blank = (team_id: string, code: string): Draft => ({
  id: newId(), code: '', title: '', team_id, category: CATEGORIES[code][0], skill: SKILLS[code][0], difficulty: 'easy', points: 10,
  description: '', hints: [], target: '', attachments: [], scenario_id: null, published: false, flag: '', isNew: true, hintsText: '',
})

export default function ChallengeAdmin() {
  const { ctf, data, stats, mutateCtf } = useCtfData()
  const toast = useToast()
  const { division } = useParams()
  const team = data.teams.find((t) => t.code === division) ?? data.teams[0]
  const ended = ctf.state.status === 'ended'
  const [form, setForm] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [del, setDel] = useState<Challenge | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const rows = ctf.challenges.filter((c) => c.team_id === team.id)
  const published = rows.filter((c) => c.published)
  const totalPts = published.reduce((a, c) => a + c.points, 0)

  const open = (c?: Challenge) => {
    setErrors({})
    setForm(c ? { ...c, flag: '', isNew: false, hintsText: c.hints.join('\n') } : blank(team.id, team.code))
  }

  async function save() {
    if (!form) return
    const e: Record<string, string> = {}
    if (!form.title.trim()) e.title = 'Nama wajib diisi.'
    if (!form.code.trim()) e.code = 'Kode wajib diisi.'
    if (!Number.isInteger(form.points) || form.points < 1 || form.points > 1000) e.points = 'Bilangan bulat 1–1000.'
    const t = validateLabTarget(form.target); if (t) e.target = t
    if (form.isNew && !form.flag) e.flag = 'Jawaban wajib diisi.'
    else if (form.flag && !isValidAnswer(form.flag)) e.flag = 'Jawaban 1–200 karakter.'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const { isNew, hintsText, ...input } = form
      input.hints = hintsText.split('\n').map((h) => h.trim()).filter(Boolean)
      if (!input.flag) delete input.flag
      await mutateCtf(() => ctfBackend.saveChallenge(input, isNew))
      toast('success', isNew ? 'Challenge dibuat.' : 'Challenge disimpan.')
      setForm(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  async function togglePublish(c: Challenge) {
    try {
      await mutateCtf(() => ctfBackend.saveChallenge({ ...c, published: !c.published }, false))
      toast('success', c.published ? 'Challenge di-unpublish.' : 'Challenge diterbitkan.')
    } catch (err) { toast('error', errMessage(err)) }
  }

  const setAtt = (i: number, patch: Partial<Attachment>) => form && setForm({ ...form, attachments: form.attachments.map((a, j) => (j === i ? { ...a, ...patch } : a)) })
  async function onFile(f: File | undefined) {
    if (!f || !form) return
    if (f.size > 100_000) { toast('error', 'Berkas teks maksimal 100 KB. Untuk PCAP/gambar gunakan tautan.'); return }
    const content = await f.text()
    if (content.includes('\u0000')) { toast('error', 'Hanya berkas teks yang dapat diunggah langsung. Gunakan tautan untuk berkas biner.'); return }
    setForm({ ...form, attachments: [...form.attachments, { name: f.name, kind: 'log', content }] })
  }

  return (
    <>
      <PageHeader title="Challenge Management" mascot="clipboard" description="Buat, ubah, terbitkan, dan atur poin serta flag per divisi."
        actions={<><Button onClick={() => open()} disabled={ended}><Plus className="h-4 w-4" />Challenge baru</Button></>} />
      {ended && <p className="mb-4 flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"><ShieldAlert className="h-4 w-4" />Drill berakhir — skor dibekukan, challenge tidak dapat diubah.</p>}

      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {data.teams.map((t) => (
          <NavLink key={t.id} to={`/ctf/manage/${t.code}`} role="tab"
            className={({ isActive }) => cn('flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted', (isActive || t.id === team.id && !division) && 'border-primary/50 bg-primary/10 text-primary')}>
            <span className="h-2 w-2 rounded-sm" style={{ background: t.color }} />{t.name}
            <span className="num text-xs text-muted-foreground">{ctf.challenges.filter((c) => c.team_id === t.id).length}</span>
          </NavLink>
        ))}
      </div>
      <p className="mb-3 text-xs text-muted-foreground">Total poin tersedia divisi ini (hanya challenge terbit): <b className="num text-foreground">{totalPts}</b> · {published.length}/{rows.length} terbit</p>

      <Card>
        {rows.length === 0 ? <EmptyState title={`Belum ada challenge ${team.name}`} description="Buat challenge pertama untuk divisi ini." mascot="clipboard" /> : (
          <Table>
            <thead><tr><Th>Challenge</Th><Th>Kategori</Th><Th>Level</Th><Th right>Poin</Th><Th right>Solved</Th><Th>Terbit</Th><Th right>Aksi</Th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-muted/40">
                  <Td><div className="font-medium">{c.title}</div><div className="num text-xs text-muted-foreground">{c.code}{c.scenario_id && ` · ${ctf.scenarios.find((s) => s.id === c.scenario_id)?.code}`}</div></Td>
                  <Td className="text-muted-foreground">{c.category}</Td>
                  <Td><DifficultyBadge value={c.difficulty} /></Td>
                  <Td right className="num font-semibold">{c.points}</Td>
                  <Td right className="num">{stats.find((s) => s.challenge.id === c.id)?.solvers ?? 0}</Td>
                  <Td><Switch checked={c.published} onChange={() => void togglePublish(c)} label={`Terbitkan ${c.title}`} /></Td>
                  <Td right>
                    <Button variant="ghost" size="icon" disabled={ended} aria-label={`Edit ${c.title}`} onClick={() => open(c)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" disabled={ended} aria-label={`Hapus ${c.title}`} onClick={() => setDel(c)}><Trash2 className="h-4 w-4" /></Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Dialog open={!!form} wide onClose={() => setForm(null)} title={form?.isNew ? 'Challenge baru' : 'Edit challenge'} description={team.name}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Kode" error={errors.code}><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="PT-RCE-02" /></Field>
              <Field label="Nama challenge" error={errors.title} className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Kategori"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES[team.code].map((c) => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Indikator radar"><Select value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })}>{SKILLS[team.code].map((c) => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Tingkat kesulitan"><Select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}>{DIFFICULTIES.map((d) => <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>)}</Select></Field>
              <Field label="Poin" error={errors.points}><Input type="number" min={1} max={1000} value={form.points} onChange={(e) => setForm({ ...form, points: Number(e.target.value) })} /></Field>
            </div>
            {!form.isNew && <p className="-mt-2 text-xs text-muted-foreground">Mengubah poin langsung memengaruhi total skor semua peserta yang sudah menyelesaikan challenge ini dan tercatat di Audit Log.</p>}
            <Field label="Deskripsi skenario"><Textarea className="min-h-[110px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label="Target simulasi (host lab)" error={errors.target} hint="Hanya localhost, IP privat, atau domain .lab/.local/.internal/.test. Kosongkan untuk challenge analisis dokumen/log.">
              <Input className="num" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="http://app.lab.local:8080" /></Field>
            <Field label="Petunjuk (satu per baris)"><Textarea value={form.hintsText} onChange={(e) => setForm({ ...form, hintsText: e.target.value })} /></Field>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Lampiran (log, PCAP, alert, screenshot, report, IOC)</legend>
              {form.attachments.map((a, i) => (
                <div key={i} className="space-y-2 rounded-md border p-3">
                  <div className="flex gap-2">
                    <Input value={a.name} onChange={(e) => setAtt(i, { name: e.target.value })} aria-label="Nama lampiran" />
                    <div className="w-48 shrink-0"><Select value={a.kind} onChange={(e) => setAtt(i, { kind: e.target.value as AttachmentKind })} aria-label="Jenis lampiran">
                      {Object.entries(ATTACHMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
                    <Button variant="ghost" size="icon" aria-label="Hapus lampiran" onClick={() => setForm({ ...form, attachments: form.attachments.filter((_, j) => j !== i) })}><X className="h-4 w-4" /></Button>
                  </div>
                  {a.content !== undefined
                    ? <Textarea className="num min-h-[90px] text-xs" value={a.content} onChange={(e) => setAtt(i, { content: e.target.value })} aria-label="Isi lampiran" />
                    : <Input className="num" placeholder="https://… (tautan berkas di penyimpanan lab)" value={a.url ?? ''} onChange={(e) => setAtt(i, { url: e.target.value })} aria-label="Tautan lampiran" />}
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setForm({ ...form, attachments: [...form.attachments, { name: 'artifact.txt', kind: 'log', content: '' }] })}><Plus className="h-3.5 w-3.5" />Teks</Button>
                <Button size="sm" variant="outline" onClick={() => setForm({ ...form, attachments: [...form.attachments, { name: 'berkas', kind: 'pcap', url: '' }] })}><Plus className="h-3.5 w-3.5" />Tautan</Button>
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-3.5 w-3.5" />Unggah teks</Button>
                <input ref={fileRef} type="file" hidden accept=".txt,.log,.csv,.json,.md" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
              </div>
            </fieldset>

            <Field label={form.isNew ? 'Jawaban' : 'Jawaban baru (kosongkan untuk mempertahankan)'} error={errors.flag}
              hint="Teks bebas, mis. 10.10.10.10 atau 22,80. Huruf besar/kecil dan spasi berlebih diabaikan. Disimpan sebagai hash dan tidak dapat dilihat kembali. Tulis format jawaban di deskripsi soal.">
              <div className="relative"><KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="num pl-9" value={form.flag ?? ''} onChange={(e) => setForm({ ...form, flag: e.target.value })} autoComplete="off" spellCheck={false} placeholder={form.isNew ? 'Jawaban benar' : '•••••• (tidak berubah)'} /></div>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Skenario terkait"><Select value={form.scenario_id ?? ''} onChange={(e) => setForm({ ...form, scenario_id: e.target.value || null })}>
                <option value="">— tanpa skenario —</option>{ctf.scenarios.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</Select></Field>
              <div className="flex items-end gap-3 pb-1.5">
                <Switch checked={form.published} onChange={(v) => setForm({ ...form, published: v })} label="Terbitkan" />
                <span className="text-sm">Terbitkan ke peserta</span>
                {!form.published && <Badge className="border-warning/30 bg-warning/10 text-warning">Draft</Badge>}
              </div>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog open={!!del} title="Hapus challenge?" loading={saving} onClose={() => setDel(null)}
        message={<>Challenge <b className="text-foreground">{del?.title}</b> beserta seluruh riwayat submission-nya akan dihapus permanen. Skor peserta akan berubah. Gunakan Unpublish jika hanya ingin menyembunyikan.</>}
        onConfirm={async () => {
          if (!del) return
          setSaving(true)
          try { await mutateCtf(() => ctfBackend.deleteChallenge(del.id)); toast('success', 'Challenge dihapus.'); setDel(null) }
          catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
        }} />
    </>
  )
}
