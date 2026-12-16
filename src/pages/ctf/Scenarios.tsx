import { Crosshair, Link2, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DifficultyBadge } from '@/components/ctf/ui'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Badge, TeamBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { EmptyState, PageHeader, Progress } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { ctfBackend } from '@/lib/ctf'
import { scenarioStats } from '@/lib/ctf/engine'
import {
  ATTACK_LABEL, DIFFICULTIES, DIFFICULTY_LABEL, SCENARIO_STATUS_LABEL, type AttackType, type Difficulty, type Scenario, type ScenarioStatus,
} from '@/lib/ctf/types'
import { fmtPct } from '@/lib/scoring'
import { cn, errMessage, newId } from '@/lib/utils'

const STATUS_STYLE: Record<ScenarioStatus, string> = {
  planned: 'border-input bg-muted text-muted-foreground',
  active: 'border-warning/30 bg-warning/10 text-warning',
  completed: 'border-success/30 bg-success/10 text-success',
}

interface Draft extends Scenario { isNew: boolean; linked: Set<string> }

export default function Scenarios() {
  const { ctf, data, isAdmin, mutateCtf, teamById, stats: allStats } = useCtfData()
  const toast = useToast()
  const [form, setForm] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [del, setDel] = useState<Scenario | null>(null)
  const ended = ctf.state.status === 'ended'
  const stats = useMemo(() => scenarioStats(ctf.scenarios, ctf.challenges, data.participants, ctf.submissions), [ctf, data.participants])

  const open = (s?: Scenario) => setForm(s
    ? { ...s, isNew: false, linked: new Set(ctf.challenges.filter((c) => c.scenario_id === s.id).map((c) => c.id)) }
    : { id: newId(), code: `SC-${String(ctf.scenarios.length + 1).padStart(2, '0')}`, name: '', attack_type: 'rce', description: '', objective: '',
      difficulty: 'medium', status: 'planned', isNew: true, linked: new Set() })

  async function save() {
    if (!form) return
    if (!form.name.trim()) { toast('error', 'Nama skenario wajib diisi.'); return }
    setSaving(true)
    try {
      const { isNew: _n, linked, ...row } = form
      await mutateCtf(async () => {
        await ctfBackend.saveScenario({ ...row, name: row.name.trim() })
        // Hubungkan/lepaskan challenge (lintas divisi). Hanya yang berubah yang ditulis.
        for (const c of ctf.challenges) {
          const want = linked.has(c.id) ? row.id : c.scenario_id === row.id ? null : c.scenario_id
          if (want !== c.scenario_id) await ctfBackend.saveChallenge({ ...c, scenario_id: want }, false)
        }
      })
      toast('success', 'Skenario disimpan.')
      setForm(null)
    } catch (e) { toast('error', errMessage(e)) } finally { setSaving(false) }
  }

  const toggle = (id: string) => form && setForm({ ...form, linked: new Set(form.linked.has(id) ? [...form.linked].filter((x) => x !== id) : [...form.linked, id]) })

  return (
    <>
      <PageHeader title="Attack Scenario" mascot="server" description="Satu insiden dievaluasi dari tiga perspektif: Pentest, SOC, dan GRC."
        actions={isAdmin && <Button onClick={() => open()} disabled={ended}><Plus className="h-4 w-4" />Skenario baru</Button>} />
      <p className="mb-5 flex items-start gap-2 rounded-md border bg-card px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        Seluruh skenario dijalankan pada target lab yang sengaja dibuat rentan dan terisolasi. Jangan menghubungkan challenge ke sistem produksi atau target publik tanpa izin.
      </p>

      {stats.length === 0 ? <Card><EmptyState title="Belum ada skenario" mascot="server" /></Card> : (
        <div className="grid gap-5 xl:grid-cols-2">
          {stats.map(({ scenario: s, challenges, divisions, solved, possible, progress }) => (
            <Card key={s.id} className="overflow-hidden">
              <CardBody className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="label-mono flex items-center gap-2"><Crosshair className="h-3.5 w-3.5" />{s.code} · {ATTACK_LABEL[s.attack_type]}</div>
                    <h2 className="mt-1 text-base font-semibold">{s.name}</h2>
                  </div>
                  {isAdmin && <div className="flex shrink-0">
                    <Button variant="ghost" size="icon" disabled={ended} aria-label={`Edit ${s.name}`} onClick={() => open(s)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" disabled={ended} aria-label={`Hapus ${s.name}`} onClick={() => setDel(s)}><Trash2 className="h-4 w-4" /></Button>
                  </div>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DifficultyBadge value={s.difficulty} />
                  <Badge className={STATUS_STYLE[s.status]}>{SCENARIO_STATUS_LABEL[s.status]}</Badge>
                  {divisions.map((id) => { const t = teamById.get(id); return t && <TeamBadge key={id} name={t.name} color={t.color} /> })}
                </div>
                <p className="text-sm text-muted-foreground">{s.description}</p>
                <div><div className="label-mono mb-1">Tujuan simulasi</div><p className="text-sm">{s.objective || '—'}</p></div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between text-xs">
                    <span className="label-mono">Progress penyelesaian</span>
                    <span className="num text-muted-foreground">{solved}/{possible} solve · {fmtPct(progress)}</span>
                  </div>
                  <Progress value={progress} tone={progress >= 75 ? 'success' : progress >= 25 ? 'primary' : 'warning'} />
                </div>

                <div>
                  <div className="label-mono mb-2 flex items-center gap-1.5"><Link2 className="h-3.5 w-3.5" />Satu insiden, tiga sudut pandang</div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {data.teams.map((t) => {
                      const mine = challenges.filter((c) => c.team_id === t.id)
                      return (
                        <div key={t.id} className="overflow-hidden rounded-md border" >
                          <div className="truncate px-3 pt-2 text-xs font-medium" style={{ color: t.color }}>{t.name}</div>
                          {mine.length === 0 ? <p className="px-3 pb-3 pt-1 text-xs text-muted-foreground">Belum ada challenge.</p> : mine.map((c) => {
                            const st = allStats.find((x) => x.challenge.id === c.id)
                            return (
                              <div key={c.id} className="px-3 pb-3 pt-1">
                                <div className="text-sm leading-snug">{c.title}</div>
                                <div className="num mt-1 flex items-center justify-between text-xs text-muted-foreground">
                                  <span>{c.points} poin{!c.published && ' · draft'}</span><span>{st?.solvers ?? 0}/{st?.eligible ?? 0}</span>
                                </div>
                                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${st?.rate ?? 0}%`, background: t.color }} /></div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!form} wide onClose={() => setForm(null)} title={form?.isNew ? 'Skenario baru' : 'Edit skenario'}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Scenario ID"><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
              <Field label="Nama serangan" className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Jenis serangan"><Select value={form.attack_type} onChange={(e) => setForm({ ...form, attack_type: e.target.value as AttackType })}>
                {Object.entries(ATTACK_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Tingkat kesulitan"><Select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}>
                {DIFFICULTIES.map((d) => <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>)}</Select></Field>
              <Field label="Status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ScenarioStatus })}>
                {Object.entries(SCENARIO_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            </div>
            <Field label="Deskripsi"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label="Tujuan simulasi"><Textarea value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} /></Field>
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Hubungkan challenge dari berbagai divisi</legend>
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {ctf.challenges.map((c) => {
                  const other = c.scenario_id && c.scenario_id !== form.id ? ctf.scenarios.find((s) => s.id === c.scenario_id) : null
                  return (
                    <label key={c.id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted/50', form.linked.has(c.id) && 'border-primary/40 bg-primary/5')}>
                      <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={form.linked.has(c.id)} onChange={() => toggle(c.id)} />
                      <span className="h-2 w-2 rounded-sm" style={{ background: teamById.get(c.team_id)?.color }} />
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      {other && form.linked.has(c.id) && <span className="text-xs text-warning">dipindah dari {other.code}</span>}
                      <span className="num text-xs text-muted-foreground">{c.code}</span>
                    </label>
                  )
                })}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Satu challenge hanya dapat tergabung pada satu skenario.</p>
            </fieldset>
          </div>
        )}
      </Dialog>

      <ConfirmDialog open={!!del} title="Hapus skenario?" loading={saving} onClose={() => setDel(null)}
        message={<>Skenario <b className="text-foreground">{del?.name}</b> dihapus. Challenge terkait tidak dihapus, hanya dilepas dari skenario.</>}
        onConfirm={async () => {
          if (!del) return
          setSaving(true)
          try { await mutateCtf(() => ctfBackend.deleteScenario(del.id)); toast('success', 'Skenario dihapus.'); setDel(null) }
          catch (e) { toast('error', errMessage(e)) } finally { setSaving(false) }
        }} />
    </>
  )
}
