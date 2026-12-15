import type {
  Evaluation, EvalStatus, Participant, Team, TieBreaker, Vulnerability,
} from './types'

/** Pembulatan 2 desimal agar bebas dari error floating point (mis. 0.1 + 0.2). */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Kerentanan relevan bagi peserta: aktif, dan (untuk semua tim ATAU tim yang sama). */
export function isRelevant(v: Vulnerability, p: Pick<Participant, 'team_id'>): boolean {
  return v.active && (v.team_id === null || v.team_id === p.team_id)
}

/**
 * Aturan inti penilaian. Satu-satunya tempat yang menentukan poin efektif.
 * - Completed + binary  : selalu sama dengan bobot maksimal.
 * - Completed + partial : poin yang diminta (default = maks), dibatasi 0..maks.
 * - In Progress + partial: poin yang diminta dibatasi 0..maks.
 * - Status lain / mode binary: 0.
 */
export function effectivePoints(
  v: Pick<Vulnerability, 'max_points' | 'scoring_mode'>,
  status: EvalStatus,
  requested?: number | null,
): number {
  const max = Math.max(0, v.max_points)
  const req = Number.isFinite(requested as number) ? (requested as number) : undefined
  if (status === 'completed') {
    return v.scoring_mode === 'binary' ? round2(max) : round2(clamp(req ?? max, 0, max))
  }
  if (status === 'in_progress' && v.scoring_mode === 'partial') {
    return round2(clamp(req ?? 0, 0, max))
  }
  return 0
}

export interface ScoreRow {
  vulnerability: Vulnerability
  evaluation: Evaluation | null
  status: EvalStatus
  points: number
  max: number
}

export interface ParticipantScore {
  participant: Participant
  rows: ScoreRow[]
  points: number
  max: number
  pct: number
  completed: number
  inProgress: number
  failed: number
  total: number
  /** Waktu penyelesaian terakhir (ISO) — dipakai tie-breaker. */
  lastCompletedAt: string | null
}

export const percentage = (points: number, max: number) => (max > 0 ? round2((points / max) * 100) : 0)

export function scoreParticipant(
  participant: Participant,
  vulnerabilities: Vulnerability[],
  evaluations: Evaluation[],
): ParticipantScore {
  // Satu penilaian per (peserta, kerentanan): duplikat tidak pernah menggandakan poin.
  const byVuln = new Map<string, Evaluation>()
  for (const e of evaluations) if (e.participant_id === participant.id) byVuln.set(e.vulnerability_id, e)

  const rows: ScoreRow[] = vulnerabilities
    .filter((v) => isRelevant(v, participant))
    .map((v) => {
      const evaluation = byVuln.get(v.id) ?? null
      const status: EvalStatus = evaluation?.status ?? 'not_started'
      const points = evaluation ? effectivePoints(v, status, evaluation.points) : 0
      return { vulnerability: v, evaluation, status, points, max: v.max_points }
    })

  const points = round2(rows.reduce((s, r) => s + r.points, 0))
  const max = round2(rows.reduce((s, r) => s + r.max, 0))
  const done = rows.filter((r) => r.status === 'completed')
  const lastCompletedAt = done.reduce<string | null>((acc, r) => {
    const t = r.evaluation?.completed_at ?? r.evaluation?.updated_at ?? null
    return t && (!acc || t > acc) ? t : acc
  }, null)

  return {
    participant, rows, points, max, pct: percentage(points, max),
    completed: done.length,
    inProgress: rows.filter((r) => r.status === 'in_progress').length,
    failed: rows.filter((r) => r.status === 'failed').length,
    total: rows.length,
    lastCompletedAt,
  }
}

export interface RankedScore extends ParticipantScore { rank: number }

function compareScores(a: ParticipantScore, b: ParticipantScore, tb: TieBreaker): number {
  if (b.points !== a.points) return b.points - a.points
  if (tb === 'completed_count' && b.completed !== a.completed) return b.completed - a.completed
  if (tb === 'earliest_completion') {
    if (a.lastCompletedAt !== b.lastCompletedAt) {
      if (!a.lastCompletedAt) return 1
      if (!b.lastCompletedAt) return -1
      return a.lastCompletedAt < b.lastCompletedAt ? -1 : 1
    }
  }
  return 0
}

/** Peringkat kompetisi standar (1, 2, 2, 4). Skor yang masih seri setelah tie-breaker berbagi peringkat. */
export function rankScores(scores: ParticipantScore[], tieBreaker: TieBreaker): RankedScore[] {
  const sorted = [...scores].sort(
    (a, b) => compareScores(a, b, tieBreaker) || a.participant.name.localeCompare(b.participant.name),
  )
  const out: RankedScore[] = []
  sorted.forEach((s, i) => {
    const prev = out[i - 1]
    const rank = prev && compareScores(prev, s, tieBreaker) === 0 ? prev.rank : i + 1
    out.push({ ...s, rank })
  })
  return out
}

export interface TeamStats {
  team: Team
  participants: number
  totalPoints: number
  maxPossible: number
  /** Persentase ternormalisasi: total poin / total poin maksimal yang tersedia bagi tim. */
  pct: number
  avgPoints: number
  completionRate: number
  completedSlots: number
  totalSlots: number
  best: ParticipantScore | null
}

export function teamStats(team: Team, scores: ParticipantScore[]): TeamStats {
  const mine = scores.filter((s) => s.participant.team_id === team.id)
  const totalPoints = round2(mine.reduce((s, x) => s + x.points, 0))
  const maxPossible = round2(mine.reduce((s, x) => s + x.max, 0))
  const completedSlots = mine.reduce((s, x) => s + x.completed, 0)
  const totalSlots = mine.reduce((s, x) => s + x.total, 0)
  const best = [...mine].sort((a, b) => b.points - a.points || b.completed - a.completed)[0] ?? null
  return {
    team,
    participants: mine.length,
    totalPoints,
    maxPossible,
    pct: percentage(totalPoints, maxPossible),
    avgPoints: mine.length ? round2(totalPoints / mine.length) : 0,
    completionRate: totalSlots ? round2((completedSlots / totalSlots) * 100) : 0,
    completedSlots,
    totalSlots,
    best,
  }
}

export interface VulnStats {
  vulnerability: Vulnerability
  applicable: number
  completed: number
  inProgress: number
  failed: number
  notStarted: number
  completionRate: number
  pointsAwarded: number
}

export function vulnStats(v: Vulnerability, scores: ParticipantScore[]): VulnStats {
  const rows = scores.flatMap((s) => s.rows.filter((r) => r.vulnerability.id === v.id))
  const count = (st: EvalStatus) => rows.filter((r) => r.status === st).length
  return {
    vulnerability: v,
    applicable: rows.length,
    completed: count('completed'),
    inProgress: count('in_progress'),
    failed: count('failed'),
    notStarted: count('not_started'),
    completionRate: rows.length ? round2((count('completed') / rows.length) * 100) : 0,
    pointsAwarded: round2(rows.reduce((s, r) => s + r.points, 0)),
  }
}

export interface OverallStats {
  participants: number
  avgPoints: number
  avgPct: number
  completionRate: number
  top: RankedScore | null
  distribution: { label: string; count: number }[]
}

export function overallStats(ranked: RankedScore[]): OverallStats {
  const n = ranked.length
  const slots = ranked.reduce((s, x) => s + x.total, 0)
  const done = ranked.reduce((s, x) => s + x.completed, 0)
  const bins = [0, 20, 40, 60, 80, 100].slice(0, 5).map((lo) => ({
    label: lo === 80 ? '80–100%' : `${lo}–${lo + 20}%`, lo, count: 0,
  }))
  for (const s of ranked) {
    const idx = Math.min(4, Math.floor(s.pct / 20))
    bins[idx].count++
  }
  return {
    participants: n,
    avgPoints: n ? round2(ranked.reduce((s, x) => s + x.points, 0) / n) : 0,
    avgPct: n ? round2(ranked.reduce((s, x) => s + x.pct, 0) / n) : 0,
    completionRate: slots ? round2((done / slots) * 100) : 0,
    top: ranked[0] ?? null,
    distribution: bins.map(({ label, count }) => ({ label, count })),
  }
}

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
export const fmtNum = (n: number) => nf.format(n)
export const fmtPct = (n: number) => `${nf.format(n)}%`
