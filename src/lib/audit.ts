import { fmtNum } from './scoring'
import { STATUS_LABEL, type AuditEntry, type Dataset, type EvalStatus } from './types'

const ENTITY: Record<string, string> = {
  teams: 'Tim', participants: 'Peserta', vulnerabilities: 'Kerentanan', profiles: 'Pengguna', settings: 'Pengaturan', evaluations: 'Penilaian',
}
const ACTION: Record<AuditEntry['action'], string> = { insert: 'dibuat', update: 'diubah', delete: 'dihapus' }
export const entityLabel = (e: string) => ENTITY[e] ?? e

const FIELD: Record<string, string> = {
  name: 'nama', code: 'kode', team_id: 'tim', status: 'status', max_points: 'bobot', scoring_mode: 'mode', active: 'aktif',
  description: 'deskripsi', criteria: 'kriteria', role: 'peran', team_ids: 'tim tanggung jawab', full_name: 'nama',
  event_name: 'nama kegiatan', tie_breaker: 'tie-breaker', color: 'warna', email: 'email',
}

export interface AuditView { entity: string; action: string; subject: string; detail: string }

const snap = (o: Record<string, unknown> | null) =>
  o ? `${STATUS_LABEL[o.status as EvalStatus] ?? o.status} (${fmtNum(Number(o.points ?? 0))} poin)` : null

export function describeAudit(a: AuditEntry, d: Dataset): AuditView {
  const label = entityLabel(a.entity)
  if (a.entity === 'evaluations') {
    const p = d.participants.find((x) => x.id === a.participant_id)
    const v = d.vulnerabilities.find((x) => x.id === a.vulnerability_id)
    const before = snap(a.before), after = snap(a.after)
    const noteChanged = a.before && a.after && a.before.notes !== a.after.notes
    return {
      entity: label, action: a.action === 'insert' ? 'dinilai' : ACTION[a.action],
      subject: `${p?.name ?? 'Peserta (dihapus)'} · ${v?.name ?? 'Kerentanan (dihapus)'}`,
      detail: (before ? `${before} → ${after}` : (after ?? '')) + (noteChanged ? ' · catatan diubah' : ''),
    }
  }
  const row = (a.after ?? a.before) as Record<string, unknown> | null
  const subject = String(row?.name ?? row?.full_name ?? row?.code ?? a.entity_id)
  let detail = ''
  if (a.action === 'update' && a.before && a.after) {
    const changed = Object.keys(a.after).filter((k) => JSON.stringify(a.before![k]) !== JSON.stringify(a.after![k]))
    detail = changed.map((k) => {
      const fmt = (v: unknown) => (k === 'team_id' ? d.teams.find((t) => t.id === v)?.name ?? '—'
        : k === 'team_ids' ? ((v as string[]) ?? []).map((id) => d.teams.find((t) => t.id === id)?.name ?? '?').join(', ') || '—'
        : typeof v === 'boolean' ? (v ? 'ya' : 'tidak') : String(v ?? '—'))
      return `${FIELD[k] ?? k}: ${fmt(a.before![k])} → ${fmt(a.after![k])}`
    }).join('; ')
  }
  return { entity: label, action: ACTION[a.action], subject, detail }
}
