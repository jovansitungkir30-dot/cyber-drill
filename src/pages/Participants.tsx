import { ClipboardCheck, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TeamFilter } from '@/components/TeamFilter'
import { ParticipantStatusBadge, TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/form'
import { EmptyState, PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { backend } from '@/lib/backend'
import { fmtNum, scoreParticipant } from '@/lib/scoring'
import { PARTICIPANT_STATUS_LABEL, type Participant, type ParticipantStatus } from '@/lib/types'
import { errMessage, newId } from '@/lib/utils'

type Draft = Omit<Participant, 'id'> & { id?: string }

export default function Participants() {
  const { data, isAdmin, myParticipants, mutate } = useApp()
  const toast = useToast()
  const d = data!
  const [team, setTeam] = useState('all')
  const [q, setQ] = useState('')
  const [form, setForm] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [del, setDel] = useState<Participant | null>(null)

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return myParticipants
      .filter((p) => (team === 'all' || p.team_id === team) && (!s || p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)))
      .sort((a, b) => a.code.localeCompare(b.code))
  }, [myParticipants, team, q])

  const visibleTeams = isAdmin ? d.teams : d.teams.filter((t) => myParticipants.some((p) => p.team_id === t.id))
  const teamOf = (id: string) => d.teams.find((t) => t.id === id)

  function open(p?: Participant) {
    setErrors({})
    setForm(p ? { ...p } : { code: '', name: '', team_id: d.teams[0]?.id ?? '', status: 'active' })
  }

  function validate(f: Draft) {
    const e: Record<string, string> = {}
    const code = f.code.trim()
    if (!code) e.code = 'ID peserta wajib diisi.'
    else if (code.length > 30) e.code = 'Maksimal 30 karakter.'
    else if (d.participants.some((p) => p.id !== f.id && p.code.toLowerCase() === code.toLowerCase())) e.code = 'ID peserta sudah digunakan.'
    if (!f.name.trim()) e.name = 'Nama wajib diisi.'
    else if (f.name.trim().length > 100) e.name = 'Maksimal 100 karakter.'
    if (!f.team_id) e.team_id = 'Pilih kategori tim.'
    return e
  }

  async function save() {
    if (!form) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const row: Participant = { id: form.id ?? newId(), code: form.code.trim(), name: form.name.trim(), team_id: form.team_id, status: form.status }
      await mutate(() => backend.save('participants', row))
      toast('success', form.id ? 'Peserta diperbarui.' : 'Peserta ditambahkan.')
      setForm(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  async function remove() {
    if (!del) return
    setSaving(true)
    try {
      await mutate(() => backend.remove('participants', del.id))
      toast('success', `${del.name} dihapus.`)
      setDel(null)
    } catch (err) { toast('error', errMessage(err)) } finally { setSaving(false) }
  }

  const delEvals = del ? d.evaluations.filter((e) => e.participant_id === del.id).length : 0

  return (
    <>
      <PageHeader title="Peserta" mascot="https" description={isAdmin ? 'Kelola peserta dan kategori tim.' : 'Peserta dari tim yang menjadi tanggung jawab Anda.'}
        actions={isAdmin && <Button onClick={() => open()} disabled={!d.teams.length}><Plus className="h-4 w-4" /> Tambah peserta</Button>} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {visibleTeams.length > 1 && <TeamFilter teams={visibleTeams} value={team} onChange={setTeam} />}
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Cari nama atau ID…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari peserta" />
        </div>
      </div>

      <Card>
        {rows.length === 0 ? (
          <EmptyState mascot="https" title={myParticipants.length === 0 ? 'Belum ada peserta' : 'Tidak ada hasil'}
            description={myParticipants.length === 0 ? (isAdmin ? 'Tambahkan peserta pertama untuk memulai.' : 'Anda belum ditugaskan ke tim mana pun. Hubungi administrator.') : 'Ubah kata kunci atau filter tim.'}
            action={isAdmin && myParticipants.length === 0 ? <Button onClick={() => open()}><Plus className="h-4 w-4" /> Tambah peserta</Button> : undefined} />
        ) : (
          <Table>
            <thead><tr><Th>ID</Th><Th>Nama</Th><Th>Tim</Th><Th>Status</Th><Th right>Skor</Th><Th right>Aksi</Th></tr></thead>
            <tbody>
              {rows.map((p) => {
                const t = teamOf(p.team_id)
                const s = scoreParticipant(p, d.vulnerabilities, d.evaluations)
                return (
                  <tr key={p.id} className="hover:bg-muted/40">
                    <Td className="num text-muted-foreground">{p.code}</Td>
                    <Td><Link to={`/participants/${p.id}`} className="font-medium hover:text-primary">{p.name}</Link></Td>
                    <Td>{t && <TeamBadge name={t.name} color={t.color} />}</Td>
                    <Td><ParticipantStatusBadge status={p.status} /></Td>
                    <Td right className="num">{fmtNum(s.points)}<span className="text-muted-foreground"> / {fmtNum(s.max)}</span></Td>
                    <Td right>
                      <div className="flex justify-end gap-1">
                        {p.status === 'active' && <Link to={`/scoring?participant=${p.id}`}><Button variant="ghost" size="icon" aria-label={`Nilai ${p.name}`} title="Nilai"><ClipboardCheck className="h-4 w-4" /></Button></Link>}
                        {isAdmin && <>
                          <Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => open(p)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={`Hapus ${p.name}`} onClick={() => setDel(p)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </>}
                      </div>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <Dialog open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit peserta' : 'Tambah peserta'}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <Field label="ID / nomor peserta" error={errors.code}><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="mis. PT-006" autoFocus /></Field>
            <Field label="Nama peserta" error={errors.name}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Kategori tim" error={errors.team_id}
              hint={form.id ? 'Memindahkan tim mengubah kerentanan yang relevan; penilaian lama pada kerentanan tidak relevan tidak dihitung.' : undefined}>
              <Select value={form.team_id} onChange={(e) => setForm({ ...form, team_id: e.target.value })}>
                {d.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Status keikutsertaan" hint="Hanya peserta berstatus Aktif yang dihitung pada leaderboard dan statistik.">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ParticipantStatus })}>
                {(Object.keys(PARTICIPANT_STATUS_LABEL) as ParticipantStatus[]).map((s) => <option key={s} value={s}>{PARTICIPANT_STATUS_LABEL[s]}</option>)}
              </Select>
            </Field>
          </div>
        )}
      </Dialog>

      <ConfirmDialog open={!!del} title="Hapus peserta?" loading={saving} onClose={() => setDel(null)} onConfirm={() => void remove()}
        message={<>Peserta <b className="text-foreground">{del?.name}</b> akan dihapus{delEvals > 0 && <> beserta <b className="text-foreground">{delEvals} penilaian</b>-nya</>}. Tindakan ini tercatat di audit log dan tidak dapat dibatalkan. Untuk menyimpan data, ubah statusnya menjadi Tidak Hadir/Mengundurkan Diri.</>} />
    </>
  )
}
