// Backend CTF mode demo (localStorage). Meniru semantik RPC Supabase: validasi flag, rate limit, status drill,
// dan audit dilakukan di lapisan ini — UI tidak pernah menerima flag atau hash.
import { isTeamRole } from '../types'
import { AppError } from '../backend/types'
import { localDb, type LocalUser } from '../backend/local'
import { CATEGORIES, DEFAULT_STATE, SEVERITIES, SKILLS, type Challenge, type ChallengeInput, type CtfDataset, type Finding, type FindingInput, type FindingReview, type Scenario, type SubmitResult } from './types'
import { isValidFlagFormat, normalizeFlag, rateLimitWait, validateLabTarget } from './engine'
import { hashFlag, newSalt, safeEqual } from './hash'
import { buildCtfSeed } from './seed'
import type { CtfBackend, DrillAction } from './backend-types'
import { canReviewFindings, canSubmitFindings } from '../types'

const KEY = 'cds.ctf.v6'
const MAX_ATTACHMENT = 100_000

interface Secret { salt: string; hash: string }
interface CtfDb { data: CtfDataset; secrets: Record<string, Secret> }

const delay = () => new Promise((r) => setTimeout(r, 40))

async function readDb(): Promise<CtfDb> {
  const raw = localStorage.getItem(KEY)
  if (raw) { try { const d = JSON.parse(raw) as CtfDb; d.data.findings ??= []; return d } catch { /* reseed */ } }
  const { data, secrets } = buildCtfSeed(Date.now())
  const sec: Record<string, Secret> = {}
  for (const s of secrets) sec[s.challenge_id] = { salt: s.salt, hash: await hashFlag(s.salt, s.flag) }
  const db = { data, secrets: sec }
  localStorage.setItem(KEY, JSON.stringify(db))
  return db
}
const writeDb = (db: CtfDb) => localStorage.setItem(KEY, JSON.stringify(db))

const need = <T,>(v: T | undefined | null, msg: string): T => { if (v === undefined || v === null) throw new AppError(msg); return v }

function assertEditable(db: CtfDb) {
  if (db.data.state.status === 'ended') throw new AppError('Drill sudah berakhir. Skor dibekukan, challenge tidak dapat diubah.')
}

function validateChallenge(input: ChallengeInput, teamCode: string, isNew: boolean) {
  if (!input.title.trim()) throw new AppError('Nama challenge wajib diisi.')
  if (!input.code.trim()) throw new AppError('Kode challenge wajib diisi.')
  if (!CATEGORIES[teamCode]?.includes(input.category)) throw new AppError('Kategori tidak sesuai dengan divisi.')
  if (!SKILLS[teamCode]?.includes(input.skill)) throw new AppError('Indikator keahlian tidak sesuai dengan divisi.')
  if (!Number.isInteger(input.points) || input.points < 1 || input.points > 1000) throw new AppError('Poin harus bilangan bulat 1–1000.')
  const t = validateLabTarget(input.target)
  if (t) throw new AppError(t)
  if (input.attachments.some((a) => (a.content?.length ?? 0) > MAX_ATTACHMENT)) throw new AppError('Isi lampiran maksimal 100 KB.')
  if (input.flag !== undefined && input.flag !== '' && !isValidFlagFormat(input.flag))
    throw new AppError('Format flag harus FLAG{...} tanpa spasi (mis. FLAG{CYBER_DRILL_RCE_001}).')
  if (isNew && !input.flag) throw new AppError('Flag wajib diisi untuk challenge baru.')
}

function participantOf(u: LocalUser) {
  if (!isTeamRole(u.role) || !u.participant_id) throw new AppError('Hanya akun tim (Pentest/Monitoring/Audit) yang dapat mengirim flag. Admin bertindak sebagai verifikator.')
  return u.participant_id
}

const snapshot = (c: Challenge) => ({ code: c.code, title: c.title, points: c.points, difficulty: c.difficulty, published: c.published, scenario_id: c.scenario_id })

export const localCtf: CtfBackend = {
  async load() {
    await delay()
    const db = await readDb()
    const u = localDb.currentUser(localDb.read())
    if (canReviewFindings(u.role)) return db.data
    // Jawaban & catatan submission hanya untuk reviewer dan pemiliknya.
    const hideAnswers = db.data.submissions.map((s) => (s.participant_id === u.participant_id || (!s.answer && !s.note)) ? s : { ...s, answer: undefined, note: undefined })
    db.data.submissions = hideAnswers
    // Detail temuan hanya untuk pengaju & admin; tim lain hanya melihat temuan diterima tanpa isi (untuk perhitungan skor).
    const findings = db.data.findings.flatMap((f): Finding[] => {
      if (f.participant_id === u.participant_id) return [f]
      if (f.status !== 'accepted') return []
      return [{ ...f, title: 'Temuan diterima', target: '', description: '', steps: '', impact: '', reviewer_note: '' }]
    })
    return { ...db.data, findings }
  },

  async submitFinding(input: FindingInput, id?: string): Promise<Finding> {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    if (!canSubmitFindings(u.role) || !u.participant_id) throw new AppError('Hanya akun Penetration Tester dan SOC yang dapat mengajukan temuan.')
    const db = await readDb()
    const st = db.data.state.status
    if (st === 'not_started') throw new AppError('Drill belum dimulai.')
    if (st === 'paused') throw new AppError('Drill sedang dijeda. Pengajuan ditutup sementara.')
    if (st === 'ended') throw new AppError('Drill sudah berakhir. Pengajuan ditutup.')
    const title = input.title.trim(), description = input.description.trim(), steps = input.steps.trim(), impact = input.impact.trim()
    if (title.length < 5 || title.length > 150) throw new AppError('Judul temuan 5–150 karakter.')
    if (!SEVERITIES.includes(input.severity)) throw new AppError('Tingkat keparahan tidak valid.')
    if (!['zero_day', 'new_vuln'].includes(input.kind)) throw new AppError('Jenis temuan tidak valid.')
    const tErr = validateLabTarget(input.target)
    if (tErr) throw new AppError(tErr)
    if (!input.target.trim()) throw new AppError('Target lab wajib diisi.')
    if (description.length < 20) throw new AppError('Deskripsi minimal 20 karakter.')
    if (steps.length < 20) throw new AppError('Langkah reproduksi minimal 20 karakter agar GRC dapat memverifikasi.')
    if (!impact) throw new AppError('Dampak wajib diisi.')
    if ([title, description, steps, impact].some((x) => x.length > 8000)) throw new AppError('Isi terlalu panjang (maks 8000 karakter).')
    const mine = db.data.findings.filter((f) => f.participant_id === u.participant_id)
    const base = { kind: input.kind, title, severity: input.severity, target: input.target.trim(), description, steps, impact }
    let row: Finding
    if (id) {
      const old = need(mine.find((f) => f.id === id), 'Temuan tidak ditemukan.')
      if (old.status !== 'need_info') throw new AppError('Hanya temuan berstatus "Perlu info tambahan" yang dapat direvisi.')
      row = { ...old, ...base, status: 'pending', reviewed_at: null }
      db.data.findings[db.data.findings.findIndex((f) => f.id === id)] = row
    } else {
      if (mine.filter((f) => f.status === 'pending').length >= 10) throw new AppError('Maksimal 10 temuan menunggu verifikasi. Tunggu GRC memprosesnya.')
      row = { id: localDb.newId(), participant_id: u.participant_id, ...base, status: 'pending', points: 0, reviewer_note: '', created_at: new Date().toISOString(), reviewed_at: null }
      db.data.findings.push(row)
    }
    writeDb(db)
    localDb.log(mdb, u, { entity: 'findings', entity_id: row.id, action: id ? 'update' : 'insert', participant_id: u.participant_id, vulnerability_id: null,
      before: null, after: { title: row.title, severity: row.severity, status: row.status } })
    localDb.write(mdb)
    return row
  },

  async reviewFinding(id: string, review: FindingReview) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    if (!canReviewFindings(u.role)) throw new AppError('Hanya GRC atau Administrator yang dapat memverifikasi temuan.')
    const db = await readDb()
    assertEditable(db)
    const f = need(db.data.findings.find((x) => x.id === id), 'Temuan tidak ditemukan.')
    if (review.status === 'accepted' && (!Number.isInteger(review.points) || review.points < 1 || review.points > 1000)) throw new AppError('Poin bonus harus bilangan bulat 1–1000.')
    if (review.status !== 'accepted' && !review.note.trim()) throw new AppError('Catatan wajib diisi saat menolak atau meminta info tambahan.')
    const before = { status: f.status, points: f.points }
    f.status = review.status
    f.points = review.status === 'accepted' ? review.points : 0
    f.reviewer_note = review.note.trim()
    f.reviewed_at = new Date().toISOString()
    writeDb(db)
    localDb.log(mdb, u, { entity: 'findings', entity_id: f.id, action: 'update', participant_id: f.participant_id, vulnerability_id: null,
      before, after: { title: f.title, status: f.status, points: f.points } })
    localDb.write(mdb)
  },

  async submitFlag(challengeId, flag, note): Promise<SubmitResult> {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    const pid = participantOf(u)
    const db = await readDb()
    const { state } = db.data
    if (state.status === 'not_started') throw new AppError('Drill belum dimulai.')
    if (state.status === 'paused') throw new AppError('Drill sedang dijeda. Submission ditutup sementara.')
    if (state.status === 'ended') throw new AppError('Drill sudah berakhir. Submission ditutup.')

    const ch = need(db.data.challenges.find((c) => c.id === challengeId), 'Challenge tidak ditemukan.')
    const part = need(mdb.participants.find((p) => p.id === pid), 'Peserta tidak ditemukan.')
    const myTeam = mdb.teams.find((t) => t.id === part.team_id)
    if (!ch.published || ch.team_id !== part.team_id || myTeam?.code !== u.role) throw new AppError('Challenge tidak tersedia untuk Anda.')

    const mine = db.data.submissions.filter((s) => s.participant_id === pid)
    const now = Date.now()
    const wait = rateLimitWait(mine, challengeId, now)
    if (wait > 0) throw new AppError(`Terlalu banyak percobaan salah. Coba lagi dalam ${wait} detik.`)

    const cleanNote = (note ?? '').trim()
    if (cleanNote.length > 1000) throw new AppError('Catatan maksimal 1000 karakter.')
    const record = (status: 'pending' | 'incorrect' | 'already_solved') => {
      db.data.submissions.push({ id: localDb.newId(), challenge_id: challengeId, participant_id: pid, status, at: new Date(now).toISOString(),
        ...(status === 'pending' ? { answer: normalizeFlag(flag), ...(cleanNote ? { note: cleanNote } : {}) } : {}) })
      writeDb(db)
    }

    if (mine.some((s) => s.challenge_id === challengeId && s.status === 'accepted')) {
      record('already_solved')
      return { status: 'already_solved', message: 'Challenge ini sudah Anda selesaikan. Tidak ada poin tambahan.', points: 0 }
    }
    if (mine.some((s) => s.challenge_id === challengeId && s.status === 'pending')) {
      record('already_solved')
      return { status: 'already_solved', message: 'Flag Anda untuk challenge ini sudah benar dan sedang menunggu persetujuan GRC.', points: 0 }
    }
    const secret = need(db.secrets[challengeId], 'Flag challenge belum dikonfigurasi.')
    const ok = safeEqual(await hashFlag(secret.salt, normalizeFlag(flag)), secret.hash)
    record(ok ? 'pending' : 'incorrect')
    if (!ok) return { status: 'incorrect', message: 'Incorrect Flag. Coba lagi.', points: 0 }
    localDb.log(mdb, u, {
      entity: 'solves', entity_id: challengeId, action: 'insert', participant_id: pid, vulnerability_id: null, before: null,
      after: { challenge: ch.code, points: ch.points, participant: part.name, status: 'pending' },
    })
    localDb.write(mdb)
    return { status: 'pending', message: `Flag benar! Menunggu persetujuan GRC — +${ch.points} poin setelah disetujui.`, points: 0 }
  },

  async reviewSubmission(id: string, approve: boolean) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    if (!canReviewFindings(u.role)) throw new AppError('Hanya GRC atau Administrator yang dapat menyetujui submission.')
    const db = await readDb()
    assertEditable(db)
    const s = need(db.data.submissions.find((x) => x.id === id), 'Submission tidak ditemukan.')
    if (s.status !== 'pending') throw new AppError('Submission ini sudah diproses.')
    if (approve && db.data.submissions.some((x) => x.participant_id === s.participant_id && x.challenge_id === s.challenge_id && x.status === 'accepted'))
      throw new AppError('Peserta ini sudah memiliki submission yang disetujui untuk challenge tersebut.')
    s.status = approve ? 'accepted' : 'rejected'
    writeDb(db)
    localDb.log(mdb, u, { entity: 'solves', entity_id: s.challenge_id, action: 'update', participant_id: s.participant_id, vulnerability_id: null,
      before: { status: 'pending' }, after: { status: s.status } })
    localDb.write(mdb)
  },

  async verifyFlag(challengeId, flag) {
    await delay()
    const mdb = localDb.read()
    localDb.requireAdmin(localDb.currentUser(mdb))
    const db = await readDb()
    const secret = need(db.secrets[challengeId], 'Flag challenge belum dikonfigurasi.')
    return safeEqual(await hashFlag(secret.salt, normalizeFlag(flag)), secret.hash)
  },

  async saveChallenge(input, isNew) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    localDb.requireAdmin(u)
    const db = await readDb()
    assertEditable(db)
    const team = need(mdb.teams.find((t) => t.id === input.team_id), 'Divisi tidak ditemukan.')
    validateChallenge(input, team.code, isNew)
    if (db.data.challenges.some((c) => c.id !== input.id && c.code.toLowerCase() === input.code.trim().toLowerCase()))
      throw new AppError(`Kode "${input.code}" sudah digunakan.`)
    if (input.scenario_id && !db.data.scenarios.some((s) => s.id === input.scenario_id)) throw new AppError('Skenario tidak ditemukan.')

    const { flag, ...rest } = input
    const idx = db.data.challenges.findIndex((c) => c.id === input.id)
    const old = idx >= 0 ? db.data.challenges[idx] : null
    const row: Challenge = {
      ...rest, code: rest.code.trim(), title: rest.title.trim(), description: rest.description.trim(), target: rest.target.trim(),
      hints: rest.hints.map((h) => h.trim()).filter(Boolean), created_at: old?.created_at ?? new Date().toISOString(),
    }
    if (idx >= 0) db.data.challenges[idx] = row; else db.data.challenges.push(row)
    let rotated = false
    if (flag) {
      const salt = newSalt()
      db.secrets[row.id] = { salt, hash: await hashFlag(salt, normalizeFlag(flag)) }
      rotated = !isNew
    }
    writeDb(db)
    localDb.log(mdb, u, {
      entity: 'challenges', entity_id: row.id, action: old ? 'update' : 'insert', participant_id: null, vulnerability_id: null,
      before: old ? snapshot(old) : null, after: { ...snapshot(row), ...(rotated ? { flag: 'diganti' } : {}) },
    })
    localDb.write(mdb)
  },

  async deleteChallenge(id) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    localDb.requireAdmin(u)
    const db = await readDb()
    assertEditable(db)
    const old = db.data.challenges.find((c) => c.id === id)
    if (!old) return
    db.data.challenges = db.data.challenges.filter((c) => c.id !== id)
    db.data.submissions = db.data.submissions.filter((s) => s.challenge_id !== id)
    delete db.secrets[id]
    writeDb(db)
    localDb.log(mdb, u, { entity: 'challenges', entity_id: id, action: 'delete', participant_id: null, vulnerability_id: null, before: snapshot(old), after: null })
    localDb.write(mdb)
  },

  async saveScenario(s: Scenario) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    localDb.requireAdmin(u)
    const db = await readDb()
    assertEditable(db)
    if (!s.name.trim() || !s.code.trim()) throw new AppError('Kode dan nama skenario wajib diisi.')
    if (db.data.scenarios.some((x) => x.id !== s.id && x.code.toLowerCase() === s.code.trim().toLowerCase())) throw new AppError('Kode skenario sudah digunakan.')
    const idx = db.data.scenarios.findIndex((x) => x.id === s.id)
    const old = idx >= 0 ? db.data.scenarios[idx] : null
    if (idx >= 0) db.data.scenarios[idx] = s; else db.data.scenarios.push(s)
    writeDb(db)
    localDb.log(mdb, u, { entity: 'scenarios', entity_id: s.id, action: old ? 'update' : 'insert', participant_id: null, vulnerability_id: null,
      before: old as unknown as Record<string, unknown> | null, after: s as unknown as Record<string, unknown> })
    localDb.write(mdb)
  },

  async deleteScenario(id) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    localDb.requireAdmin(u)
    const db = await readDb()
    assertEditable(db)
    const old = db.data.scenarios.find((x) => x.id === id)
    if (!old) return
    db.data.scenarios = db.data.scenarios.filter((x) => x.id !== id)
    db.data.challenges.forEach((c) => { if (c.scenario_id === id) c.scenario_id = null })
    writeDb(db)
    localDb.log(mdb, u, { entity: 'scenarios', entity_id: id, action: 'delete', participant_id: null, vulnerability_id: null, before: old as unknown as Record<string, unknown>, after: null })
    localDb.write(mdb)
  },

  async setDrill(action: DrillAction) {
    await delay()
    const mdb = localDb.read()
    const u = localDb.currentUser(mdb)
    localDb.requireAdmin(u)
    const db = await readDb()
    const st = db.data.state ?? DEFAULT_STATE
    const t = new Date().toISOString()
    const next = { ...st, updated_at: t }
    if (action === 'start') {
      if (st.status !== 'not_started') throw new AppError('Drill sudah dimulai.')
      if (!db.data.challenges.some((c) => c.published)) throw new AppError('Terbitkan minimal satu challenge sebelum memulai drill.')
      Object.assign(next, { status: 'running', started_at: t })
    } else if (action === 'pause') {
      if (st.status !== 'running') throw new AppError('Hanya drill yang berjalan yang dapat dijeda.')
      next.status = 'paused'
    } else if (action === 'resume') {
      if (st.status !== 'paused') throw new AppError('Drill tidak sedang dijeda.')
      next.status = 'running'
    } else {
      if (st.status === 'not_started' || st.status === 'ended') throw new AppError('Drill belum berjalan atau sudah berakhir.')
      Object.assign(next, { status: 'ended', ended_at: t })
    }
    db.data.state = next
    writeDb(db)
    localDb.log(mdb, u, { entity: 'ctf_state', entity_id: 'drill', action: 'update', participant_id: null, vulnerability_id: null,
      before: { status: st.status }, after: { status: next.status } })
    localDb.write(mdb)
  },

  subscribe(cb) {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb() }
    window.addEventListener('storage', onStorage)
    const timer = setInterval(cb, 5000)
    return () => { window.removeEventListener('storage', onStorage); clearInterval(timer) }
  },
}
