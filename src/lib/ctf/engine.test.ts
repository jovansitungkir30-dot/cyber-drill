import { describe, expect, it } from 'vitest'
import {
  applyFilter, buildSolves, computeScores, difficultyStats, isValidAnswer, isValidFlagFormat, normalizeAnswer, NO_FILTER, radarForTeam, rankCtf, rateLimitWait,
 scoreDistribution, submissionTimeline, validateLabTarget,
} from './engine'
import { hashFlag, safeEqual } from './hash'
import { buildCtfSeed } from './seed'
import { buildSeed } from '../seed'
import type { Challenge, Submission } from './types'

const seed = buildSeed()
const { data: ctf } = buildCtfSeed(Date.parse('2026-12-16T12:00:00Z'))
const sub = (p: string, c: string, status: Submission['status'], at: string): Submission => ({ id: `${p}${c}${at}${status}`, participant_id: p, challenge_id: c, status, at })

describe('skor CTF', () => {
  const [rce, lfi, xss] = ctf.challenges.filter((c) => c.team_id === seed.teams[0].id)
  const x = seed.participants[0]

  it('contoh spesifikasi: soal 1 (50) + soal 3 (100) = 150 dari total divisi', () => {
    const subs = [sub(x.id, rce.id, 'accepted', '2026-12-10T08:00:00Z'), sub(x.id, xss.id, 'accepted', '2026-12-10T09:00:00Z')]
    const s = computeScores([x], ctf.challenges, subs)[0]
    expect(s.points).toBe(150)
    expect(s.max).toBe(1300) // total 10 soal Pentest (lab WordPress) pada seed
    expect(s.solved).toBe(2)
    expect(lfi.points).toBe(50)
  })

  it('poin hanya sekali meski accepted ganda atau already_solved', () => {
    const subs = [sub(x.id, rce.id, 'accepted', '2026-12-10T08:00:00Z'), sub(x.id, rce.id, 'accepted', '2026-12-10T08:05:00Z'), sub(x.id, rce.id, 'already_solved', '2026-12-10T08:06:00Z')]
    expect(computeScores([x], ctf.challenges, subs)[0].points).toBe(50)
  })

  it('incorrect tidak memberi poin; challenge draft tidak dihitung', () => {
    const draft: Challenge[] = ctf.challenges.map((c) => (c.id === rce.id ? { ...c, published: false } : c))
    const subs = [sub(x.id, rce.id, 'accepted', '2026-12-10T08:00:00Z'), sub(x.id, lfi.id, 'incorrect', '2026-12-10T08:01:00Z')]
    const s = computeScores([x], draft, subs)[0]
    expect(s.points).toBe(0)
    expect(s.max).toBe(1250)
    expect(s.incorrect).toBe(1)
  })

  it('flag pending (menunggu GRC) belum memberi poin; setelah disetujui baru dihitung, rejected tidak', () => {
    const pending = [sub(x.id, rce.id, 'pending', '2026-12-10T08:00:00Z')]
    expect(computeScores([x], ctf.challenges, pending)[0].points).toBe(0)
    expect(computeScores([x], ctf.challenges, [{ ...pending[0], status: 'accepted' }])[0].points).toBe(50)
    expect(computeScores([x], ctf.challenges, [{ ...pending[0], status: 'rejected' }])[0].points).toBe(0)
  })

  it('perubahan bobot poin langsung mengubah skor', () => {
    const subs = [sub(x.id, rce.id, 'accepted', '2026-12-10T08:00:00Z')]
    const heavier = ctf.challenges.map((c) => (c.id === rce.id ? { ...c, points: 40 } : c))
    expect(computeScores([x], heavier, subs)[0].points).toBe(40)
  })

  it('ranking: poin tertinggi, seri → solve terakhir paling awal, seri penuh berbagi rank', () => {
    const [a, b, c] = seed.participants
    const subs = [
      sub(a.id, rce.id, 'accepted', '2026-12-10T10:00:00Z'), sub(b.id, rce.id, 'accepted', '2026-12-10T09:00:00Z'),
      sub(c.id, rce.id, 'accepted', '2026-12-10T09:00:00Z'), sub(c.id, lfi.id, 'accepted', '2026-12-10T09:30:00Z'),
    ]
    const r = rankCtf(computeScores([a, b, c], ctf.challenges, subs))
    expect(r.map((x) => x.participant.id)).toEqual([c.id, b.id, a.id])
    expect(r.map((x) => x.rank)).toEqual([1, 2, 3])
    const tie = rankCtf(computeScores([b, c], ctf.challenges, [sub(b.id, rce.id, 'accepted', '2026-12-10T09:00:00Z'), sub(c.id, rce.id, 'accepted', '2026-12-10T09:00:00Z')]))
    expect(tie.map((t) => t.rank)).toEqual([1, 1])
  })

  it('buildSolves mengambil solve accepted paling awal', () => {
    const m = buildSolves([sub(x.id, rce.id, 'accepted', '2026-12-10T09:00:00Z'), sub(x.id, rce.id, 'accepted', '2026-12-10T08:00:00Z')])
    expect(m.get(x.id)?.get(rce.id)).toBe('2026-12-10T08:00:00Z')
  })
})

describe('jawaban teks bebas', () => {
  it('normalizeAnswer mengabaikan huruf besar/kecil, spasi berlebih, spasi di sekitar koma/strip, dan garis miring akhir', () => {
    expect(normalizeAnswer('  Social   Warfare ')).toBe('social warfare')
    expect(normalizeAnswer('22 , 80')).toBe('22,80')
    expect(normalizeAnswer('09:11 - 09:13')).toBe('09:11-09:13')
    expect(normalizeAnswer('/wp-content/uploads')).toBe(normalizeAnswer('/wp-content/Uploads/'))
    expect(normalizeAnswer('WWW-Data')).toBe('www-data')
    expect(normalizeAnswer('10.10.10.10')).not.toBe(normalizeAnswer('10.10.10.20'))
  })
  it('isValidAnswer: 1–200 karakter, tanpa format FLAG{}', () => {
    expect(isValidAnswer('10.10.10.10')).toBe(true)
    expect(isValidAnswer('   ')).toBe(false)
    expect(isValidAnswer('x'.repeat(201))).toBe(false)
  })
})

describe('data seed konsisten', () => {
  it('12 peserta, 3 skenario, challenge Pentest & SOC (GRC reviewer), level bervariasi', () => {
    expect(seed.participants).toHaveLength(12)
    expect(ctf.scenarios).toHaveLength(3)
    expect(ctf.challenges.filter((c) => c.team_id === seed.teams[0].id)).toHaveLength(10)
    expect(ctf.challenges.filter((c) => c.team_id === seed.teams[1].id)).toHaveLength(8)
    expect(ctf.challenges.filter((c) => c.team_id === seed.teams[2].id)).toHaveLength(0)
    expect(new Set(ctf.challenges.map((c) => c.difficulty)).size).toBe(4)
  })
  it('ada peserta yang menyelesaikan semua dan sebagian', () => {
    const s = computeScores(seed.participants, ctf.challenges, ctf.submissions)
    expect(s.filter((x) => x.pct === 100 && x.max > 0)).toHaveLength(2)
    expect(s.some((x) => x.pct > 0 && x.pct < 100)).toBe(true)
    expect(s.some((x) => x.points === 0)).toBe(true)
  })
  it('submission seed tidak pernah di masa depan dan semua indikator radar terisi', () => {
    expect(ctf.submissions.every((s) => Date.parse(s.at) < Date.parse('2026-12-16T12:00:00Z'))).toBe(true)
    for (const t of seed.teams.slice(0, 2)) expect(radarForTeam(t, ctf.challenges, seed.participants, ctf.submissions).every((r) => r.available > 0)).toBe(true)
  })
})

describe('analitik', () => {
  it('distribusi skor menjumlah ke jumlah peserta', () => {
    const s = computeScores(seed.participants, ctf.challenges, ctf.submissions)
    expect(scoreDistribution(s).reduce((a, b) => a + b.count, 0)).toBe(12)
  })
  it('timeline menjumlah ke total submission & tak ada bucket negatif', () => {
    const t = submissionTimeline(ctf.submissions)
    expect(t.reduce((a, b) => a + b.total, 0)).toBe(ctf.submissions.length)
    expect(t.reduce((a, b) => a + b.accepted, 0)).toBe(ctf.submissions.filter((s) => s.status === 'accepted').length)
  })
  it('statistik kesulitan mencakup 4 level', () => {
    expect(difficultyStats(ctf.challenges, seed.participants, ctf.submissions).map((d) => d.difficulty)).toEqual(['easy', 'medium', 'hard', 'critical'])
  })
  it('filter tim/skenario/waktu bekerja', () => {
    const pt = seed.teams[0].id
    const r = applyFilter({ ...NO_FILTER, team: pt }, Date.now(), seed.participants, ctf.challenges, ctf.submissions)
    expect(r.participants.every((p) => p.team_id === pt)).toBe(true)
    expect(r.challenges.every((c) => c.team_id === pt)).toBe(true)
    const none = applyFilter({ ...NO_FILTER, hours: 1 }, Date.parse('2030-01-01'), seed.participants, ctf.challenges, ctf.submissions)
    expect(none.submissions).toHaveLength(0)
  })
})

describe('keamanan', () => {
  it('format flag', () => {
    expect(isValidFlagFormat('FLAG{CYBER_DRILL_RCE_001}')).toBe(true)
    expect(isValidFlagFormat('FLAG{A.8.8}')).toBe(true)
    for (const bad of ['flag{x}', 'FLAG{}', 'FLAG{a b}', 'FLAG{x}}', 'xFLAG{x}', '']) expect(isValidFlagFormat(bad)).toBe(false)
  })
  it('target hanya host lab', () => {
    for (const ok of ['', 'http://rce.lab.local:8081', 'http://192.168.56.20:8082', '10.10.10.5', 'http://localhost:3000', 'http://172.20.1.1']) expect(validateLabTarget(ok)).toBeNull()
    for (const bad of ['https://example.com', 'http://8.8.8.8', 'http://172.32.0.1', 'http://evil.com/lab.local', 'ftp://10.0.0.1', 'http://google.com']) expect(validateLabTarget(bad)).not.toBeNull()
  })
  it('hash flag: salt berbeda → hash berbeda, tidak memuat flag polos, perbandingan benar', async () => {
    const h1 = await hashFlag('s1', 'FLAG{X}'), h2 = await hashFlag('s2', 'FLAG{X}')
    expect(h1).not.toBe(h2)
    expect(h1).toMatch(/^[0-9a-f]{64}$/)
    expect(h1).not.toContain('FLAG')
    expect(safeEqual(h1, await hashFlag('s1', 'FLAG{X}'))).toBe(true)
    expect(safeEqual(h1, await hashFlag('s1', 'FLAG{Y}'))).toBe(false)
  })
  it('rate limit: 5 salah/challenge/menit lalu terkunci, benar tidak dihitung, pulih setelah jendela', () => {
    const t0 = Date.parse('2026-12-16T10:00:00Z')
    const bad = (i: number, c = 'c1'): Submission => sub('p', c, 'incorrect', new Date(t0 + i * 1000).toISOString())
    const four = [0, 1, 2, 3].map((i) => bad(i))
    expect(rateLimitWait(four, 'c1', t0 + 5000)).toBe(0)
    const five = [...four, bad(4)]
    expect(rateLimitWait(five, 'c1', t0 + 5000)).toBeGreaterThan(0)
    expect(rateLimitWait(five, 'c2', t0 + 5000)).toBe(0)
    expect(rateLimitWait([...four, sub('p', 'c1', 'accepted', new Date(t0 + 4000).toISOString())], 'c1', t0 + 5000)).toBe(0)
    expect(rateLimitWait(five, 'c1', t0 + 70_000)).toBe(0)
    const many = Array.from({ length: 15 }, (_, i) => bad(i, `c${i}`))
    expect(rateLimitWait(many, 'zz', t0 + 20_000)).toBeGreaterThan(0)
  })
})

describe('bonus temuan baru', () => {
  it('temuan accepted menambah poin; pending/rejected/need_info tidak; pct tidak melebihi challenge', () => {
    const p = seed.participants[0]
    const base = computeScores([p], ctf.challenges, ctf.submissions)[0]
    const f = (status: 'accepted' | 'pending' | 'rejected' | 'need_info', points: number) => ({
      id: status + points, participant_id: p.id, kind: 'zero_day' as const, title: 't', severity: 'high' as const, target: 'a.lab', description: '', steps: '', impact: '',
      status, points, reviewer_note: '', created_at: '2026-12-10T08:00:00Z', reviewed_at: null,
    })
    const s = computeScores([p], ctf.challenges, ctf.submissions, [f('accepted', 25), f('pending', 50), f('rejected', 0), f('need_info', 0)])[0]
    expect(s.points).toBe(base.points + 25)
    expect(s.bonus).toBe(25)
    expect(s.findings).toBe(1)
    expect(s.pct).toBe(base.pct)
  })
})
