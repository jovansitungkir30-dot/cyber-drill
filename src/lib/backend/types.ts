import type { AuditEntry, Dataset, EvaluationInput, Participant, Profile, Settings, Team, Vulnerability } from '../types'

export type EntityMap = {
  teams: Team
  participants: Participant
  vulnerabilities: Vulnerability
  profiles: Profile
}
export type EntityName = keyof EntityMap

export interface Backend {
  mode: 'local' | 'supabase'
  getSession(): Promise<Profile | null>
  signIn(email: string, password: string): Promise<Profile>
  /** Pendaftaran mandiri (Supabase). Akun baru menunggu aktivasi admin. */
  signUp(email: string, password: string, fullName: string): Promise<{ pending: boolean }>
  signOut(): Promise<void>
  loadAll(): Promise<Dataset>
  save<K extends EntityName>(entity: K, row: EntityMap[K]): Promise<void>
  remove(entity: Exclude<EntityName, 'profiles'>, id: string): Promise<void>
  saveEvaluations(items: EvaluationInput[]): Promise<void>
  saveSettings(patch: Partial<Settings>): Promise<void>
  /** Hanya mode lokal: admin membuat akun evaluator dengan password. */
  createUser?(user: Omit<Profile, 'id'>, password: string): Promise<void>
}

export type { AuditEntry }

export class AppError extends Error {}
