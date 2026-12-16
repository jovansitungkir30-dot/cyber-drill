/** Empat role: administrator (verifikator semua fitur) dan tiga role tim (kode = kode tim) yang hanya mengakses fitur submit divisinya. */
export type TeamRole = 'pentest' | 'monitoring' | 'grc'
export type Role = 'admin' | TeamRole
export const TEAM_ROLES: TeamRole[] = ['pentest', 'monitoring', 'grc']
export const isTeamRole = (r: Role | undefined | null): r is TeamRole => !!r && (TEAM_ROLES as string[]).includes(r)
export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrator', pentest: 'Penetration Tester', monitoring: 'Security Operation Center', grc: 'Governance, Risk, and Compliance',
}
/** Temuan baru: diajukan Pentest & SOC, di-review GRC (dan admin sebagai cadangan). */
export const canSubmitFindings = (r: Role | undefined | null) => r === 'pentest' || r === 'monitoring'
export const canReviewFindings = (r: Role | undefined | null) => r === 'admin' || r === 'grc'
export type EvalStatus = 'not_started' | 'in_progress' | 'completed' | 'failed'
export type ScoringMode = 'binary' | 'partial'
export type ParticipantStatus = 'active' | 'absent' | 'withdrawn'
export type TieBreaker = 'shared' | 'completed_count' | 'earliest_completion'

export interface Team {
  id: string
  code: string
  name: string
  description: string
  color: string
}

export interface Profile {
  id: string
  email: string
  full_name: string
  role: Role
  /** Tim yang menjadi tanggung jawab evaluator (admin mengakses semua tim). */
  team_ids: string[]
  /** Hanya role tim: peserta CTF yang diwakili akun ini. */
  participant_id?: string | null
  active: boolean
}

export interface Participant {
  id: string
  code: string
  name: string
  team_id: string
  status: ParticipantStatus
}

export interface Vulnerability {
  id: string
  code: string
  name: string
  description: string
  /** null = berlaku untuk semua tim */
  team_id: string | null
  max_points: number
  criteria: string
  scoring_mode: ScoringMode
  active: boolean
}

export interface Evaluation {
  id: string
  participant_id: string
  vulnerability_id: string
  status: EvalStatus
  points: number
  notes: string
  evidence_url: string
  evaluator_id: string | null
  completed_at: string | null
  updated_at: string
}

export interface EvaluationInput {
  participant_id: string
  vulnerability_id: string
  status: EvalStatus
  points: number
  notes: string
  evidence_url: string
}

export interface Settings {
  event_name: string
  tie_breaker: TieBreaker
}

export interface AuditEntry {
  id: string
  at: string
  actor_id: string | null
  actor_name: string
  entity: string
  entity_id: string
  action: 'insert' | 'update' | 'delete'
  participant_id: string | null
  vulnerability_id: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

export interface Dataset {
  teams: Team[]
  profiles: Profile[]
  participants: Participant[]
  vulnerabilities: Vulnerability[]
  evaluations: Evaluation[]
  settings: Settings
  audit: AuditEntry[]
}

export const DEFAULT_SETTINGS: Settings = { event_name: 'Cyber Drill', tie_breaker: 'shared' }

export const STATUS_LABEL: Record<EvalStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  failed: 'Failed',
}
export const PARTICIPANT_STATUS_LABEL: Record<ParticipantStatus, string> = {
  active: 'Aktif',
  absent: 'Tidak Hadir',
  withdrawn: 'Mengundurkan Diri',
}
export const TIE_BREAKER_LABEL: Record<TieBreaker, string> = {
  shared: 'Peringkat sama (tanpa tie-breaker)',
  completed_count: 'Jumlah kerentanan selesai terbanyak',
  earliest_completion: 'Penyelesaian terakhir paling awal',
}
