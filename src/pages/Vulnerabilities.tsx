import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form'
import { EmptyState, PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { backend } from '@/lib/backend'
import { fmtNum, round2 } from '@/lib/scoring'
import type { ScoringMode, Vulnerability } from '@/lib/types'
import { errMessage, newId } from '@/lib/utils'

type Draft = Omit<Vulnerability, 'id' | 'max_points'> & { id?: string; max_points: string }

export default function Vulnerabilities() {
  const { data, isAdmin, mutate } = useApp()
  const toast = useToast()
  const d = data!
  const [form, setForm] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [del, setDel] = useState<Vulnerability | null>(null)

  const total = d.vulnerabilities.filter((v) => v.active).reduce((s, v) => s + v.max_points, 0)
  const nextCode = () => {
    let n = d.vulnerabilities.length + 1
    while (d.vulnerabilities.some((v) => v.code.toLowerCase() === `vuln-${n}`)) n++
    return `VULN-${n}`
  }

  function open(v?: Vulnerability) {
    setErrors({})
    setForm(v ? { ...v, max_points: String(v.max_points) }
      : { code: nextCode(), name: '', description: '', team_id: null, max_points: '10', criteria: '', scoring_mode: 'binary', active: true })
  }

  async function save() {
    if (!form) return
    const e: Record<string, string> = {}
    const code = form.code.trim(), pts = Number(form.max_points)
    if (!code) e.code = 'ID kerentanan wajib diisi.'
    else if (d.vulnerabilities.some((v) => v.id !== form.id && v.code.toLowerCase() === code.toLowerCase())) e.code = 'ID kerentanan sudah digunakan.'
    if (!form.name.trim()) e.name = 'Nama wajib diisi.'
    if (!form.max_points.trim() || !Number.isFinite(pts) || pts <= 0) e.max_points = 'Bobot harus berupa angka lebih dari 0.'
    else if (pts > 1000) e.max_points = 'Bobot maksimal 1.000.'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const row: Vulnerability = { ...form, id: form.id ?? newId(), code, name: form.name.trim(), max_points: round2(pts),
        description: form.description.trim(), criteria: form.criteria.trim() }
      await mutate(() => backend.save('vulnerabilities', row))
      toast('success', form.id ? 'Kerentanan diperbarui. Skor dihitung ulang.' : 'Kerentanan ditambahkan.')
      setForm(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  async function toggle(v: Vulnerability) {
    try { await mutate(() => backend.save('vulnerabilities', { ...v, active: !v.active })) }
    catch (err) { toast('error', errMessage(err)) }
  }

  async function remove() {
    if (!del) return
    setSaving(true)
    try {
      await mutate(() => backend.remove('vulnerabilities', del.id))
      toast('success', `${del.name} dihapus.`)
      setDel(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  const delEvals = del ? d.evaluations.filter((e) => e.vulnerability_id === del.id).length : 0
  const editEvals = form?.id ? d.evaluations.filter((e) => e.vulnerability_id === form.id).length : 0
  const teamOf = (id: string | null) => d.teams.find((t) => t.id === id)

  return (
    <>
      <PageHeader title="Kerentanan" mascot="firewall" description={`${d.vulnerabilities.filter((v) => v.active).length} aktif · total bobot aktif ${fmtNum(total)} poin.`}
        actions={isAdmin && <Button onClick={() => open()}><Plus className="h-4 w-4" /> Tambah kerentanan</Button>} />
      <Card>
        {d.vulnerabilities.length === 0 ? (
          <EmptyState mascot="firewall" title="Belum ada kerentanan" description="Tambahkan kerentanan/challenge beserta bobot poinnya." action={isAdmin ? <Button onClick={() => open()}><Plus className="h-4 w-4" /> Tambah kerentanan</Button> : undefined} />
        ) : (
          <Table>
            <thead><tr><Th>ID</Th><Th>Kerentanan</Th><Th>Tim</Th><Th right>Bobot</Th><Th>Mode</Th><Th>Aktif</Th>{isAdmin && <Th right>Aksi</Th>}</tr></thead>
            <tbody>
              {d.vulnerabilities.map((v) => {
                const t = teamOf(v.team_id)
                return (
                  <tr key={v.id} className={v.active ? 'hover:bg-muted/40' : 'opacity-60'}>
                    <Td className="num text-muted-foreground">{v.code}</Td>
                    <Td className="max-w-md">
                      <div className="font-medium">{v.name}</div>
                      {v.criteria && <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground"><span className="text-foreground/70">Kriteria:</span> {v.criteria}</div>}
                    </Td>
                    <Td>{t ? <TeamBadge name={t.name} color={t.color} /> : <Badge className="border-input text-muted-foreground">Semua tim</Badge>}</Td>
                    <Td right className="num font-semibold">{fmtNum(v.max_points)}</Td>
                    <Td><Badge className="border-input bg-muted text-muted-foreground">{v.scoring_mode === 'binary' ? 'Berhasil/gagal' : 'Parsial'}</Badge></Td>
                    <Td>{isAdmin ? <Switch checked={v.active} onChange={() => void toggle(v)} label={`Aktifkan ${v.name}`} /> : (v.active ? 'Ya' : 'Tidak')}</Td>
                    {isAdmin && <Td right><div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${v.name}`} onClick={() => open(v)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label={`Hapus ${v.name}`} onClick={() => setDel(v)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div></Td>}
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <Dialog wide open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit kerentanan' : 'Tambah kerentanan'}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ID kerentanan" error={errors.code}><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="Bobot poin maksimal" error={errors.max_points}><Input type="number" min={0} step="0.5" inputMode="decimal" value={form.max_points} onChange={(e) => setForm({ ...form, max_points: e.target.value })} /></Field>
            {editEvals > 0 && <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning sm:col-span-2">Sudah ada {editEvals} penilaian. Mengubah bobot langsung menghitung ulang skor, leaderboard, dan dashboard.</p>}
            <Field label="Nama kerentanan" error={errors.name} className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label="Deskripsi" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label="Kriteria keberhasilan" className="sm:col-span-2"><Textarea value={form.criteria} onChange={(e) => setForm({ ...form, criteria: e.target.value })} /></Field>
            <Field label="Tim bertanggung jawab" hint="“Semua tim” berlaku untuk seluruh peserta.">
              <Select value={form.team_id ?? ''} onChange={(e) => setForm({ ...form, team_id: e.target.value || null })}>
                <option value="">Semua tim</option>
                {d.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Mode penilaian" hint={form.scoring_mode === 'binary' ? 'Completed = poin penuh, selain itu 0.' : 'Evaluator dapat memberi poin 0 s.d. bobot maksimal.'}>
              <Select value={form.scoring_mode} onChange={(e) => setForm({ ...form, scoring_mode: e.target.value as ScoringMode })}>
                <option value="binary">Berhasil / gagal</option>
                <option value="partial">Penilaian parsial</option>
              </Select>
            </Field>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Switch checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label="Aktif" />
              <span className="text-sm">Aktif <span className="text-xs text-muted-foreground">— kerentanan nonaktif tidak dihitung dalam skor.</span></span>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog open={!!del} title="Hapus kerentanan?" loading={saving} onClose={() => setDel(null)} onConfirm={() => void remove()}
        message={<><b className="text-foreground">{del?.name}</b> akan dihapus{delEvals > 0 && <> beserta <b className="text-foreground">{delEvals} penilaian</b> terkait, sehingga skor peserta berubah</>}. Jika hanya ingin mengeluarkannya dari penilaian, nonaktifkan saja.</>} />
    </>
  )
}
