import type {
  AuditEntry, Dataset, Evaluation, EvalStatus, Participant, Profile, Team, Vulnerability,
} from './types'
import { DEFAULT_SETTINGS } from './types'

/** UUID deterministik agar seed lokal dan seed SQL memakai id yang sama. */
export const uid = (kind: number, n: number) =>
  `${kind.toString(16).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`

export const SEED_PASSWORDS = { admin: 'Admin123!', pentest: 'Pentest123!', monitoring: 'Soc123!', grc: 'Grc123!' }

const teams: Team[] = [
  { id: uid(1, 1), code: 'pentest', name: 'Penetration Testing', color: '#4f8dff',
    description: 'Identifikasi, eksploitasi terkontrol, dan validasi kerentanan.' },
  { id: uid(1, 2), code: 'monitoring', name: 'Monitoring', color: '#a78bdb',
    description: 'Monitoring, deteksi, analisis, dan respons insiden keamanan siber.' },
  { id: uid(1, 3), code: 'grc', name: 'Audit / GRC', color: '#e5a93d',
    description: 'Evaluasi kontrol, identifikasi ketidaksesuaian, dokumentasi, dan rekomendasi.' },
]
const [PT, MN, GR] = teams.map((t) => t.id)

const vulnerabilities: Vulnerability[] = [
  { id: uid(2, 1), code: 'VULN-A', name: 'Kerentanan A', team_id: null, max_points: 15, scoring_mode: 'binary', active: true,
    description: 'Kerentanan tingkat menengah pada layanan web internal.',
    criteria: 'Temuan terbukti dengan bukti (screenshot/log) dan dampak dijelaskan.' },
  { id: uid(2, 2), code: 'VULN-B', name: 'Kerentanan B', team_id: null, max_points: 10, scoring_mode: 'binary', active: true,
    description: 'Miskonfigurasi pada komponen pendukung.',
    criteria: 'Miskonfigurasi teridentifikasi beserta rekomendasi perbaikan.' },
  { id: uid(2, 3), code: 'VULN-C', name: 'Kerentanan C', team_id: null, max_points: 20, scoring_mode: 'binary', active: true,
    description: 'Kerentanan kritis yang memerlukan rantai eksploitasi/analisis lanjut.',
    criteria: 'Eksploitasi/deteksi/penanganan berhasil dan terdokumentasi lengkap.' },
]

type Row = [code: string, name: string, team: string, pattern: string]
/** pattern = status untuk VULN-A, B, C: c=Completed p=In Progress f=Failed n=Not Started */
const rows: Row[] = [
  ['PT-001', 'Albryan', PT, 'cfc'], ['PT-002', 'Arsito', PT, 'ccn'], ['PT-003', 'Alvino', PT, 'pnc'], ['PT-004', 'Angelica', PT, 'ccc'],
  ['MN-001', 'Jovan', MN, 'nnc'], ['MN-002', 'Johanes', MN, 'cnn'], ['MN-003', 'Joshua', MN, 'ccp'], ['MN-004', 'Jonathan', MN, 'pfc'],
  ['GR-001', 'Aulia', GR, 'ccn'], ['GR-002', 'Rahma', GR, 'nfn'], ['GR-003', 'Husni', GR, 'cnc'], ['GR-004', 'Elok', GR, 'ncc'],
]
const STATUS: Record<string, EvalStatus> = { c: 'completed', p: 'in_progress', f: 'failed', n: 'not_started' }

export const SEED_ADMIN: Profile = {
  id: uid(5, 0), email: 'admin@cyberdrill.local', full_name: 'Administrator', role: 'admin', team_ids: [], active: true,
}

export function buildSeed(): Dataset {
  const participants: Participant[] = rows.map(([code, name, team_id], i) => ({
    id: uid(3, i + 1), code, name, team_id, status: 'active',
  }))
  const evaluations: Evaluation[] = []
  const audit: AuditEntry[] = []
  const base = Date.UTC(2026, 11, 10, 8, 0, 0)

  rows.forEach(([, , , pattern], pi) => {
    const evaluator = SEED_ADMIN
    pattern.split('').forEach((ch, vi) => {
      const status = STATUS[ch]
      if (status === 'not_started') return
      const v = vulnerabilities[vi]
      const at = new Date(base + (pi * 3 + vi) * 17 * 60_000).toISOString()
      const ev: Evaluation = {
        id: uid(4, pi * 3 + vi + 1), participant_id: uid(3, pi + 1), vulnerability_id: v.id, status,
        points: status === 'completed' ? v.max_points : 0,
        notes: status === 'completed' ? `${v.name} terbukti dan terdokumentasi.`
          : status === 'failed' ? 'Percobaan tidak berhasil dalam batas waktu.' : 'Analisis masih berjalan.',
        evidence_url: '', evaluator_id: evaluator.id,
        completed_at: status === 'completed' ? at : null, updated_at: at,
      }
      evaluations.push(ev)
      audit.push({
        id: `seed-${ev.id}`, at, actor_id: evaluator.id, actor_name: evaluator.full_name, entity: 'evaluations',
        entity_id: ev.id, action: 'insert', participant_id: ev.participant_id, vulnerability_id: v.id,
        before: null, after: { status, points: ev.points, notes: ev.notes, evidence_url: '' },
      })
    })
  })
  audit.sort((a, b) => b.at.localeCompare(a.at))

  return {
    teams, vulnerabilities, participants, evaluations, audit,
    profiles: [SEED_ADMIN],
    settings: { ...DEFAULT_SETTINGS, event_name: 'Cyber Drill 2026' },
  }
}

/** Satu akun login per role tim, masing-masing mewakili peserta pertama divisinya (PT-001, MN-001, GR-001). */
export const SEED_TEAM_ACCOUNTS = [
  { email: 'pentest@cyberdrill.local', full_name: 'Penetration Tester', role: 'pentest', code: 'PT-001' },
  { email: 'soc@cyberdrill.local', full_name: 'Security Operation Center', role: 'monitoring', code: 'MN-001' },
  { email: 'grc@cyberdrill.local', full_name: 'Governance, Risk, and Compliance', role: 'grc', code: 'GR-001' },
] as const

export function seedParticipantUsers(participants: Participant[]): Profile[] {
  return SEED_TEAM_ACCOUNTS.flatMap((a, i) => {
    const p = participants.find((x) => x.code === a.code)
    return p ? [{ id: uid(5, 100 + i), email: a.email, full_name: a.full_name, role: a.role, team_ids: [p.team_id], participant_id: p.id, active: true } as Profile] : []
  })
}
