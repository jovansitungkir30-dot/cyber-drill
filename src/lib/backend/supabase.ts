import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isTeamRole } from '../types'
import { effectivePoints } from '../scoring'
import { DEFAULT_SETTINGS, type AuditEntry, type Dataset, type Evaluation, type Profile, type Settings } from '../types'
import { AppError, type Backend, type EntityMap, type EntityName } from './types'

export const supabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)

let client: SupabaseClient | null = null
const sb = () => (client ??= createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string))

export const supabaseClient = sb
export function fail(err: { message: string; code?: string } | null): void {
  if (!err) return
  if (err.code === '23505') throw new AppError('Data duplikat: kode/ID sudah digunakan atau penilaian sudah ada.')
  if (err.code === '23503') throw new AppError('Data masih dipakai oleh data lain dan tidak dapat dihapus.')
  if (err.code === '42501') throw new AppError('Anda tidak memiliki akses untuk aksi ini.')
  throw new AppError(err.message)
}

async function fetchProfile(id: string): Promise<Profile | null> {
  const { data, error } = await sb().from('profiles').select('*').eq('id', id).maybeSingle()
  fail(error)
  return (data as Profile | null) ?? null
}

export const supabaseBackend: Backend = {
  mode: 'supabase',

  async getSession() {
    const { data } = await sb().auth.getSession()
    return data.session ? fetchProfile(data.session.user.id) : null
  },

  async signIn(email, password) {
    const { data, error } = await sb().auth.signInWithPassword({ email, password })
    if (error) throw new AppError(error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message)
    const profile = await fetchProfile(data.user.id)
    if (!profile) throw new AppError('Profil pengguna tidak ditemukan. Pastikan schema.sql sudah dijalankan.')
    return profile
  },

  async signUp(email, password, fullName) {
    const { data, error } = await sb().auth.signUp({ email, password, options: { data: { full_name: fullName } } })
    if (error) throw new AppError(error.message)
    return { pending: !data.session }
  },

  async signOut() { await sb().auth.signOut() },

  async loadAll(): Promise<Dataset> {
    const q = (t: string) => sb().from(t).select('*')
    const [teams, profiles, participants, vulns, evals, settings, audit] = await Promise.all([
      q('teams').order('name'),
      q('profiles').order('full_name'),
      q('participants').order('code'),
      q('vulnerabilities').order('code'),
      q('evaluations'),
      q('settings'),
      q('audit_log').order('at', { ascending: false }).limit(1000),
    ])
    for (const r of [teams, profiles, participants, vulns, evals, settings, audit]) fail(r.error)

    const cfg: Settings = { ...DEFAULT_SETTINGS }
    for (const row of (settings.data ?? []) as { key: keyof Settings; value: never }[]) cfg[row.key] = row.value
    return {
      teams: teams.data as Dataset['teams'],
      profiles: profiles.data as Profile[],
      participants: participants.data as Dataset['participants'],
      vulnerabilities: (vulns.data as Dataset['vulnerabilities']).map((v) => ({ ...v, max_points: Number(v.max_points) })),
      evaluations: (evals.data as Evaluation[]).map((e) => ({ ...e, points: Number(e.points) })),
      settings: cfg,
      audit: ((audit.data ?? []) as (AuditEntry & { id: number })[]).map((a) => ({ ...a, id: String(a.id) })),
    }
  },

  async save<K extends EntityName>(entity: K, row: EntityMap[K]) {
    if (entity === 'profiles') {
      const p = row as Profile
      const { error } = await sb().from('profiles').update({
        full_name: p.full_name, role: p.role, team_ids: p.team_ids, active: p.active,
        participant_id: isTeamRole(p.role) ? p.participant_id ?? null : null,
      }).eq('id', p.id)
      return fail(error)
    }
    const { error } = await sb().from(entity).upsert(row)
    fail(error)
  },

  async remove(entity, id) {
    const { error } = await sb().from(entity).delete().eq('id', id)
    fail(error)
  },

  async saveEvaluations(items) {
    if (!items.length) return
    const ids = items.map((i) => i.vulnerability_id)
    const { data: vs, error: ve } = await sb().from('vulnerabilities').select('id,max_points,scoring_mode').in('id', ids)
    fail(ve)
    const vm = new Map((vs ?? []).map((v) => [v.id as string, v as { max_points: number; scoring_mode: 'binary' | 'partial' }]))
    const rows = items.map((i) => {
      const v = vm.get(i.vulnerability_id)
      if (!v) throw new AppError('Kerentanan tidak ditemukan.')
      return { ...i, points: effectivePoints({ max_points: Number(v.max_points), scoring_mode: v.scoring_mode }, i.status, i.points) }
    })
    // Trigger database tetap menjadi sumber kebenaran (clamp, evaluator_id, completed_at).
    const { error } = await sb().from('evaluations').upsert(rows, { onConflict: 'participant_id,vulnerability_id' })
    fail(error)
  },

  async saveSettings(patch) {
    const rows = Object.entries(patch).map(([key, value]) => ({ key, value }))
    const { error } = await sb().from('settings').upsert(rows)
    fail(error)
  },
}
