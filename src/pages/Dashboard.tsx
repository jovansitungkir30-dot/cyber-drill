import { Activity, Bug, CheckCircle2, Gauge, Medal, Target, Users, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { StatCard } from '@/components/StatCard'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Progress, EmptyState, PageHeader } from '@/components/ui/misc'
import { useApp } from '@/context/AppContext'
import { describeAudit } from '@/lib/audit'
import { CHART, tooltipStyle } from '@/lib/chart'
import { fmtNum, fmtPct, teamStats, vulnStats } from '@/lib/scoring'
import { fmtDateTime } from '@/lib/utils'

export default function Dashboard() {
  const { data, ranked, scores, stats, isAdmin } = useApp()
  const d = data!
  const activeVulns = d.vulnerabilities.filter((v) => v.active)
  const maxTotal = activeVulns.reduce((s, v) => s + v.max_points, 0)
  const teams = d.teams.map((t) => teamStats(t, scores))
  const vulns = activeVulns.map((v) => vulnStats(v, scores))
  const top = stats.top

  return (
    <>
      <PageHeader title="Dashboard" mascot="monitor" description="Ringkasan performa seluruh peserta Cyber Drill secara real-time." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Peserta aktif" value={stats.participants} icon={<UserRound className="h-4 w-4" />} sub={`${d.participants.length} terdaftar`} />
        <StatCard label="Tim" value={d.teams.length} icon={<Users className="h-4 w-4" />} />
        <StatCard label="Kerentanan aktif" value={activeVulns.length} icon={<Bug className="h-4 w-4" />} sub={`${d.vulnerabilities.length - activeVulns.length} nonaktif`} />
        <StatCard label="Total poin maks." value={fmtNum(maxTotal)} icon={<Target className="h-4 w-4" />}
          sub={activeVulns.some((v) => v.team_id) ? 'Beberapa kerentanan khusus tim' : 'Per peserta'} />
        <StatCard label="Rata-rata skor" value={fmtNum(stats.avgPoints)} icon={<Gauge className="h-4 w-4" />} sub={`${fmtPct(stats.avgPct)} dari maksimal`} />
        <StatCard label="Skor tertinggi" value={top ? fmtNum(top.points) : '—'} icon={<Medal className="h-4 w-4" />}
          sub={top ? `${top.participant.name} · ${fmtPct(top.pct)}` : 'Belum ada data'} />
        <StatCard label="Tingkat penyelesaian" value={fmtPct(stats.completionRate)} icon={<CheckCircle2 className="h-4 w-4" />} sub="Penilaian berstatus Completed" />
        <StatCard label="Total penilaian" value={d.evaluations.length} icon={<Activity className="h-4 w-4" />} sub="Tercatat di database" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Distribusi skor" description="Jumlah peserta per rentang persentase pencapaian" />
          <CardBody>
            {stats.participants === 0 ? <EmptyState title="Belum ada peserta aktif" /> : (
              <div className="h-60">
                <ResponsiveContainer>
                  <BarChart data={stats.distribution} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="label" stroke={CHART.axis} fontSize={12} tickLine={false} />
                    <YAxis allowDecimals={false} stroke={CHART.axis} fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(v) => [`${v} peserta`, 'Jumlah']} />
                    <Bar dataKey="count" fill={CHART.primary} radius={[3, 3, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Performa per kategori tim" description="Persentase pencapaian ternormalisasi (poin diperoleh dibagi poin tersedia)" />
          <CardBody>
            {teams.every((t) => t.participants === 0) ? <EmptyState title="Belum ada data tim" /> : (
              <div className="h-60">
                <ResponsiveContainer>
                  <BarChart data={teams.map((t) => ({ name: t.team.name, pct: t.pct, color: t.team.color }))} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="name" stroke={CHART.axis} fontSize={12} tickLine={false} />
                    <YAxis domain={[0, 100]} unit="%" stroke={CHART.axis} fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: CHART.cursor }} formatter={(v) => [fmtPct(Number(v)), 'Pencapaian']} />
                    <Bar dataKey="pct" radius={[3, 3, 0, 0]} maxBarSize={56}>
                      {teams.map((t) => <Cell key={t.team.id} fill={t.team.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Top 5 peserta" action={<Link to="/leaderboard" className="text-xs text-primary hover:underline">Lihat semua</Link>} />
          {ranked.length === 0 ? <EmptyState title="Belum ada skor" /> : (
            <ul className="divide-y">
              {ranked.slice(0, 5).map((r) => (
                <li key={r.participant.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="num w-6 text-sm text-muted-foreground">{r.rank}</span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/participants/${r.participant.id}`} className="block truncate text-sm font-medium hover:text-primary">{r.participant.name}</Link>
                    <Progress value={r.pct} className="mt-1.5" />
                  </div>
                  <span className="num text-sm">{fmtNum(r.points)}<span className="text-muted-foreground">/{fmtNum(r.max)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Penyelesaian per kerentanan" description="Persentase peserta relevan yang berstatus Completed" />
          {vulns.length === 0 ? <EmptyState title="Belum ada kerentanan aktif" /> : (
            <ul className="space-y-4 p-5">
              {vulns.map((v) => (
                <li key={v.vulnerability.id}>
                  <div className="mb-1.5 flex items-baseline justify-between text-sm">
                    <span>{v.vulnerability.name} <span className="num text-xs text-muted-foreground">· {fmtNum(v.vulnerability.max_points)} poin</span></span>
                    <span className="num text-xs text-muted-foreground">{v.completed}/{v.applicable} · {fmtPct(v.completionRate)}</span>
                  </div>
                  <Progress value={v.completionRate} tone="success" />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {isAdmin && (
          <Card className="lg:col-span-2">
            <CardHeader title="Aktivitas terbaru" action={<Link to="/audit" className="text-xs text-primary hover:underline">Audit log</Link>} />
            {d.audit.length === 0 ? <EmptyState title="Belum ada aktivitas" /> : (
              <ul className="divide-y">
                {d.audit.slice(0, 6).map((a) => {
                  const v = describeAudit(a, d)
                  return (
                    <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-5 py-2.5 text-sm">
                      <span className="num w-36 shrink-0 text-xs text-muted-foreground">{fmtDateTime(a.at)}</span>
                      <span className="font-medium">{a.actor_name || 'system'}</span>
                      <span className="text-muted-foreground">{v.entity.toLowerCase()} {v.action}</span>
                      <span className="truncate">{v.subject}</span>
                      {v.detail && <span className="num truncate text-xs text-muted-foreground">{v.detail}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
