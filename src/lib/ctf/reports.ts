// Laporan Cyber Drill (PDF & Excel). Dimuat lazy agar bundle awal kecil.
import { challengeStats, computeScores, difficultyStats, rankCtf, scenarioStats, teamStats } from './engine'
import { ATTACK_LABEL, DIFFICULTY_LABEL, FINDING_KIND_LABEL, FINDING_STATUS_LABEL, SEVERITY_LABEL, DRILL_LABEL, SCENARIO_STATUS_LABEL, type CtfDataset } from './types'
import { fmtNum, fmtPct } from '../scoring'
import type { Dataset } from '../types'
import { fmtDateTime } from '../utils'

type RGB = [number, number, number]
const NAVY: RGB = [24, 25, 28], CYAN: RGB = [79, 141, 255], INK: RGB = [30, 41, 59], MUTED: RGB = [100, 116, 139]

export function buildReport(d: Dataset, c: CtfDataset) {
  const scores = computeScores(d.participants, c.challenges, c.submissions, c.findings)
  const ranked = rankCtf(scores)
  const teams = teamStats(d.teams, scores, c.submissions, c.challenges)
  const teamName = (id: string) => d.teams.find((t) => t.id === id)?.name ?? '-'
  const accepted = c.submissions.filter((s) => s.status === 'accepted').length
  const incorrect = c.submissions.filter((s) => s.status === 'incorrect').length
  const dup = c.submissions.filter((s) => s.status === 'already_solved').length
  const published = c.challenges.filter((x) => x.published)
  return {
    ranked, teams, teamName,
    stats: challengeStats(c.challenges, d.participants, c.submissions),
    scen: scenarioStats(c.scenarios, c.challenges, d.participants, c.submissions),
    diff: difficultyStats(c.challenges, d.participants, c.submissions),
    summary: {
      status: DRILL_LABEL[c.state.status], started: fmtDateTime(c.state.started_at), ended: fmtDateTime(c.state.ended_at),
      participants: scores.length, challenges: published.length, points: published.reduce((a, x) => a + x.points, 0),
      submissions: c.submissions.length, accepted, incorrect, already: dup,
      accuracy: accepted + incorrect ? (accepted / (accepted + incorrect)) * 100 : 0,
    },
  }
}

const stamp = () => new Date().toISOString().slice(0, 10)
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export async function ctfReportPdf(d: Dataset, c: CtfDataset) {
  const r = buildReport(d, c)
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight()
  doc.setFillColor(...NAVY).rect(0, 0, w, 78, 'F')
  doc.setFillColor(...CYAN).rect(0, 78, w, 3, 'F')
  doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(18).text('Laporan Cyber Drill CTF', 40, 38)
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(180, 200, 220)
  doc.text(`${d.settings.event_name}  |  Status: ${r.summary.status}`, 40, 56)
  doc.text(`Dibuat ${fmtDateTime(new Date().toISOString())}`, w - 40, 56, { align: 'right' })
  doc.setTextColor(...INK)

  const table = (opts: Parameters<typeof autoTable>[1]) => autoTable(doc, {
    theme: 'grid', margin: { left: 40, right: 40 },
    styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240], textColor: INK },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [244, 247, 251] }, ...opts,
  })
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const heading = (t: string, y: number) => { doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...INK).text(t, 40, y); return y + 8 }
  const space = (y: number, need: number) => { if (y + need > h - 50) { doc.addPage(); return 50 } return y }

  const s = r.summary
  let y = heading('1. Ringkasan kegiatan', 108)
  table({ startY: y, body: [
    ['Mulai', s.started, 'Berakhir', s.ended],
    ['Peserta aktif', String(s.participants), 'Challenge terbit', `${s.challenges} (${fmtNum(s.points)} poin per divisi gabungan)`],
    ['Total submission', String(s.submissions), 'Accepted / Incorrect', `${s.accepted} / ${s.incorrect} (akurasi ${fmtPct(s.accuracy)})`],
  ], styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240] }, columnStyles: { 0: { fontStyle: 'bold' }, 2: { fontStyle: 'bold' } } })

  y = heading('2. Performa tim', lastY() + 24)
  table({ startY: y, head: [['Divisi', 'Peserta', 'Poin', 'Pencapaian', 'Solved', 'Submission', 'Accepted', 'Incorrect']],
    body: r.teams.map((t) => [t.team.name, t.participants, `${fmtNum(t.points)} / ${fmtNum(t.max)}`, fmtPct(t.pct), `${t.solved} / ${t.possible}`, t.submissions, t.accepted, t.incorrect]) })

  // Grafik batang pencapaian tim (digambar langsung dengan primitif PDF).
  y = space(lastY() + 24, 30 + r.teams.length * 22)
  y = heading('Grafik pencapaian tim', y) + 6
  r.teams.forEach((t, i) => {
    const yy = y + i * 22
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...INK).text(t.team.name, 40, yy + 10)
    doc.setFillColor(226, 232, 240).rect(170, yy, 300, 13, 'F')
    doc.setFillColor(...CYAN).rect(170, yy, Math.max(0, Math.min(100, t.pct)) * 3, 13, 'F')
    doc.text(fmtPct(t.pct), 478, yy + 10)
  })

  y = space(y + r.teams.length * 22 + 20, 120)
  y = heading('3. Skor individu', y)
  table({ startY: y, head: [['Rank', 'Peserta', 'ID', 'Divisi', 'Poin', 'Persen', 'Solved', 'Salah']],
    body: r.ranked.map((x) => [x.rank, x.participant.name, x.participant.code, r.teamName(x.participant.team_id), `${fmtNum(x.points)} / ${fmtNum(x.max)}`, fmtPct(x.pct), `${x.solved} / ${x.total}`, x.incorrect]),
    columnStyles: { 0: { halign: 'center', fontStyle: 'bold' } } })

  y = space(lastY() + 24, 120)
  y = heading('4. Tingkat penyelesaian challenge', y)
  table({ startY: y, head: [['Kode', 'Challenge', 'Divisi', 'Level', 'Poin', 'Solved', 'Tingkat', 'Percobaan']],
    body: r.stats.map((x) => [x.challenge.code, x.challenge.title, r.teamName(x.challenge.team_id), DIFFICULTY_LABEL[x.challenge.difficulty], x.challenge.points,
      `${x.solvers} / ${x.eligible}`, fmtPct(x.rate), x.attempts]) })
  y = space(lastY() + 16, 90)
  table({ startY: y, head: [['Tingkat kesulitan', 'Challenge', 'Solve', 'Kemungkinan', 'Tingkat']],
    body: r.diff.map((x) => [DIFFICULTY_LABEL[x.difficulty], x.challenges, x.solved, x.possible, fmtPct(x.rate)]) })

  y = space(lastY() + 24, 120)
  y = heading('5. Analisis skenario serangan', y)
  table({ startY: y, head: [['ID', 'Skenario', 'Serangan', 'Level', 'Status', 'Divisi', 'Challenge', 'Progress']],
    body: r.scen.map((x) => [x.scenario.code, x.scenario.name, ATTACK_LABEL[x.scenario.attack_type], DIFFICULTY_LABEL[x.scenario.difficulty], SCENARIO_STATUS_LABEL[x.scenario.status],
      x.divisions.map(r.teamName).join(', '), x.challenges.length, fmtPct(x.progress)]) })

  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(...MUTED)
    doc.text('Cyber Drill Arena - dokumen dihasilkan otomatis', 40, h - 24)
    doc.text(`Halaman ${i} / ${n}`, w - 40, h - 24, { align: 'right' })
  }
  doc.save(`${slug(d.settings.event_name)}-laporan-ctf-${stamp()}.pdf`)
}

export async function ctfReportXlsx(d: Dataset, c: CtfDataset) {
  const XLSX = await import('xlsx')
  const r = buildReport(d, c)
  const s = r.summary
  const wb = XLSX.utils.book_new()
  const add = (name: string, rows: (string | number)[][]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    ws['!cols'] = rows[0].map((_, i) => ({ wch: Math.min(48, Math.max(10, ...rows.map((row) => String(row[i] ?? '').length + 2))) }))
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  add('Ringkasan', [['Item', 'Nilai'], ['Kegiatan', d.settings.event_name], ['Status drill', s.status], ['Mulai', s.started], ['Berakhir', s.ended],
    ['Peserta aktif', s.participants], ['Challenge terbit', s.challenges], ['Total submission', s.submissions], ['Accepted', s.accepted], ['Incorrect', s.incorrect],
    ['Already Solved', s.already], ['Akurasi submit (%)', Math.round(s.accuracy * 10) / 10]])
  add('Performa Tim', [['Divisi', 'Peserta', 'Poin', 'Poin maks', 'Pencapaian (%)', 'Solved', 'Kemungkinan', 'Submission', 'Accepted', 'Incorrect'],
    ...r.teams.map((t) => [t.team.name, t.participants, t.points, t.max, t.pct, t.solved, t.possible, t.submissions, t.accepted, t.incorrect])])
  add('Skor Individu', [['Rank', 'Peserta', 'ID', 'Divisi', 'Total poin', 'Poin maks', 'Persen', 'Solved', 'Total challenge', 'Percobaan', 'Salah', 'Solve terakhir'],
    ...r.ranked.map((x) => [x.rank, x.participant.name, x.participant.code, r.teamName(x.participant.team_id), x.points, x.max, x.pct, x.solved, x.total, x.attempts, x.incorrect, fmtDateTime(x.lastSolveAt)])])
  add('Temuan Baru', [['Waktu', 'Peserta', 'Jenis', 'Judul', 'Keparahan', 'Target', 'Status', 'Poin bonus', 'Catatan verifikator'],
    ...c.findings.map((f) => [fmtDateTime(f.created_at), d.participants.find((p) => p.id === f.participant_id)?.name ?? '-', FINDING_KIND_LABEL[f.kind], f.title, SEVERITY_LABEL[f.severity], f.target, FINDING_STATUS_LABEL[f.status], f.points, f.reviewer_note])])
  add('Challenge', [['Kode', 'Challenge', 'Divisi', 'Kategori', 'Level', 'Poin', 'Terbit', 'Solved', 'Berhak', 'Tingkat (%)', 'Percobaan'],
    ...r.stats.map((x) => [x.challenge.code, x.challenge.title, r.teamName(x.challenge.team_id), x.challenge.category, DIFFICULTY_LABEL[x.challenge.difficulty], x.challenge.points,
      x.challenge.published ? 'Ya' : 'Tidak', x.solvers, x.eligible, Math.round(x.rate * 10) / 10, x.attempts])])
  add('Skenario', [['ID', 'Skenario', 'Serangan', 'Level', 'Status', 'Divisi', 'Challenge', 'Solve', 'Kemungkinan', 'Progress (%)'],
    ...r.scen.map((x) => [x.scenario.code, x.scenario.name, ATTACK_LABEL[x.scenario.attack_type], DIFFICULTY_LABEL[x.scenario.difficulty], SCENARIO_STATUS_LABEL[x.scenario.status],
      x.divisions.map(r.teamName).join(', '), x.challenges.length, x.solved, x.possible, x.progress])])
  const part = new Map(d.participants.map((p) => [p.id, p])), chal = new Map(c.challenges.map((x) => [x.id, x]))
  add('Submission', [['Waktu', 'Peserta', 'ID', 'Challenge', 'Hasil'],
    ...c.submissions.map((x) => [fmtDateTime(x.at), part.get(x.participant_id)?.name ?? '-', part.get(x.participant_id)?.code ?? '-', chal.get(x.challenge_id)?.code ?? '-', x.status])])
  XLSX.writeFile(wb, `${slug(d.settings.event_name)}-laporan-ctf-${stamp()}.xlsx`)
}
