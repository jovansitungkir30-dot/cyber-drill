import { useMemo, useState, type ReactNode } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { DIFF_COLOR, SERIES } from '@/components/ctf/ui'
import { useCtfData } from '@/components/ctf/useCtfData'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { StatCard, StatGrid } from '@/components/StatCard'
import { Select } from '@/components/ui/form'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import {
  applyFilter, computeScores, difficultyStats, NO_FILTER, radarForTeam, scenarioStats, scoreDistribution, submissionTimeline, teamStats, type AnalyticsFilter,
} from '@/lib/ctf/engine'
import { DIFFICULTY_LABEL } from '@/lib/ctf/types'
import { CHART, tooltipStyle } from '@/lib/chart'
import { fmtPct } from '@/lib/scoring'

const Box = ({ title, description, children, empty, className }: { title: string; description?: string; children: ReactNode; empty?: boolean; className?: string }) => (
  <Card className={className}>
    <CardHeader title={title} description={description} />
    <CardBody>{empty ? <EmptyState title="Belum ada data untuk filter ini" /> : <div className="h-64">{children}</div>}</CardBody>
  </Card>
)
const ATTACK_COLOR = { rce: '#4f8dff', lfi: '#4f8dff', xss: '#4f8dff' } as const
const axis = { stroke: CHART.axis, fontSize: 12, tickLine: false } as const

export default function Analytics() {
  const { ctf, data } = useCtfData()
  const [f, setF] = useState<AnalyticsFilter>(NO_FILTER)
  const [now] = useState(() => Date.now())

  const v = useMemo(() => {
    const sel = applyFilter(f, now, data.participants, ctf.challenges, ctf.submissions)
    const scores = computeScores(sel.participants, sel.challenges, sel.submissions, ctf.findings)
    const teams = data.teams.filter((t) => f.team === 'all' || t.id === f.team)
    const ts = teamStats(teams, scores, sel.submissions, sel.challenges)
    return {
      sel, scores, ts,
      dist: scoreDistribution(scores),
      timeline: submissionTimeline(sel.submissions),
      diff: difficultyStats(sel.challenges, sel.participants, sel.submissions).map((d) => ({ ...d, name: DIFFICULTY_LABEL[d.difficulty], unsolved: d.possible - d.solved })),
      scen: scenarioStats(ctf.scenarios.filter((s) => f.scenario === 'all' || s.id === f.scenario), sel.challenges, sel.participants, sel.submissions),
      radar: teams.map((t) => ({ team: t, rows: radarForTeam(t, sel.challenges, sel.participants, sel.submissions) })),
    }
  }, [f, now, data, ctf])

  const partOptions = data.participants.filter((p) => f.team === 'all' || p.team_id === f.team)
  const set = (patch: Partial<AnalyticsFilter>) => setF((s) => ({ ...s, ...patch }))
  const hasSubs = v.sel.submissions.length > 0
  const teamBars = v.ts.map((t) => ({
    name: t.team.name, color: t.team.color, pct: t.pct,
    akurasi: t.accepted + t.incorrect ? Math.round((t.accepted / (t.accepted + t.incorrect)) * 1000) / 10 : 0,
    solved: t.solved, unsolved: Math.max(0, t.possible - t.solved),
  }))
  const totals = { all: v.sel.submissions.length, ok: v.sel.submissions.filter((s) => s.status === 'accepted').length, bad: v.sel.submissions.filter((s) => s.status === 'incorrect').length }

  return (
    <>
      <PageHeader title="Analytics" mascot="monitor" description="Seluruh grafik dihitung dari data submission aktual dan ikut berubah saat peserta mengirim flag." />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select value={f.hours ?? ''} onChange={(e) => set({ hours: e.target.value ? Number(e.target.value) : null })} aria-label="Rentang waktu">
          <option value="">Semua waktu</option><option value="1">1 jam terakhir</option><option value="3">3 jam terakhir</option><option value="6">6 jam terakhir</option></Select>
        <Select value={f.team} onChange={(e) => set({ team: e.target.value, participant: 'all' })} aria-label="Filter tim">
          <option value="all">Semua tim</option>{data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
        <Select value={f.participant} onChange={(e) => set({ participant: e.target.value })} aria-label="Filter peserta">
          <option value="all">Semua peserta</option>{partOptions.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</Select>
        <Select value={f.scenario} onChange={(e) => set({ scenario: e.target.value })} aria-label="Filter skenario">
          <option value="all">Semua skenario</option>{ctf.scenarios.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</Select>
      </div>

      <StatGrid>
        <StatCard label="Total submission" value={totals.all} sub="sesuai filter" />
        <StatCard label="Accepted" value={<span className="text-success">{totals.ok}</span>} sub="flag benar" />
        <StatCard label="Incorrect" value={<span className="text-destructive">{totals.bad}</span>} sub="flag salah" />
        <StatCard label="Akurasi" value={fmtPct(totals.ok + totals.bad ? (totals.ok / (totals.ok + totals.bad)) * 100 : 0)} sub="accepted ÷ (accepted + incorrect)" />
      </StatGrid>

      <div className="grid gap-5 lg:grid-cols-2">
        <Box title="Aktivitas flag submission" description={`Per 30 menit · total ${totals.all} · accepted ${totals.ok} · incorrect ${totals.bad}`} empty={!hasSubs} className="lg:col-span-2">
          <ResponsiveContainer><LineChart data={v.timeline} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="label" {...axis} minTickGap={24} /><YAxis allowDecimals={false} {...axis} axisLine={false} />
            <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Line dataKey="total" name="Total" stroke={SERIES.total} strokeWidth={2} dot={false} />
            <Line dataKey="accepted" name="Accepted" stroke={SERIES.accepted} strokeWidth={2} dot={false} />
            <Line dataKey="incorrect" name="Incorrect" stroke={SERIES.incorrect} strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer>
        </Box>
        <Box title="Distribusi skor peserta" description="Jumlah peserta per rentang persentase skor" empty={v.scores.length === 0}>
          <ResponsiveContainer><BarChart data={v.dist} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="bin" {...axis} /><YAxis allowDecimals={false} {...axis} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(x) => [x, 'Peserta']} />
            <Bar dataKey="count" fill={CHART.primary} radius={[3, 3, 0, 0]} maxBarSize={56} /></BarChart></ResponsiveContainer>
        </Box>

        <Box title="Perbandingan performa tim" description="Pencapaian skor vs akurasi submission (accepted ÷ accepted+incorrect)" empty={v.ts.length === 0}>
          <ResponsiveContainer><BarChart data={teamBars} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis domain={[0, 100]} unit="%" {...axis} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(x) => fmtPct(Number(x))} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="pct" name="Pencapaian skor" fill={CHART.primary} radius={[3, 3, 0, 0]} maxBarSize={40} />
            <Bar dataKey="akurasi" name="Akurasi submit" fill={CHART.warning} radius={[3, 3, 0, 0]} maxBarSize={40} /></BarChart></ResponsiveContainer>
        </Box>

        <Box title="Penyelesaian challenge" description="Pasangan peserta × challenge yang selesai vs belum, per divisi" empty={v.ts.every((t) => t.possible === 0)}>
          <ResponsiveContainer><BarChart data={teamBars} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis allowDecimals={false} {...axis} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="solved" name="Selesai" stackId="a" fill={SERIES.solved} maxBarSize={56} />
            <Bar dataKey="unsolved" name="Belum" stackId="a" fill={SERIES.unsolved} radius={[3, 3, 0, 0]} maxBarSize={56} /></BarChart></ResponsiveContainer>
        </Box>


        <Box title="Progress skenario" description="Persentase solve terhadap seluruh peserta × challenge pada skenario" empty={v.scen.length === 0}>
          <ResponsiveContainer><BarChart data={v.scen.map((s) => ({ name: s.scenario.code + ' ' + s.scenario.attack_type.toUpperCase(), progress: s.progress }))} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} horizontal={false} /><XAxis type="number" domain={[0, 100]} unit="%" {...axis} /><YAxis type="category" dataKey="name" width={90} {...axis} />
            <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(x) => [fmtPct(Number(x)), 'Progress']} />
            <Bar dataKey="progress" radius={[0, 3, 3, 0]} maxBarSize={32}>{v.scen.map((x) => <Cell key={x.scenario.id} fill={ATTACK_COLOR[x.scenario.attack_type]} />)}</Bar></BarChart></ResponsiveContainer>
        </Box>

        <Box title="Analisis tingkat kesulitan" description="Tingkat penyelesaian (solve ÷ peserta yang berhak) per level" empty={v.diff.every((d) => d.challenges === 0)}>
          <ResponsiveContainer><BarChart data={v.diff} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis domain={[0, 100]} unit="%" {...axis} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(x, _n, p) => [`${fmtPct(Number(x))} (${p.payload.solved}/${p.payload.possible})`, 'Selesai']} />
            <Bar dataKey="rate" radius={[3, 3, 0, 0]} maxBarSize={56}>{v.diff.map((d) => <Cell key={d.difficulty} fill={DIFF_COLOR[d.difficulty]} />)}</Bar></BarChart></ResponsiveContainer>
        </Box>
      </div>

      <Card className="mt-5">
        <CardHeader title="Radar kemampuan tim" description="Persentase poin yang diraih tim pada tiap indikator keahlian" />
        <CardBody>
          {v.radar.length === 0 ? <EmptyState title="Tidak ada tim" /> : (
            <div className="grid gap-6 md:grid-cols-3">
              {v.radar.map(({ team, rows }) => (
                <div key={team.id}>
                  <div className="mb-1 flex items-center justify-center gap-2 text-sm font-medium"><span className="h-2 w-2 rounded-sm" style={{ background: team.color }} />{team.name}</div>
                  <div className="h-60">
                    <ResponsiveContainer><RadarChart data={rows} outerRadius="68%">
                      <PolarGrid stroke={CHART.grid} /><PolarAngleAxis dataKey="skill" tick={{ fill: CHART.axis, fontSize: 10 }} />
                      <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                      <Tooltip {...tooltipStyle} formatter={(x) => [fmtPct(Number(x)), 'Pencapaian']} />
                      <Radar dataKey="pct" stroke={team.color} fill={team.color} fillOpacity={0.3} /></RadarChart></ResponsiveContainer>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </>
  )
}
