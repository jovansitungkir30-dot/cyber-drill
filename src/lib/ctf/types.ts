// Tipe data modul CTF (Cyber Drill Arena). Flag asli TIDAK pernah ada di tipe ini:
// hash + salt hanya hidup di sisi backend (lihat ChallengeSecret di local.ts / tabel ctf_challenge_secrets di Supabase).

export type Difficulty = 'easy' | 'medium' | 'hard' | 'critical'
/** pending = flag benar, menunggu persetujuan GRC (belum ada poin); rejected = ditolak GRC. */
export type SubmissionStatus = 'accepted' | 'incorrect' | 'already_solved' | 'pending' | 'rejected'
export type DrillStatus = 'not_started' | 'running' | 'paused' | 'ended'
export type ScenarioStatus = 'planned' | 'active' | 'completed'
export type AttackType = 'rce' | 'lfi' | 'xss'
export type AttachmentKind = 'log' | 'pcap' | 'alert' | 'screenshot' | 'report' | 'ioc' | 'document' | 'other'

export interface Attachment {
  name: string
  kind: AttachmentKind
  /** Tautan eksternal (mis. file PCAP/screenshot di penyimpanan lab). */
  url?: string
  /** Isi teks langsung (log, indikator, laporan) — dapat diunduh dari halaman challenge. */
  content?: string
}

export interface Challenge {
  id: string
  code: string
  title: string
  team_id: string
  category: string
  /** Indikator keahlian (untuk radar chart), salah satu dari SKILLS[team code]. */
  skill: string
  difficulty: Difficulty
  points: number
  description: string
  hints: string[]
  /** Target simulasi — hanya host lab/privat yang diterima (lihat validateLabTarget). */
  target: string
  attachments: Attachment[]
  scenario_id: string | null
  published: boolean
  created_at: string
}

export interface Scenario {
  id: string
  code: string
  name: string
  attack_type: AttackType
  description: string
  objective: string
  difficulty: Difficulty
  status: ScenarioStatus
}

export interface Submission {
  id: string
  challenge_id: string
  participant_id: string
  status: SubmissionStatus
  at: string
  /** Flag yang dikirim (hanya submission benar/pending). Hanya terlihat oleh GRC, admin, dan pemilik. */
  answer?: string
  /** Catatan penyelesaian opsional dari peserta, untuk bahan persetujuan GRC. */
  note?: string
}

export interface DrillState {
  status: DrillStatus
  started_at: string | null
  ended_at: string | null
  updated_at: string
}

export type FindingStatus = 'pending' | 'need_info' | 'accepted' | 'rejected'
export type FindingSeverity = 'low' | 'medium' | 'high' | 'critical'
export type FindingKind = 'zero_day' | 'new_vuln'

/** Temuan kerentanan baru / zero-day yang diajukan Tim Pentest di lab. Detail hanya terlihat oleh pengaju dan admin. */
export interface Finding {
  id: string
  participant_id: string
  kind: FindingKind
  title: string
  severity: FindingSeverity
  /** Host lab (divalidasi validateLabTarget). */
  target: string
  description: string
  /** Langkah reproduksi / PoC. */
  steps: string
  impact: string
  status: FindingStatus
  /** Poin bonus yang ditetapkan admin saat accepted. */
  points: number
  reviewer_note: string
  created_at: string
  reviewed_at: string | null
}
export interface FindingInput {
  kind: FindingKind; title: string; severity: FindingSeverity; target: string
  description: string; steps: string; impact: string
}
export interface FindingReview { status: Exclude<FindingStatus, 'pending'>; points: number; note: string }

export interface CtfDataset {
  challenges: Challenge[]
  findings: Finding[]
  scenarios: Scenario[]
  submissions: Submission[]
  state: DrillState
}

export interface ChallengeInput extends Omit<Challenge, 'created_at'> {
  /** Flag baru (plain, hanya dikirim saat membuat/mengganti). Kosong = tidak berubah. */
  flag?: string
}

export interface SubmitResult {
  status: SubmissionStatus
  /** Pesan untuk pengguna. */
  message: string
  points: number
}

export const FINDING_STATUS_LABEL: Record<FindingStatus, string> = { pending: 'Menunggu verifikasi', need_info: 'Perlu info tambahan', accepted: 'Diterima', rejected: 'Ditolak' }
export const FINDING_KIND_LABEL: Record<FindingKind, string> = { zero_day: 'Zero-day', new_vuln: 'Kerentanan baru' }
export const SEVERITY_LABEL: Record<FindingSeverity, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' }
export const SEVERITIES: FindingSeverity[] = ['low', 'medium', 'high', 'critical']
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', critical: 'Critical' }
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'critical']
export const SUBMISSION_LABEL: Record<SubmissionStatus, string> = { accepted: 'Accepted', incorrect: 'Incorrect', already_solved: 'Already Solved', pending: 'Menunggu GRC', rejected: 'Ditolak GRC' }
export const DRILL_LABEL: Record<DrillStatus, string> = { not_started: 'Belum dimulai', running: 'Berjalan', paused: 'Dijeda', ended: 'Selesai' }
export const SCENARIO_STATUS_LABEL: Record<ScenarioStatus, string> = { planned: 'Direncanakan', active: 'Aktif', completed: 'Selesai' }
export const ATTACK_LABEL: Record<AttackType, string> = { rce: 'Remote Code Execution', lfi: 'Local File Inclusion', xss: 'Cross-Site Scripting' }
export const ATTACHMENT_LABEL: Record<AttachmentKind, string> = {
  log: 'File log', pcap: 'PCAP simulasi', alert: 'Alert monitoring', screenshot: 'Screenshot dashboard',
  report: 'Incident report', ioc: 'Threat intel indicators', document: 'Dokumen', other: 'Lainnya',
}

/** Kategori per divisi, dikunci pada kode tim (pentest / monitoring=SOC / grc). */
export const CATEGORIES: Record<string, string[]> = {
  pentest: ['RCE', 'LFI', 'XSS', 'Recon', 'WordPress', 'Exploitation'],
  monitoring: ['Log Analysis', 'Threat Detection', 'Incident Response', 'Threat Intelligence', 'SIEM Alerts', 'MITRE ATT&CK'],
  grc: ['ISO 27001', 'NIST Framework', 'Risk Assessment', 'Security Compliance'],
}

/** Indikator radar per divisi. */
export const SKILLS: Record<string, string[]> = {
  pentest: ['Vulnerability Identification', 'Exploitation', 'Validation', 'Documentation'],
  monitoring: ['Threat Detection', 'Log Analysis', 'Incident Identification', 'Response'],
  grc: ['Risk Assessment', 'Compliance Analysis', 'Control Evaluation', 'Documentation'],
}

export const DEFAULT_STATE: DrillState = { status: 'not_started', started_at: null, ended_at: null, updated_at: new Date(0).toISOString() }
