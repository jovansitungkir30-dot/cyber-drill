// Pembuatan laporan PDF & Excel. Dimuat secara lazy (dynamic import) agar bundle awal tetap kecil.
import { describeAudit } from './audit'
import { fmtNum, fmtPct, teamStats, vulnStats, type ParticipantScore, type RankedScore } from './scoring'
import { PARTICIPANT_STATUS_LABEL, STATUS_LABEL, TIE_BREAKER_LABEL, type Dataset } from './types'
import { fmtDateTime } from './utils'

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const stamp = () => new Date().toISOString().slice(0, 10)
const teamName = (d: Dataset, id: string | null) => (id ? d.teams.find((t) => t.id === id)?.name ?? '-' : 'Semua tim')
const fileBase = (d: Dataset, kind: string) => `${slug(d.settings.event_name)}-${kind}-${stamp()}`

type RGB = [number, number, number]
const NAVY: RGB = [10, 16, 32], CYAN: RGB = [34, 211, 238], INK: RGB = [30, 41, 59], MUTED: RGB = [100, 116, 139]

async function newDoc(d: Dataset, title: string, subtitle?: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  doc.setFillColor(...NAVY).rect(0, 0, w, 78, 'F')
  doc.setFillColor(...CYAN).rect(0, 78, w, 3, 'F')
  doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(18).text(title, 40, 38)
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(180, 200, 220)
  doc.text(`${d.settings.event_name}${subtitle ? '  |  ' + subtitle : ''}`, 40, 56)
  doc.text(`Dibuat ${fmtDateTime(new Date().toISOString())}`, w - 40, 56, { align: 'right' })
  doc.setTextColor(...INK)
  const table = (opts: Parameters<typeof autoTable>[1]) => autoTable(doc, {
    theme: 'grid', margin: { left: 40, right: 40 },
    styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240], textColor: INK },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 247, 251] },
    ...opts,
  })
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const heading = (text: string, y: number) => { doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...INK).text(text, 40, y); return y + 8 }
  const finish = (name: string) => {
    const n = doc.getNumberOfPages(), h = doc.internal.pageSize.getHeight()
    for (let i = 1; i <= n; i++) {
      doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(...MUTED)
      doc.text('Cyber Drill Scoring System - dokumen dihasilkan otomatis', 40, h - 24)
      doc.text(`Halaman ${i} / ${n}`, w - 40, h - 24, { align: 'right' })
    }
    doc.save(`${name}.pdf`)
  }
  return { doc, table, lastY, heading, finish }
}

export async function leaderboardPdf(d: Dataset, rows: RankedScore[], label: string) {
  const r = await newDoc(d, 'Leaderboard', label)
  r.doc.setFontSize(9).setTextColor(...MUTED).text(`Aturan seri: ${TIE_BREAKER_LABEL[d.settings.tie_breaker]}`, 40, 102)
  r.table({
    startY: 112,
    head: [['Rank', 'Nama peserta', 'ID', 'Tim', 'Poin', 'Persentase', 'Selesai']],
    body: rows.map((x) => [x.rank, x.participant.name, x.participant.code, teamName(d, x.participant.team_id),
      `${fmtNum(x.points)} / ${fmtNum(x.max)}`, fmtPct(x.pct), `${x.completed} / ${x.total}`]),
    columnStyles: { 0: { halign: 'center', fontStyle: 'bold' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  })
  r.finish(fileBase(d, 'leaderboard'))
}

export async function leaderboardXlsx(d: Dataset, rows: RankedScore[], label: string) {
  return buildWorkbook(d, rows, `leaderboard-${slug(label)}`, ['Leaderboard'])
}

export async function participantPdf(d: Dataset, s: ParticipantScore, rank: number | null, total: number) {
  const p = s.participant
  const r = await newDoc(d, 'Laporan Individu Peserta', p.name)
  r.table({
    startY: 100, theme: 'plain', styles: { fontSize: 10, cellPadding: 3 },
    body: [
      ['Nama', p.name, 'Total skor', `${fmtNum(s.points)} / ${fmtNum(s.max)}`],
      ['ID peserta', p.code, 'Persentase', fmtPct(s.pct)],
      ['Kategori tim', teamName(d, p.team_id), 'Peringkat', rank ? `#${rank} dari ${total}` : '-'],
      ['Status', PARTICIPANT_STATUS_LABEL[p.status], 'Kerentanan selesai', `${s.completed} dari ${s.total}`],
    ],
    columnStyles: { 0: { fontStyle: 'bold', textColor: MUTED, cellWidth: 80 }, 2: { fontStyle: 'bold', textColor: MUTED, cellWidth: 100 } },
  })
  let y = r.heading('Hasil per kerentanan', r.lastY() + 26)
  r.table({
    startY: y,
    head: [['Kerentanan', 'Status', 'Poin', 'Catatan evaluator']],
    body: s.rows.map((x) => [`${x.vulnerability.name}\n${x.vulnerability.code}`, STATUS_LABEL[x.status], `${fmtNum(x.points)} / ${fmtNum(x.max)}`, x.evaluation?.notes || '-']),
    columnStyles: { 2: { halign: 'right', cellWidth: 70 }, 1: { cellWidth: 75 } },
  })
  const hist = d.audit.filter((a) => a.entity === 'evaluations' && a.participant_id === p.id).slice(0, 25)
  if (hist.length) {
    y = r.heading('Riwayat perubahan nilai', r.lastY() + 28)
    r.table({
      startY: y, head: [['Waktu', 'Evaluator', 'Kerentanan', 'Perubahan']],
      body: hist.map((a) => [fmtDateTime(a.at), a.actor_name || 'system',
        d.vulnerabilities.find((v) => v.id === a.vulnerability_id)?.name ?? '-', describeAudit(a, d).detail.replace(/→/g, '->')]),
      styles: { fontSize: 8, cellPadding: 4 },
    })
  }
  r.finish(`${fileBase(d, 'laporan')}-${slug(p.code)}`)
}

export async function teamsPdf(d: Dataset, scores: ParticipantScore[], ranked: RankedScore[]) {
  const r = await newDoc(d, 'Rekapitulasi Tim')
  const stats = d.teams.map((t) => teamStats(t, scores))
  r.table({
    startY: 100,
    head: [['Tim', 'Peserta', 'Total poin', 'Rata-rata', 'Pencapaian', 'Penyelesaian', 'Terbaik']],
    body: stats.map((s) => [s.team.name, s.participants, `${fmtNum(s.totalPoints)} / ${fmtNum(s.maxPossible)}`, fmtNum(s.avgPoints), fmtPct(s.pct),
      `${fmtPct(s.completionRate)} (${s.completedSlots}/${s.totalSlots})`, s.best && s.best.points > 0 ? `${s.best.participant.name} (${fmtNum(s.best.points)})` : '-']),
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
  })
  r.doc.setFontSize(8).setTextColor(...MUTED).text('Pencapaian = total poin / total poin maksimal yang relevan bagi peserta tim (perbandingan ternormalisasi).', 40, r.lastY() + 14)
  for (const s of stats) {
    const list = ranked.filter((x) => x.participant.team_id === s.team.id)
    const y = r.heading(`${s.team.name} (${list.length} peserta)`, r.lastY() + 40)
    r.table({
      startY: y, head: [['#', 'Peserta', 'ID', 'Poin', '%', 'Selesai']],
      body: list.map((x, i) => [i + 1, x.participant.name, x.participant.code, `${fmtNum(x.points)} / ${fmtNum(x.max)}`, fmtPct(x.pct), `${x.completed}/${x.total}`]),
      columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    })
  }
  r.finish(fileBase(d, 'rekap-tim'))
}

export async function vulnerabilitiesPdf(d: Dataset, scores: ParticipantScore[]) {
  const r = await newDoc(d, 'Rekapitulasi Penyelesaian Kerentanan')
  r.table({
    startY: 100,
    head: [['ID', 'Kerentanan', 'Tim', 'Bobot', 'Peserta', 'Selesai', 'Progres', 'Gagal', 'Tingkat', 'Poin']],
    body: d.vulnerabilities.map((v) => { const s = vulnStats(v, scores)
      return [v.code + (v.active ? '' : ' (nonaktif)'), v.name, teamName(d, v.team_id), fmtNum(v.max_points), s.applicable, s.completed, s.inProgress, s.failed, fmtPct(s.completionRate), fmtNum(s.pointsAwarded)] }),
    styles: { fontSize: 8, cellPadding: 4 },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
  })
  r.finish(fileBase(d, 'rekap-kerentanan'))
}

type Sheet = 'Leaderboard' | 'Hasil Penilaian' | 'Matriks Poin' | 'Rekap Tim' | 'Rekap Kerentanan'

export async function buildWorkbook(d: Dataset, ranked: RankedScore[], name: string, only?: Sheet[]) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const want = (s: Sheet) => !only || only.includes(s)
  const add = (title: Sheet, rows: (string | number)[][]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    ws['!cols'] = rows[0].map((_, c) => ({ wch: Math.min(48, Math.max(10, ...rows.map((r) => String(r[c] ?? '').length + 2))) }))
    ws['!freeze'] = { xSplit: 0, ySplit: 1 }
    XLSX.utils.book_append_sheet(wb, ws, title)
  }
  const evaluator = (id: string | null | undefined) => d.profiles.find((p) => p.id === id)?.full_name ?? ''

  if (want('Leaderboard')) add('Leaderboard', [
    ['Rank', 'Nama', 'ID', 'Tim', 'Total Poin', 'Poin Maksimal', 'Persentase (%)', 'Kerentanan Selesai', 'Total Kerentanan'],
    ...ranked.map((x) => [x.rank, x.participant.name, x.participant.code, teamName(d, x.participant.team_id), x.points, x.max, x.pct, x.completed, x.total]),
  ])
  if (want('Hasil Penilaian')) add('Hasil Penilaian', [
    ['Peserta', 'ID', 'Tim', 'Kerentanan', 'ID Kerentanan', 'Status', 'Poin', 'Poin Maksimal', 'Catatan', 'Bukti', 'Evaluator', 'Terakhir Diubah'],
    ...ranked.flatMap((x) => x.rows.map((r) => [x.participant.name, x.participant.code, teamName(d, x.participant.team_id), r.vulnerability.name, r.vulnerability.code,
      STATUS_LABEL[r.status], r.points, r.max, r.evaluation?.notes ?? '', r.evaluation?.evidence_url ?? '', evaluator(r.evaluation?.evaluator_id), r.evaluation ? fmtDateTime(r.evaluation.updated_at) : ''])),
  ])
  if (want('Matriks Poin')) {
    const vs = d.vulnerabilities.filter((v) => v.active)
    add('Matriks Poin', [
      ['Peserta', 'ID', 'Tim', ...vs.map((v) => `${v.name} (${v.max_points})`), 'Total', 'Persentase (%)'],
      ...ranked.map((x) => [x.participant.name, x.participant.code, teamName(d, x.participant.team_id),
        ...vs.map((v) => x.rows.find((r) => r.vulnerability.id === v.id)?.points ?? 'n/a'), x.points, x.pct]),
    ])
  }
  if (want('Rekap Tim')) add('Rekap Tim', [
    ['Tim', 'Peserta', 'Total Poin', 'Poin Maksimal Tersedia', 'Pencapaian (%)', 'Rata-rata Poin', 'Penyelesaian (%)', 'Peserta Terbaik'],
    ...d.teams.map((t) => { const s = teamStats(t, ranked)
      return [t.name, s.participants, s.totalPoints, s.maxPossible, s.pct, s.avgPoints, s.completionRate, s.best && s.best.points > 0 ? s.best.participant.name : ''] }),
  ])
  if (want('Rekap Kerentanan')) add('Rekap Kerentanan', [
    ['ID', 'Kerentanan', 'Tim', 'Bobot', 'Aktif', 'Peserta Relevan', 'Completed', 'In Progress', 'Failed', 'Not Started', 'Tingkat Penyelesaian (%)', 'Poin Diberikan'],
    ...d.vulnerabilities.map((v) => { const s = vulnStats(v, ranked)
      return [v.code, v.name, teamName(d, v.team_id), v.max_points, v.active ? 'Ya' : 'Tidak', s.applicable, s.completed, s.inProgress, s.failed, s.notStarted, s.completionRate, s.pointsAwarded] }),
  ])
  XLSX.writeFile(wb, `${slug(d.settings.event_name)}-${name}-${stamp()}.xlsx`)
}
