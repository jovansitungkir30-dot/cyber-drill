import type { Challenge, ChallengeInput, CtfDataset, Finding, FindingInput, FindingReview, Scenario, SubmitResult } from './types'

export type DrillAction = 'start' | 'pause' | 'resume' | 'end'

export interface CtfBackend {
  load(): Promise<CtfDataset>
  /** Validasi dilakukan di backend; klien tidak pernah menerima flag/hash. */
  submitFlag(challengeId: string, flag: string, note?: string): Promise<SubmitResult>
  /** Admin (verifikator): cek kebenaran flag TANPA mencatat submission atau memberi poin. */
  verifyFlag(challengeId: string, flag: string): Promise<boolean>
  /** GRC (atau admin): setujui atau tolak flag benar yang berstatus pending. Poin baru dihitung setelah disetujui. */
  reviewSubmission(id: string, approve: boolean): Promise<void>
  /** Tim Pentest mengajukan temuan kerentanan baru/zero-day. Dengan `id` milik sendiri berstatus need_info = revisi & ajukan ulang. */
  submitFinding(input: FindingInput, id?: string): Promise<Finding>
  /** Admin (verifikator): terima (dengan poin bonus), tolak, atau minta info tambahan. */
  reviewFinding(id: string, review: FindingReview): Promise<void>
  saveChallenge(input: ChallengeInput, isNew: boolean): Promise<void>
  deleteChallenge(id: string): Promise<void>
  saveScenario(s: Scenario): Promise<void>
  deleteScenario(id: string): Promise<void>
  setDrill(action: DrillAction): Promise<void>
  /** Panggil `cb` ketika data CTF berubah (realtime / sinkron antar tab). Mengembalikan fungsi berhenti. */
  subscribe(cb: () => void): () => void
}
export type { Challenge }
