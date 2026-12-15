import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { backend } from '@/lib/backend'
import { resetLocalDemo } from '@/lib/backend/local'
import { TIE_BREAKER_LABEL, type Team, type TieBreaker } from '@/lib/types'
import { errMessage, newId } from '@/lib/utils'

const PALETTE = ['#4f8dff', '#a78bdb', '#e5a93d', '#4fb67f', '#d96c9a', '#59b3c4']

export default function SettingsPage() {
  const { data, mutate, mode } = useApp()
  const toast = useToast()
  const d = data!
  const [event, setEvent] = useState(d.settings.event_name)
  const [tb, setTb] = useState<TieBreaker>(d.settings.tie_breaker)
  const [savingCfg, setSavingCfg] = useState(false)
  const [team, setTeam] = useState<(Team & { isNew?: boolean }) | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [del, setDel] = useState<Team | null>(null)
  const [reset, setReset] = useState(false)

  async function saveCfg() {
    if (!event.trim()) return toast('error', 'Nama kegiatan wajib diisi.')
    setSavingCfg(true)
    try { await mutate(() => backend.saveSettings({ event_name: event.trim(), tie_breaker: tb })); toast('success', 'Pengaturan disimpan. Peringkat dihitung ulang.') }
    catch (e) { toast('error', errMessage(e)) } finally { setSavingCfg(false) }
  }

  async function saveTeam() {
    if (!team) return
    const e: Record<string, string> = {}
    const code = team.code.trim().toLowerCase()
    if (!team.name.trim()) e.name = 'Nama tim wajib diisi.'
    if (!/^[a-z0-9_-]{2,30}$/.test(code)) e.code = 'Kode 2–30 karakter: huruf kecil, angka, - atau _.'
    else if (d.teams.some((t) => t.id !== team.id && t.code === code)) e.code = 'Kode tim sudah digunakan.'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const { isNew, ...row } = team
      await mutate(() => backend.save('teams', { ...row, code, name: row.name.trim(), description: row.description.trim() }))
      toast('success', isNew ? 'Tim ditambahkan.' : 'Tim diperbarui.'); setTeam(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  async function removeTeam() {
    if (!del) return
    setSaving(true)
    try { await mutate(() => backend.remove('teams', del.id)); toast('success', 'Tim dihapus.'); setDel(null) }
    catch (err) { toast('error', errMessage(err)); setDel(null) } finally { setSaving(false) }
  }

  const members = (id: string) => d.participants.filter((p) => p.team_id === id).length

  return (
    <>
      <PageHeader title="Pengaturan" mascot="server" description="Konfigurasi kegiatan, aturan peringkat, dan tim." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Kegiatan & peringkat" />
          <CardBody className="space-y-4">
            <Field label="Nama kegiatan"><Input value={event} onChange={(e) => setEvent(e.target.value)} maxLength={80} /></Field>
            <Field label="Aturan tie-breaker" hint="Berlaku bila dua peserta memiliki total poin yang sama. Peserta yang tetap seri berbagi peringkat.">
              <Select value={tb} onChange={(e) => setTb(e.target.value as TieBreaker)}>
                {(Object.keys(TIE_BREAKER_LABEL) as TieBreaker[]).map((k) => <option key={k} value={k}>{TIE_BREAKER_LABEL[k]}</option>)}
              </Select>
            </Field>
            <Button loading={savingCfg} onClick={() => void saveCfg()} disabled={event.trim() === d.settings.event_name && tb === d.settings.tie_breaker}>Simpan pengaturan</Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Tim" description="Kategori tim peserta dan kerentanan."
            action={<Button size="sm" onClick={() => { setErrors({}); setTeam({ id: newId(), code: '', name: '', description: '', color: PALETTE[d.teams.length % PALETTE.length], isNew: true }) }}><Plus className="h-4 w-4" /> Tim</Button>} />
          {d.teams.length === 0 ? <EmptyState title="Belum ada tim" /> : (
            <ul className="divide-y">
              {d.teams.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="h-8 w-1 rounded" style={{ background: t.color }} />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{t.name}</div><div className="num text-xs text-muted-foreground">{t.code} · {members(t.id)} peserta</div></div>
                  <Button variant="ghost" size="icon" aria-label={`Edit ${t.name}`} onClick={() => { setErrors({}); setTeam({ ...t }) }}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Hapus ${t.name}`} onClick={() => setDel(t)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {mode === 'local' && (
          <Card className="lg:col-span-2">
            <CardHeader title="Data demo" description="Mode demo menyimpan data di browser ini (localStorage)." />
            <CardBody><Button variant="destructive" onClick={() => setReset(true)}><RotateCcw className="h-4 w-4" /> Reset ke data simulasi awal</Button></CardBody>
          </Card>
        )}
      </div>

      <Dialog open={!!team} onClose={() => setTeam(null)} title={team?.isNew ? 'Tambah tim' : 'Edit tim'}
        footer={<><Button variant="outline" onClick={() => setTeam(null)}>Batal</Button><Button loading={saving} onClick={() => void saveTeam()}>Simpan</Button></>}>
        {team && <div className="space-y-4">
          <Field label="Nama tim" error={errors.name}><Input value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} autoFocus /></Field>
          <Field label="Kode tim" error={errors.code} hint="Pengenal singkat, mis. pentest."><Input value={team.code} onChange={(e) => setTeam({ ...team, code: e.target.value })} /></Field>
          <Field label="Deskripsi"><Textarea value={team.description} onChange={(e) => setTeam({ ...team, description: e.target.value })} /></Field>
          <div><span className="text-xs font-medium text-muted-foreground">Warna</span>
            <div className="mt-1.5 flex gap-2">{PALETTE.map((c) => (
              <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={team.color === c} onClick={() => setTeam({ ...team, color: c })}
                className={`h-7 w-7 rounded-md border-2 ${team.color === c ? 'border-foreground' : 'border-transparent'}`} style={{ background: c }} />))}</div></div>
        </div>}
      </Dialog>

      <ConfirmDialog open={!!del} title="Hapus tim?" loading={saving} onClose={() => setDel(null)} onConfirm={() => void removeTeam()}
        message={<>Tim <b className="text-foreground">{del?.name}</b> akan dihapus. Tim yang masih memiliki peserta atau kerentanan tidak dapat dihapus.</>} />
      <ConfirmDialog open={reset} title="Reset data demo?" confirmLabel="Reset" onClose={() => setReset(false)}
        onConfirm={() => { resetLocalDemo(); window.location.href = '/' }}
        message="Semua perubahan pada mode demo akan hilang dan data simulasi awal dimuat ulang. Anda akan diminta login kembali." />
    </>
  )
}
