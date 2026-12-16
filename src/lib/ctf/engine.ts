// Mesin skor & analitik CTF. Fungsi murni (tanpa I/O) agar dapat diuji dan dipakai ulang oleh dashboard, leaderboard, dan laporan.
import type { Participant, Team } from '../types'
import { round2 } from '../scoring'
import { DIFFICULTIES, SKILLS, type Challenge, type Difficulty, type Finding, type Scenario, type Submission } from './types'

/* ------------------------------------------------------------------ validasi */

export const FLAG_PATTERN = /^FLAG\{[\x21-\x7a\x7c\x7e]{1,150}\}$/
export const normalizeFlag = (s: string) => s.trim()
export const isValidFlagFormat = (s: string) => FLAG_PATTERN.test(normalizeFlag(s))

/** Jawaban teks bebas (tanpa format FLAG{...}), 1–200 karakter. */
export const isValidAnswer = (s: string) => s.trim().length >= 1 && s.trim().length <= 200
/** Normalisasi pencocokan: abaikan huruf besar/kecil, spasi berlebih, spasi di sekitar koma/strip, dan garis miring akhir. Harus sama dengan ctf_norm_answer di SQL. */
export const normalizeAnswer = (s: string) => s.trim().toLowerCase().replace(/\s*([,-])\s*/g, '$1').replace(/\s+/g, ' ').replace(/\/+$/, '')

/**
 * Target simulasi hanya boleh berupa host lab: localhost, IP privat/loopback, atau domain internal
 * (.lab/.local/.internal/.test/.example/.localhost). Mencegah challenge diarahkan ke sistem produksi/publik.
 * Mengembalikan pesan error atau null jika valid (string kosong dianggap valid = tanpa target).
 */
export function validateLabTarget(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  let u: URL
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `http://${s}`) } catch { return 'Format target tidak valid.' }
  if (!['http:', 'https:', 'ssh:', 'tcp:'].includes(u.protocol)) return 'Protokol target tidak didukung.'
  const h = u.hostname.toLowerCase()
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
    const priv = a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    return priv ? null : 'Target harus berada di jaringan lab (IP privat). Jangan arahkan ke sistem publik/produksi.'
  }
  if (h === 'localhost' || h === '[::1]' || /\.(lab|local|internal|test|example|localhost)$/.test(h)) return null
  return 'Target harus host lab (localhost, IP privat, atau domain .lab/.local/.internal/.test). Jangan arahkan ke sistem publik/produksi.'
}

export interface RateLimitConfig { perChallenge: number; perWindow: number; windowMs: number }
export const RATE_LIMIT: RateLimitConfig = { perChallenge: 5, perWindow: 15, windowMs: 60_000 }

/**
 * Hitung sisa detik penguncian (0 = boleh). Hanya percobaan Incorrect yang dihitung
 * sehingga peserta yang benar tidak pernah terkunci.
 */
export function rateLimitWait(
  recent: Pick<Submission, 'challenge_id' | 'status' | 'at'>[], challengeId: string, nowMs: number, cfg = RATE_LIMIT,
): number {
  const bad = recent.filter((s) => s.status === 'incorrect' && nowMs - Date.parse(s.at) < cfg.windowMs)
  const wait = (list: typeof bad, limit: number) => {
    if (list.length < limit) return 0
    const oldestCounted = list.map((s) => Date.parse(s.at)).sort((a, b) => b - a)[limit - 1]
    return Math.ceil((oldestCounted + cfg.windowMs - nowMs) / 1000)
  }
  return Math.max(wait(bad.filter((s) => s.challenge_id === challengeId), cfg.perChallenge), wait(bad, cfg.perWindow))
}

/* --------------------------------------------------------------------- skor */

export interface SolveMap { get(participantId: string): Map<string, string> | undefined }

/** participant → (challenge → waktu solve pertama). Submission accepted pertama menang. */
export function buildSolves(subs: Submission[]): Map<string, Map<string, string>> {
  const m = new Map<string, Map<string, string>>()
  for (const s of subs) {
    if (s.status !== 'accepted') continue
    let inner = m.get(s.participant_id)
    if (!inner) m.set(s.participant_id, (inner = new Map()))
    const prev = inner.get(s.challenge_id)
    if (!prev || s.at < prev) inner.set(s.challenge_id, s.at)
  }
  return m
}

/** Challenge yang dihitung: terbit. Peserta hanya bersaing pada challenge divisinya. */
export const scoredChallenges = (challenges: Challenge[]) => challenges.filter((c) => c.published)

export interface CtfScore {
  participant: Participant
  /** Total = poin challenge + bonus temuan. */
  points: number
  /** Bonus dari temuan kerentanan baru yang diterima admin. */
  bonus: number
  findings: number
  max: number
  pct: number
  solved: number
  total: number
  lastSolveAt: string | null
  attempts: number
  incorrect: number
}
export interface RankedCtfScore extends CtfScore { rank: number }

export function scoreParticipant(
  p: Participant, challenges: Challenge[], solves: Map<string, Map<string, string>>, subs: Submission[] = [], findings: Finding[] = [],
): CtfScore {
  const mine = scoredChallenges(challenges).filter((c) => c.team_id === p.team_id)
  const got = solves.get(p.id)
  let points = 0, solved = 0, last: string | null = null
  for (const c of mine) {
    const at = got?.get(c.id)
    if (!at) continue
    points += c.points; solved++
    if (!last || at > last) last = at
  }
  const max = mine.reduce((a, c) => a + c.points, 0)
  const own = subs.filter((s) => s.participant_id === p.id)
  const accepted = findings.filter((f) => f.participant_id === p.id && f.status === 'accepted')
  const bonus = accepted.reduce((a, f) => a + f.points, 0)
  return {
    participant: p, points: round2(points + bonus), bonus: round2(bonus), findings: accepted.length, max: round2(max), pct: max > 0 ? round2((points / max) * 100) : 0, // pct hanya dari challenge; bonus tidak melampaui 100%
   
    solved, total: mine.length, lastSolveAt: last, attempts: own.length, incorrect: own.filter((s) => s.status === 'incorrect').length,
  }
}

/** Skor tiap peserta aktif. */
export function computeScores(participants: Participant[], challenges: Challenge[], subs: Submission[], findings: Finding[] = []): CtfScore[] {
  const solves = buildSolves(subs)
  return participants.filter((p) => p.status === 'active').map((p) => scoreParticipant(p, challenges, solves, subs, findings))
}

/** Urut: poin ↓, lalu solve terakhir paling awal ↑ (aturan CTFd). Seri penuh berbagi peringkat. */
export function rankCtf(scores: CtfScore[]): RankedCtfScore[] {
  const sorted = [...scores].sort((a, b) =>
    b.points - a.points
    || (a.lastSolveAt ?? '9').localeCompare(b.lastSolveAt ?? '9')
    || a.participant.name.localeCompare(b.participant.name))
  const out: RankedCtfScore[] = []
  sorted.forEach((s, i) => {
    const prev = out[i - 1]
    const tie = prev && prev.points === s.points && prev.lastSolveAt === s.lastSolveAt
    out.push({ ...s, rank: tie ? prev.rank : i + 1 })
  })
  return out
}

/* --------------------------------------------------------------- agregasi */

export interface ChallengeStat { challenge: Challenge; solvers: number; eligible: number; rate: number; attempts: number }

export function challengeStats(challenges: Challenge[], participants: Participant[], subs: Submission[]): ChallengeStat[] {
  const active = participants.filter((p) => p.status === 'active')
  return challenges.map((c) => {
    const eligible = active.filter((p) => p.team_id === c.team_id).length
    const solvers = new Set(subs.filter((s) => s.challenge_id === c.id && s.status === 'accepted').map((s) => s.participant_id)).size
    return { challenge: c, solvers, eligible, rate: eligible ? (solvers / eligible) * 100 : 0,
      attempts: subs.filter((s) => s.challenge_id === c.id).length }
  })
}

export interface TeamStat {
  team: Team; participants: number; points: number; max: number; pct: number; solved: number; possible: number
  submissions: number; accepted: number; incorrect: number
}

export function teamStats(teams: Team[], scores: CtfScore[], subs: Submission[], challenges: Challenge[]): TeamStat[] {
  const chTeam = new Map(challenges.map((c) => [c.id, c.team_id]))
  return teams.map((t) => {
    const mine = scores.filter((s) => s.participant.team_id === t.id)
    const points = mine.reduce((a, s) => a + s.points, 0)
    const max = mine.reduce((a, s) => a + s.max, 0)
    const ts = subs.filter((s) => chTeam.get(s.challenge_id) === t.id)
    return {
      team: t, participants: mine.length, points: round2(points), max: round2(max), pct: max ? round2((points / max) * 100) : 0,
      solved: mine.reduce((a, s) => a + s.solved, 0), possible: mine.reduce((a, s) => a + s.total, 0),
      submissions: ts.length, accepted: ts.filter((s) => s.status === 'accepted').length, incorrect: ts.filter((s) => s.status === 'incorrect').length,
    }
  })
}

export const DIST_BINS = ['0–20%', '21–40%', '41–60%', '61–80%', '81–100%']
export function scoreDistribution(scores: CtfScore[]): { bin: string; count: number }[] {
  const counts = [0, 0, 0, 0, 0]
  for (const s of scores) counts[s.pct <= 20 ? 0 : s.pct <= 40 ? 1 : s.pct <= 60 ? 2 : s.pct <= 80 ? 3 : 4]++
  return DIST_BINS.map((bin, i) => ({ bin, count: counts[i] }))
}

export interface TimelinePoint { at: number; label: string; total: number; accepted: number; incorrect: number }
/** Bucket submission per interval (default 30 menit) dari submission pertama hingga terakhir; bucket kosong tetap ada. */
export function submissionTimeline(subs: Submission[], bucketMs = 30 * 60_000): TimelinePoint[] {
  if (!subs.length) return []
  const times = subs.map((s) => Date.parse(s.at))
  const start = Math.floor(Math.min(...times) / bucketMs) * bucketMs
  const end = Math.floor(Math.max(...times) / bucketMs) * bucketMs
  const n = Math.min(Math.floor((end - start) / bucketMs) + 1, 400)
  const fmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })
  const pts: TimelinePoint[] = Array.from({ length: n }, (_, i) => ({ at: start + i * bucketMs, label: fmt.format(start + i * bucketMs), total: 0, accepted: 0, incorrect: 0 }))
  for (const s of subs) {
    const i = Math.min(Math.floor((Date.parse(s.at) - start) / bucketMs), n - 1)
    pts[i].total++
    if (s.status === 'accepted') pts[i].accepted++
    if (s.status === 'incorrect') pts[i].incorrect++
  }
  return pts
}

export interface DifficultyStat { difficulty: Difficulty; challenges: number; solved: number; possible: number; rate: number }
export function difficultyStats(challenges: Challenge[], participants: Participant[], subs: Submission[]): DifficultyStat[] {
  const stats = challengeStats(scoredChallenges(challenges), participants, subs)
  return DIFFICULTIES.map((d) => {
    const mine = stats.filter((s) => s.challenge.difficulty === d)
    const solved = mine.reduce((a, s) => a + s.solvers, 0), possible = mine.reduce((a, s) => a + s.eligible, 0)
    return { difficulty: d, challenges: mine.length, solved, possible, rate: possible ? round2((solved / possible) * 100) : 0 }
  })
}

export interface ScenarioStat { scenario: Scenario; challenges: Challenge[]; divisions: string[]; solved: number; possible: number; progress: number }
export function scenarioStats(scenarios: Scenario[], challenges: Challenge[], participants: Participant[], subs: Submission[]): ScenarioStat[] {
  const stats = challengeStats(scoredChallenges(challenges), participants, subs)
  return scenarios.map((sc) => {
    const linked = challenges.filter((c) => c.scenario_id === sc.id)
    const st = stats.filter((s) => s.challenge.scenario_id === sc.id)
    const solved = st.reduce((a, s) => a + s.solvers, 0), possible = st.reduce((a, s) => a + s.eligible, 0)
    return { scenario: sc, challenges: linked, divisions: [...new Set(linked.map((c) => c.team_id))], solved, possible,
      progress: possible ? round2((solved / possible) * 100) : 0 }
  })
}

export interface RadarRow { skill: string; pct: number; available: number; earned: number }
/** Radar per divisi: persentase poin yang berhasil diraih tim pada challenge dengan indikator tsb. */
export function radarForTeam(team: Team, challenges: Challenge[], participants: Participant[], subs: Submission[]): RadarRow[] {
  const members = participants.filter((p) => p.status === 'active' && p.team_id === team.id)
  const solves = buildSolves(subs)
  return (SKILLS[team.code] ?? []).map((skill) => {
    const cs = scoredChallenges(challenges).filter((c) => c.team_id === team.id && c.skill === skill)
    const available = cs.reduce((a, c) => a + c.points, 0) * members.length
    const earned = cs.reduce((a, c) => a + c.points * members.filter((m) => solves.get(m.id)?.has(c.id)).length, 0)
    return { skill, available, earned, pct: available ? round2((earned / available) * 100) : 0 }
  })
}

/* ------------------------------------------------------------------ filter */

export interface AnalyticsFilter { hours: number | null; team: string; participant: string; scenario: string }
export const NO_FILTER: AnalyticsFilter = { hours: null, team: 'all', participant: 'all', scenario: 'all' }

export function applyFilter(
  f: AnalyticsFilter, nowMs: number, participants: Participant[], challenges: Challenge[], subs: Submission[],
) {
  const cs = challenges.filter((c) => (f.team === 'all' || c.team_id === f.team) && (f.scenario === 'all' || c.scenario_id === f.scenario))
  const ids = new Set(cs.map((c) => c.id))
  const ps = participants.filter((p) => (f.team === 'all' || p.team_id === f.team) && (f.participant === 'all' || p.id === f.participant))
  const pids = new Set(ps.map((p) => p.id))
  const since = f.hours ? nowMs - f.hours * 3_600_000 : -Infinity
  const ss = subs.filter((s) => ids.has(s.challenge_id) && pids.has(s.participant_id) && Date.parse(s.at) >= since)
  return { challenges: cs, participants: ps, submissions: ss }
}
