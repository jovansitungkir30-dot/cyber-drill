import { effectivePoints, isRelevant } from '../scoring'
import { isTeamRole, type Role } from '../types'
import { buildSeed, SEED_PASSWORDS, seedParticipantUsers } from '../seed'
import type {
  AuditEntry, Dataset, Evaluation, EvaluationInput, Participant, Profile, Settings, Vulnerability,
} from '../types'
import { AppError, type Backend, type EntityMap, type EntityName } from './types'

const DB_KEY = 'cds.db.v2'
const SESSION_KEY = 'cds.session.v1'

interface LocalUser extends Profile { password: string }
interface LocalDb extends Omit<Dataset, 'profiles'> { users: LocalUser[] }

const delay = () => new Promise((r) => setTimeout(r, 60))
const now = () => new Date().toISOString()
const newId = () => crypto.randomUUID()

function seedDb(): LocalDb {
  const { profiles, ...rest } = buildSeed()
  return {
    ...rest,
    users: [...profiles, ...seedParticipantUsers(rest.participants)].map((p) => ({ ...p, password: SEED_PASSWORDS[p.role] })),
  }
}

function read(): LocalDb {
  const raw = localStorage.getItem(DB_KEY)
  if (raw) {
    try {
      const db = JSON.parse(raw) as LocalDb
      // Migrasi: DB lama (sebelum modul CTF) belum punya akun peserta.
      // Migrasi role lama 'participant' → role tim sesuai divisi peserta.
      for (const u of db.users) {
        if ((u.role as string) === 'participant') {
          const t = db.teams.find((x) => x.id === db.participants.find((p) => p.id === u.participant_id)?.team_id)
          u.role = (t?.code ?? 'pentest') as Role
        }
      }
      // Migrasi ke 4 role: hapus role evaluator & akun demo per-peserta lama, pastikan tiga akun tim ada.
      const before = db.users.length
      db.users = db.users.filter((u) => (u.role as string) !== 'evaluator' && !/^(pt|mn|gr)-\d+@cyberdrill\.local$/.test(u.email))
      let changed = db.users.length !== before
      for (const u of seedParticipantUsers(db.participants)) {
        if (!db.users.some((x) => x.email === u.email)) { db.users.push({ ...u, password: SEED_PASSWORDS[u.role] }); changed = true }
      }
      if (changed) localStorage.setItem(DB_KEY, JSON.stringify(db))
      return db
    } catch { /* fallthrough: reseed */ }
  }
  const db = seedDb()
  localStorage.setItem(DB_KEY, JSON.stringify(db))
  return db
}
const write = (db: LocalDb) => localStorage.setItem(DB_KEY, JSON.stringify(db))
const stripPw = ({ password: _p, ...p }: LocalUser): Profile => p

function currentUser(db: LocalDb): LocalUser {
  const id = localStorage.getItem(SESSION_KEY)
  const u = db.users.find((x) => x.id === id && x.active)
  if (!u) throw new AppError('Sesi berakhir, silakan login kembali.')
  return u
}
function requireAdmin(u: LocalUser) {
  if (u.role !== 'admin') throw new AppError('Aksi ini hanya dapat dilakukan Administrator.')
}
function log(db: LocalDb, u: LocalUser, e: Omit<AuditEntry, 'id' | 'at' | 'actor_id' | 'actor_name'>) {
  db.audit.unshift({ id: newId(), at: now(), actor_id: u.id, actor_name: u.full_name, ...e })
  if (db.audit.length > 2000) db.audit.length = 2000
}

const TABLE: Record<EntityName, 'teams' | 'participants' | 'vulnerabilities' | 'users'> = {
  teams: 'teams', participants: 'participants', vulnerabilities: 'vulnerabilities', profiles: 'users',
}

export const localBackend: Backend = {
  mode: 'local',

  async getSession() {
    await delay()
    const db = read()
    const u = db.users.find((x) => x.id === localStorage.getItem(SESSION_KEY))
    return u ? stripPw(u) : null
  },

  async signIn(email, password) {
    await delay()
    const u = read().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
    if (!u || u.password !== password) throw new AppError('Email atau password salah.')
    if (!u.active) throw new AppError('Akun dinonaktifkan. Hubungi administrator.')
    localStorage.setItem(SESSION_KEY, u.id)
    return stripPw(u)
  },

  async signUp() { throw new AppError('Pendaftaran mandiri hanya tersedia pada mode Supabase.') },

  async signOut() { localStorage.removeItem(SESSION_KEY) },

  async loadAll() {
    await delay()
    const db = read()
    const u = currentUser(db)
    const myTeams = new Set(u.team_ids)
    const partTeam = new Map(db.participants.map((p) => [p.id, p.team_id]))
    return {
      teams: db.teams, participants: db.participants, vulnerabilities: db.vulnerabilities,
      evaluations: db.evaluations, settings: db.settings,
      // Peserta hanya melihat profilnya sendiri; daftar akun lain tidak relevan baginya.
      profiles: db.users.filter((x) => !isTeamRole(u.role) || x.id === u.id).map(stripPw),
      // Evaluator hanya melihat riwayat penilaian untuk tim yang menjadi tanggung jawabnya.
      audit: u.role === 'admin' ? db.audit : isTeamRole(u.role) ? []
        : db.audit.filter((a) => a.entity === 'evaluations' && a.participant_id && myTeams.has(partTeam.get(a.participant_id) ?? '')),
    }
  },

  async save<K extends EntityName>(entity: K, row: EntityMap[K]) {
    await delay()
    const db = read()
    const u = currentUser(db)
    requireAdmin(u)
    const key = TABLE[entity]
    const list = db[key] as unknown as { id: string }[]

    if (entity === 'participants' && !db.teams.some((t) => t.id === (row as Participant).team_id))
      throw new AppError('Tim tidak ditemukan.')
    if (entity === 'participants' || entity === 'vulnerabilities') {
      const code = (row as Participant | Vulnerability).code.trim().toLowerCase()
      if (list.some((x) => x.id !== row.id && (x as unknown as { code: string }).code.trim().toLowerCase() === code))
        throw new AppError(`Kode "${(row as Participant).code}" sudah digunakan.`)
    }
    if (entity === 'teams') {
      const code = (row as { code: string }).code.trim().toLowerCase()
      if (list.some((x) => x.id !== row.id && (x as unknown as { code: string }).code.toLowerCase() === code))
        throw new AppError('Kode tim sudah digunakan.')
    }

    const idx = list.findIndex((x) => x.id === row.id)
    const before = idx >= 0 ? (list[idx] as unknown as Record<string, unknown>) : null
    if (entity === 'profiles') {
      if (idx < 0) throw new AppError('Pengguna tidak ditemukan.')
      const old = db.users[idx]
      if (old.id === u.id && (row as Profile).role !== 'admin') throw new AppError('Anda tidak dapat menurunkan peran akun sendiri.')
      db.users[idx] = { ...old, ...(row as Profile) }
      log(db, u, { entity, entity_id: row.id, action: 'update', participant_id: null, vulnerability_id: null,
        before: stripPw(old) as unknown as Record<string, unknown>, after: row as unknown as Record<string, unknown> })
    } else {
      if (idx >= 0) list[idx] = row; else list.push(row)
      log(db, u, { entity, entity_id: row.id, action: idx >= 0 ? 'update' : 'insert',
        participant_id: null, vulnerability_id: null, before, after: row as unknown as Record<string, unknown> })
    }
    write(db)
  },

  async remove(entity, id) {
    await delay()
    const db = read()
    const u = currentUser(db)
    requireAdmin(u)
    const key = TABLE[entity] as 'teams' | 'participants' | 'vulnerabilities'
    const list = db[key] as unknown as { id: string }[]
    const idx = list.findIndex((x) => x.id === id)
    if (idx < 0) return
    if (entity === 'teams' && (db.participants.some((p) => p.team_id === id) || db.vulnerabilities.some((v) => v.team_id === id)))
      throw new AppError('Tim masih memiliki peserta atau kerentanan. Pindahkan/hapus terlebih dahulu.')
    const [removed] = list.splice(idx, 1)
    if (entity === 'participants') db.evaluations = db.evaluations.filter((e) => e.participant_id !== id)
    if (entity === 'vulnerabilities') db.evaluations = db.evaluations.filter((e) => e.vulnerability_id !== id)
    log(db, u, { entity, entity_id: id, action: 'delete', participant_id: null, vulnerability_id: null,
      before: removed as unknown as Record<string, unknown>, after: null })
    write(db)
  },

  async saveEvaluations(items: EvaluationInput[]) {
    await delay()
    const db = read()
    const u = currentUser(db)
    if (isTeamRole(u.role)) throw new AppError('Peserta tidak dapat memberi penilaian.')
    // Validasi semua dulu agar penyimpanan atomik (semua atau tidak sama sekali).
    const prepared = items.map((it) => {
      const p = db.participants.find((x) => x.id === it.participant_id)
      const v = db.vulnerabilities.find((x) => x.id === it.vulnerability_id)
      if (!p || !v) throw new AppError('Peserta atau kerentanan tidak ditemukan.')
      if (u.role !== 'admin' && !u.team_ids.includes(p.team_id)) throw new AppError(`Anda tidak bertanggung jawab atas peserta ${p.name}.`)
      if (!isRelevant(v, p)) throw new AppError(`${v.name} tidak berlaku untuk ${p.name}.`)
      return { it, p, v, points: effectivePoints(v, it.status, it.points) }
    })
    for (const { it, v, points } of prepared) {
      const idx = db.evaluations.findIndex((e) => e.participant_id === it.participant_id && e.vulnerability_id === it.vulnerability_id)
      const old = idx >= 0 ? db.evaluations[idx] : null
      const changed = !old || old.status !== it.status || old.points !== points
        || old.notes !== it.notes || old.evidence_url !== it.evidence_url
      if (!changed) continue
      const next: Evaluation = {
        id: old?.id ?? newId(), participant_id: it.participant_id, vulnerability_id: it.vulnerability_id,
        status: it.status, points, notes: it.notes.trim(), evidence_url: it.evidence_url.trim(), evaluator_id: u.id,
        completed_at: it.status === 'completed' ? (old?.status === 'completed' && old.completed_at ? old.completed_at : now()) : null,
        updated_at: now(),
      }
      if (idx >= 0) db.evaluations[idx] = next; else db.evaluations.push(next)
      const snap = (e: Evaluation | null) => e && { status: e.status, points: e.points, notes: e.notes, evidence_url: e.evidence_url }
      log(db, u, { entity: 'evaluations', entity_id: next.id, action: old ? 'update' : 'insert',
        participant_id: it.participant_id, vulnerability_id: v.id, before: snap(old), after: snap(next) })
    }
    write(db)
  },

  async saveSettings(patch: Partial<Settings>) {
    await delay()
    const db = read()
    const u = currentUser(db)
    requireAdmin(u)
    const before = { ...db.settings }
    db.settings = { ...db.settings, ...patch }
    log(db, u, { entity: 'settings', entity_id: 'settings', action: 'update', participant_id: null, vulnerability_id: null,
      before: before as unknown as Record<string, unknown>, after: db.settings as unknown as Record<string, unknown> })
    write(db)
  },

  async createUser(user, password) {
    await delay()
    const db = read()
    const u = currentUser(db)
    requireAdmin(u)
    if (password.length < 6) throw new AppError('Password minimal 6 karakter.')
    if (db.users.some((x) => x.email.toLowerCase() === user.email.toLowerCase())) throw new AppError('Email sudah terdaftar.')
    const created: LocalUser = { ...user, id: newId(), password }
    db.users.push(created)
    log(db, u, { entity: 'profiles', entity_id: created.id, action: 'insert', participant_id: null, vulnerability_id: null,
      before: null, after: stripPw(created) as unknown as Record<string, unknown> })
    write(db)
  },
}

/** Akses DB lokal untuk modul CTF (sesi, peran, audit). */
export const localDb = { read, write, currentUser, requireAdmin, log, now, newId }
export type { LocalUser, LocalDb }

/** Mengembalikan data demo ke kondisi awal (hanya mode lokal). */
export function resetLocalDemo() {
  localStorage.removeItem('cds.ctf.v2')
  localStorage.removeItem(DB_KEY)
  localStorage.removeItem(SESSION_KEY)
}
