import { Info, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Badge, TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Switch } from '@/components/ui/form'
import { PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { backend } from '@/lib/backend'
import type { Profile, Role } from '@/lib/types'
import { errMessage, newId } from '@/lib/utils'

interface Draft extends Profile { password?: string; isNew?: boolean }

export default function Evaluators() {
  const { data, profile, mutate } = useApp()
  const toast = useToast()
  const d = data!
  const [form, setForm] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const canCreate = typeof backend.createUser === 'function'

  const openNew = () => { setErrors({}); setForm({ id: newId(), email: '', full_name: '', role: 'evaluator', team_ids: [], active: true, password: '', isNew: true }) }
  const openEdit = (p: Profile) => { setErrors({}); setForm({ ...p }) }

  async function save() {
    if (!form) return
    const e: Record<string, string> = {}
    if (!form.full_name.trim()) e.full_name = 'Nama wajib diisi.'
    if (form.isNew) {
      if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Email tidak valid.'
      if ((form.password ?? '').length < 6) e.password = 'Password minimal 6 karakter.'
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const { password, isNew, ...row } = form
      row.full_name = row.full_name.trim(); row.email = row.email.trim()
      if (row.role === 'admin') row.team_ids = []
      await mutate(() => (isNew ? backend.createUser!(row, password ?? '') : backend.save('profiles', row)))
      toast('success', isNew ? 'Akun dibuat.' : 'Pengguna diperbarui.')
      setForm(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  const toggleTeam = (id: string) => form && setForm({ ...form, team_ids: form.team_ids.includes(id) ? form.team_ids.filter((x) => x !== id) : [...form.team_ids, id] })

  return (
    <>
      <PageHeader title="Pengguna & Evaluator" mascot="lock" description="Kelola peran, tim tanggung jawab, dan aktivasi akun."
        actions={canCreate && <Button onClick={openNew}><Plus className="h-4 w-4" /> Tambah pengguna</Button>} />
      {!canCreate && (
        <div className="mb-4 flex items-start gap-2.5 rounded-md border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p>Pengguna mendaftar sendiri lewat halaman login. Akun baru berstatus <b className="text-foreground">nonaktif</b> — aktifkan dan tetapkan tim tanggung jawabnya di sini. Pengguna pertama otomatis menjadi administrator.</p>
        </div>
      )}
      <Card>
        <Table>
          <thead><tr><Th>Nama</Th><Th>Email</Th><Th>Peran</Th><Th>Tim tanggung jawab</Th><Th>Status</Th><Th right>Aksi</Th></tr></thead>
          <tbody>
            {d.profiles.map((p) => (
              <tr key={p.id} className="hover:bg-muted/40">
                <Td className="font-medium">{p.full_name}{p.id === profile?.id && <span className="ml-2 text-xs text-muted-foreground">(Anda)</span>}</Td>
                <Td className="num text-xs text-muted-foreground">{p.email}</Td>
                <Td><Badge className={p.role === 'admin' ? 'border-primary/30 bg-primary/10 text-primary' : 'border-input bg-muted text-muted-foreground'}>{p.role === 'admin' ? 'Administrator' : 'Evaluator'}</Badge></Td>
                <Td><div className="flex flex-wrap gap-1.5">{p.role === 'admin' ? <span className="text-xs text-muted-foreground">Semua tim</span>
                  : p.team_ids.length === 0 ? <span className="text-xs text-muted-foreground">Belum ditugaskan</span>
                  : p.team_ids.map((id) => { const t = d.teams.find((x) => x.id === id); return t && <TeamBadge key={id} name={t.name} color={t.color} /> })}</div></Td>
                <Td><Badge className={p.active ? 'border-success/30 bg-success/15 text-success' : 'border-warning/30 bg-warning/15 text-warning'}>{p.active ? 'Aktif' : 'Menunggu aktivasi'}</Badge></Td>
                <Td right><Button variant="ghost" size="icon" aria-label={`Edit ${p.full_name}`} onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Dialog open={!!form} onClose={() => setForm(null)} title={form?.isNew ? 'Tambah pengguna' : 'Edit pengguna'}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <Field label="Nama lengkap" error={errors.full_name}><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus /></Field>
            {form.isNew ? <>
              <Field label="Email" error={errors.email}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label="Password awal" error={errors.password}><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /></Field>
            </> : <p className="num text-xs text-muted-foreground">{form.email}</p>}
            <Field label="Peran" hint={form.id === profile?.id ? 'Anda tidak dapat menurunkan peran akun sendiri.' : undefined}>
              <Select value={form.role} disabled={form.id === profile?.id} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                <option value="evaluator">Evaluator</option><option value="admin">Administrator</option>
              </Select>
            </Field>
            {form.role === 'evaluator' && (
              <fieldset><legend className="mb-1.5 text-xs font-medium text-muted-foreground">Tim yang menjadi tanggung jawab</legend>
                <div className="space-y-1.5">{d.teams.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm hover:bg-muted/50">
                    <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={form.team_ids.includes(t.id)} onChange={() => toggleTeam(t.id)} />
                    <span className="h-2 w-2 rounded-sm" style={{ background: t.color }} />{t.name}
                  </label>))}</div>
              </fieldset>
            )}
            <div className="flex items-center gap-3">
              <Switch checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label="Akun aktif" />
              <span className="text-sm">Akun aktif</span>
            </div>
          </div>
        )}
      </Dialog>
    </>
  )
}
