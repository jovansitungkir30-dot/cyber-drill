import { describe, expect, it } from 'vitest'
import {
  effectivePoints, fmtPct, overallStats, percentage, rankScores, scoreParticipant, teamStats, vulnStats,
} from './scoring'
import type { Evaluation, EvalStatus, Participant, Team, Vulnerability } from './types'

const T1: Team = { id: 't1', code: 'pentest', name: 'Pentest', description: '', color: '#fff' }
const T2: Team = { id: 't2', code: 'mon', name: 'Monitoring', description: '', color: '#fff' }
const vuln = (id: string, max: number, extra: Partial<Vulnerability> = {}): Vulnerability => ({
  id, code: id, name: `Kerentanan ${id}`, description: '', team_id: null, max_points: max,
  criteria: '', scoring_mode: 'binary', active: true, ...extra,
})
const A = vuln('A', 15), B = vuln('B', 10), C = vuln('C', 20)
const person = (id: string, team = 't1'): Participant => ({ id, code: id, name: id, team_id: team, status: 'active' })
const ev = (p: string, v: string, status: EvalStatus, points = 0, completed_at: string | null = null): Evaluation => ({
  id: `${p}-${v}`, participant_id: p, vulnerability_id: v, status, points, notes: '', evidence_url: '',
  evaluator_id: null, completed_at, updated_at: completed_at ?? '2026-01-01T00:00:00Z',
})

describe('contoh perhitungan dari spesifikasi', () => {
  const vulns = [A, B, C]
  it('Peserta X: A + C = 35/45 = 77,78%', () => {
    const s = scoreParticipant(person('X'), vulns, [ev('X', 'A', 'completed'), ev('X', 'C', 'completed'), ev('X', 'B', 'failed')])
    expect([s.points, s.max, s.pct, s.completed]).toEqual([35, 45, 77.78, 2])
    expect(fmtPct(s.pct)).toBe('77,78%')
  })
  it('Peserta Y: C = 20/45 = 44,44%', () => {
    const s = scoreParticipant(person('Y'), vulns, [ev('Y', 'C', 'completed')])
    expect([s.points, s.max, s.pct]).toEqual([20, 45, 44.44])
  })
  it('Peserta Z: A + B = 25/45 = 55,56%', () => {
    const s = scoreParticipant(person('Z'), vulns, [ev('Z', 'A', 'completed'), ev('Z', 'B', 'completed')])
    expect([s.points, s.max, s.pct]).toEqual([25, 45, 55.56])
  })
})

describe('aturan scoring', () => {
  it('status selain Completed bernilai 0 pada mode binary, berapa pun poin tersimpan', () => {
    for (const st of ['not_started', 'in_progress', 'failed'] as const)
      expect(effectivePoints(A, st, 15)).toBe(0)
  })
  it('Completed binary selalu = bobot maksimal (tidak bisa dimanipulasi)', () => {
    expect(effectivePoints(A, 'completed', 3)).toBe(15)
    expect(effectivePoints(A, 'completed', 999)).toBe(15)
  })
  it('mode parsial: dibatasi 0..maks, In Progress boleh bernilai parsial, Failed 0', () => {
    const P = vuln('P', 20, { scoring_mode: 'partial' })
    expect(effectivePoints(P, 'completed', 12.5)).toBe(12.5)
    expect(effectivePoints(P, 'completed', 50)).toBe(20)
    expect(effectivePoints(P, 'completed', -5)).toBe(0)
    expect(effectivePoints(P, 'completed')).toBe(20)
    expect(effectivePoints(P, 'in_progress', 7)).toBe(7)
    expect(effectivePoints(P, 'failed', 7)).toBe(0)
    expect(effectivePoints(P, 'not_started', 7)).toBe(0)
  })
  it('tidak ada poin ganda: duplikat penilaian pada kerentanan sama dihitung sekali', () => {
    const s = scoreParticipant(person('X'), [A], [ev('X', 'A', 'completed'), ev('X', 'A', 'completed')])
    expect(s.points).toBe(15)
  })
  it('poin otomatis ter-clamp jika bobot maksimal diturunkan admin', () => {
    const P = vuln('P', 10, { scoring_mode: 'partial' })
    const s = scoreParticipant(person('X'), [P], [ev('X', 'P', 'completed', 18)])
    expect(s.points).toBe(10)
  })
  it('bobot dinamis: mengubah bobot langsung mengubah total & persentase', () => {
    const e = [ev('X', 'A', 'completed')]
    expect(scoreParticipant(person('X'), [A, B, C], e).points).toBe(15)
    expect(scoreParticipant(person('X'), [{ ...A, max_points: 25 }, B, C], e)).toMatchObject({ points: 25, max: 55 })
  })
  it('kerentanan nonaktif atau milik tim lain diabaikan', () => {
    const vulns = [A, { ...B, active: false }, vuln('D', 30, { team_id: 't2' })]
    const s = scoreParticipant(person('X', 't1'), vulns, [ev('X', 'B', 'completed'), ev('X', 'D', 'completed')])
    expect([s.points, s.max, s.total]).toEqual([0, 15, 1])
  })
  it('tanpa poin maksimal tidak membagi dengan nol', () => {
    expect(percentage(0, 0)).toBe(0)
    expect(scoreParticipant(person('X'), [], []).pct).toBe(0)
  })
  it('floating point aman (0,1 + 0,2)', () => {
    const P1 = vuln('P1', 1, { scoring_mode: 'partial' }), P2 = vuln('P2', 1, { scoring_mode: 'partial' })
    const s = scoreParticipant(person('X'), [P1, P2], [ev('X', 'P1', 'completed', 0.1), ev('X', 'P2', 'completed', 0.2)])
    expect(s.points).toBe(0.3)
  })
})

describe('leaderboard & tie-breaker', () => {
  const vulns = [A, B, C]
  const ps = [person('X'), person('Y'), person('Z'), person('W')]
  const evals = [
    ev('X', 'A', 'completed', 0, '2026-01-01T10:00:00Z'), ev('X', 'C', 'completed', 0, '2026-01-01T11:00:00Z'), // 35
    ev('Y', 'C', 'completed', 0, '2026-01-01T09:00:00Z'),                                                       // 20
    ev('Z', 'A', 'completed', 0, '2026-01-01T09:30:00Z'), ev('Z', 'B', 'completed', 0, '2026-01-01T10:30:00Z'), // 25
    ev('W', 'C', 'completed', 0, '2026-01-01T12:00:00Z'),                                                       // 20
  ]
  const scores = ps.map((p) => scoreParticipant(p, vulns, evals))
  it('urut skor tertinggi, seri berbagi peringkat (1,2,3,3)', () => {
    const r = rankScores(scores, 'shared')
    expect(r.map((x) => [x.participant.id, x.rank])).toEqual([['X', 1], ['Z', 2], ['W', 3], ['Y', 3]])
  })
  it('tie-breaker penyelesaian paling awal memisahkan Y dan W', () => {
    const r = rankScores(scores, 'earliest_completion')
    expect(r.map((x) => [x.participant.id, x.rank])).toEqual([['X', 1], ['Z', 2], ['Y', 3], ['W', 4]])
  })
  it('tie-breaker jumlah selesai: skor sama tetapi lebih banyak selesai menang', () => {
    const p1 = scoreParticipant(person('P1'), [A, B, C], [ev('P1', 'C', 'completed')])            // 20, 1
    const p2 = scoreParticipant(person('P2'), [A, B, C], [ev('P2', 'A', 'completed'), ev('P2', 'B', 'completed')]) // 25
    const p3 = scoreParticipant(person('P3'), [A, B, C, vuln('E', 5)], [ev('P3', 'A', 'completed'), ev('P3', 'E', 'completed')]) // 20, 2
    const r = rankScores([p1, p2, p3], 'completed_count')
    expect(r.map((x) => x.participant.id)).toEqual(['P2', 'P3', 'P1'])
    expect(r.map((x) => x.rank)).toEqual([1, 2, 3])
  })
})

describe('statistik tim & global', () => {
  const vulns = [A, B, C]
  it('perbandingan tim memakai persentase ternormalisasi, bukan poin mentah', () => {
    // Tim 1: 2 peserta (maks 90), Tim 2: 1 peserta (maks 45)
    const p = [person('a', 't1'), person('b', 't1'), person('c', 't2')]
    const evals = [ev('a', 'A', 'completed'), ev('a', 'C', 'completed'), ev('c', 'A', 'completed'), ev('c', 'C', 'completed')]
    const scores = p.map((x) => scoreParticipant(x, vulns, evals))
    const s1 = teamStats(T1, scores), s2 = teamStats(T2, scores)
    expect(s1.totalPoints).toBe(35); expect(s2.totalPoints).toBe(35)  // poin mentah sama
    expect(s1.pct).toBe(38.89); expect(s2.pct).toBe(77.78)            // tetapi performa berbeda
    expect(s1.avgPoints).toBe(17.5); expect(s1.completionRate).toBe(33.33)
    expect(s1.best?.participant.id).toBe('a')
  })
  it('statistik kerentanan & distribusi', () => {
    const p = [person('a'), person('b')]
    const scores = p.map((x) => scoreParticipant(x, vulns, [ev('a', 'A', 'completed'), ev('b', 'A', 'failed')]))
    const v = vulnStats(A, scores)
    expect([v.applicable, v.completed, v.failed, v.completionRate, v.pointsAwarded]).toEqual([2, 1, 1, 50, 15])
    const o = overallStats(rankScores(scores, 'shared'))
    expect(o.avgPoints).toBe(7.5); expect(o.avgPct).toBe(16.67)
    expect(o.distribution.reduce((s, b) => s + b.count, 0)).toBe(2)
    expect(overallStats(rankScores([scoreParticipant(person('f'), vulns, [ev('f','A','completed'),ev('f','B','completed'),ev('f','C','completed')])], 'shared')).distribution[4].count).toBe(1)
  })
})
