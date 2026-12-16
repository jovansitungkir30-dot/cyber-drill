import { fmtNum } from './scoring'
import { STATUS_LABEL, type AuditEntry, type Dataset, type EvalStatus } from './types'

const ENTITY: Record<string, string> = {
  teams: 'Tim', participants: 'Peserta', vulnerabilities: 'Kerentanan', profiles: 'Pengguna', settings: 'Pengaturan', evaluations: 'Penilaian',
  challenges: 'Challenge', scenarios: 'Skenario', solves: 'Skor CTF', findings: 'Temuan baru', ctf_state: 'Drill',
}
const ACTION: Record<AuditEntry['action'], string> = { insert: 'dibuat', update: 'diubah', delete: 'dihapus' }
export const entityLabel = (e: string) => ENTITY[e] ?? e

const FIELD: Record<string, string> = {
  name: 'nama', code: 'kode', team_id: 'tim', status: 'status', max_points: 'bobot', scoring_mode: 'mode', active: 'aktif',
  description: 'deskripsi', criteria: 'kriteria', role: 'peran', team_ids: 'tim tanggung jawab', full_name: 'nama',
  points: 'poin', title: 'judul', difficulty: 'kesulitan', published: 'terbit', scenario_id: 'skenario', flag: 'flag', attack_type: 'serangan',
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
  if (a.entity === 'solves') {
    const x = (a.after ?? {}) as Record<string, unknown>
    return { entity: label, action: 'solve', subject: `${x.participant ?? 'Peserta'} · ${x.challenge ?? a.entity_id}`, detail: `+${fmtNum(Number(x.points ?? 0))} poin (Accepted)` }
  }
  if (a.entity === 'findings') {
    const x = (a.after ?? {}) as Record<string, unknown>
    const st = String(x.status ?? '')
    const pts = Number(x.points ?? 0)
    return { entity: label, action: a.action === 'insert' ? 'diajukan' : st === 'accepted' ? 'diterima' : st === 'rejected' ? 'ditolak' : st === 'need_info' ? 'minta info' : 'direvisi',
      subject: String(x.title ?? a.entity_id), detail: st === 'accepted' ? `+${fmtNum(pts)} poin bonus` : st }
  }
  if (a.entity === 'ctf_state') {
    const to = String(a.after?.status ?? '')
    return { entity: label, action: 'status', subject: 'Cyber Drill', detail: `${a.before?.status ?? '—'} → ${to}` }
  }
  const row = (a.after ?? a.before) as Record<string, unknown> | null
  const subject = String(row?.title ?? row?.name ?? row?.full_name ?? row?.code ?? a.entity_id)
  let detail = ''
  if (a.action === 'update' && a.before && a.after) {
    const changed = Object.keys(a.after).filter((k) => JSON.stringify(a.before![k]) !== JSON.stringify(a.after![k]))
    detail = changed.map((k) => {
      const fmt = (v: unknown) => (k === 'team_id' ? d.teams.find((t) => t.id === v)?.name ?? '—'
        : k === 'team_ids' ? ((v as string[]) ?? []).map((id) => d.teams.find((t) => t.id === id)?.name ?? '?').join(', ') || '—'
        : k === 'scenario_id' ? (v ? String(v).slice(0, 8) : '—')
        : typeof v === 'boolean' ? (v ? 'ya' : 'tidak') : String(v ?? '—'))
      return `${FIELD[k] ?? k}: ${fmt(a.before![k])} → ${fmt(a.after![k])}`
    }).join('; ')
  }
  return { entity: label, action: ACTION[a.action], subject, detail }
}
