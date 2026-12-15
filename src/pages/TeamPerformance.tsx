import { Crown, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { EmptyState, PageHeader, Progress, Table, Td, Th } from '@/components/ui/misc'
import { useApp } from '@/context/AppContext'
import { CHART, tooltipStyle } from '@/lib/chart'
import { fmtNum, fmtPct, teamStats } from '@/lib/scoring'

export default function TeamPerformance() {
  const { data, scores } = useApp()
  const d = data!
  const stats = d.teams.map((t) => teamStats(t, scores))
  const activeVulns = d.vulnerabilities.filter((v) => v.active)

  return (
    <>
      <PageHeader title="Performa Tim" mascot="hacker" description="Perbandingan antartim berdasarkan pencapaian ternormalisasi." />
      <div className="mb-6 flex items-start gap-2.5 rounded-md border bg-card px-4 py-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>Agar adil, tim dibandingkan dengan <b className="text-foreground">persentase pencapaian</b> (total poin dibagi total poin maksimal yang relevan bagi peserta tim tersebut) dan tingkat penyelesaian, bukan poin mentah — sehingga jumlah peserta dan bobot kerentanan yang berbeda antartim tidak menimbulkan bias.</p>
      </div>

      {stats.length === 0 ? <Card><EmptyState title="Belum ada tim" /></Card> : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {stats.map((s) => (
              <Card key={s.team.id} className="overflow-hidden">
                <div className="h-0.5" style={{ background: s.team.color }} />
                <CardBody className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div><h3 className="font-semibold">{s.team.name}</h3><p className="num text-xs text-muted-foreground">{s.participants} peserta aktif</p></div>
                    <div className="num text-right text-2xl font-semibold" style={{ color: s.team.color }}>{fmtPct(s.pct)}</div>
                  </div>
                  <Progress value={s.pct} />
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="label-mono">Total poin</dt><dd className="num mt-0.5">{fmtNum(s.totalPoints)} <span className="text-muted-foreground">/ {fmtNum(s.maxPossible)}</span></dd></div>
                    <div><dt className="label-mono">Rata-rata</dt><dd className="num mt-0.5">{fmtNum(s.avgPoints)}</dd></div>
                    <div><dt className="label-mono">Penyelesaian</dt><dd className="num mt-0.5">{fmtPct(s.completionRate)} <span className="text-xs text-muted-foreground">({s.completedSlots}/{s.totalSlots})</span></dd></div>
                    <div className="min-w-0"><dt className="label-mono">Terbaik</dt>
                      <dd className="mt-0.5 truncate">{s.best && s.best.points > 0
                        ? <Link to={`/participants/${s.best.participant.id}`} className="inline-flex items-center gap-1 hover:text-primary"><Crown className="h-3.5 w-3.5 text-warning" />{s.best.participant.name}</Link> : '—'}</dd></div>
                  </dl>
                </CardBody>
              </Card>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Perbandingan antartim" description="Pencapaian vs tingkat penyelesaian (%)" />
              <CardBody>
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={stats.map((s) => ({ name: s.team.name, Pencapaian: s.pct, Penyelesaian: s.completionRate }))} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="name" stroke={CHART.axis} fontSize={12} tickLine={false} />
                      <YAxis domain={[0, 100]} unit="%" stroke={CHART.axis} fontSize={12} tickLine={false} axisLine={false} />
                      <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(v) => fmtPct(Number(v))} />
                      <Legend wrapperStyle={{ fontSize: 12, color: CHART.axis }} />
                      <Bar dataKey="Pencapaian" fill={CHART.primary} radius={[3, 3, 0, 0]} maxBarSize={36} />
                      <Bar dataKey="Penyelesaian" fill={CHART.success} radius={[3, 3, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Penyelesaian kerentanan per tim" description="% peserta tim yang berstatus Completed" />
              {activeVulns.length === 0 ? <EmptyState title="Belum ada kerentanan aktif" /> : (
                <Table>
                  <thead><tr><Th>Kerentanan</Th>{stats.map((s) => <Th key={s.team.id} right>{s.team.name}</Th>)}</tr></thead>
                  <tbody>
                    {activeVulns.map((v) => (
                      <tr key={v.id}>
                        <Td>{v.name} <span className="num text-xs text-muted-foreground">· {fmtNum(v.max_points)}</span></Td>
                        {stats.map((s) => {
                          const rows = scores.filter((x) => x.participant.team_id === s.team.id).flatMap((x) => x.rows.filter((r) => r.vulnerability.id === v.id))
                          const done = rows.filter((r) => r.status === 'completed').length
                          return <Td key={s.team.id} right className="num">{rows.length ? `${done}/${rows.length}` : <span className="text-muted-foreground">n/a</span>}</Td>
                        })}
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  )
}
