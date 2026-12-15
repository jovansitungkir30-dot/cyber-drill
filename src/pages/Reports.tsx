import { FileSpreadsheet, FileText, Trophy, User, Users, Bug } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { Select } from '@/components/ui/form'
import { PageHeader } from '@/components/ui/misc'
import { useToast } from '@/components/ui/toast'
import { useApp } from '@/context/AppContext'
import { errMessage } from '@/lib/utils'
import { scoreParticipant } from '@/lib/scoring'

function ReportCard({ icon, title, desc, children }: { icon: ReactNode; title: string; desc: string; children: ReactNode }) {
  return (
    <Card><CardBody className="flex h-full flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="rounded-md border bg-muted p-2 text-primary">{icon}</div>
        <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{desc}</p></div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">{children}</div>
    </CardBody></Card>
  )
}

export default function Reports() {
  const { data, ranked, scores } = useApp()
  const toast = useToast()
  const d = data!
  const [busy, setBusy] = useState('')
  const [pid, setPid] = useState(d.participants[0]?.id ?? '')

  async function run(key: string, fn: (r: typeof import('@/lib/reports')) => Promise<void>) {
    setBusy(key)
    try { await fn(await import('@/lib/reports')) } catch (e) { toast('error', errMessage(e)) } finally { setBusy('') }
  }
  const B = ({ k, label, icon, onClick, disabled }: { k: string; label: string; icon: ReactNode; onClick: () => void; disabled?: boolean }) =>
    <Button variant="outline" size="sm" loading={busy === k} disabled={disabled} onClick={onClick}>{icon}{label}</Button>
  const empty = ranked.length === 0

  return (
    <>
      <PageHeader title="Laporan & Ekspor" mascot="server" description="Dokumentasi resmi kegiatan Cyber Drill. Seluruh laporan memakai data terkini." />
      <div className="grid gap-4 md:grid-cols-2">
        <ReportCard icon={<FileSpreadsheet className="h-5 w-5" />} title="Hasil penilaian lengkap (Excel)" desc="Workbook berisi Leaderboard, Hasil Penilaian per peserta-kerentanan, Matriks Poin, Rekap Tim, dan Rekap Kerentanan.">
          <B k="x" icon={<FileSpreadsheet className="h-4 w-4" />} label="Unduh .xlsx" disabled={empty} onClick={() => void run('x', (r) => r.buildWorkbook(d, ranked, 'hasil-penilaian'))} />
        </ReportCard>
        <ReportCard icon={<Trophy className="h-5 w-5" />} title="Leaderboard (PDF)" desc="Peringkat seluruh peserta aktif sesuai aturan seri yang dikonfigurasi.">
          <B k="l" icon={<FileText className="h-4 w-4" />} label="Unduh PDF" disabled={empty} onClick={() => void run('l', (r) => r.leaderboardPdf(d, ranked, 'Semua Tim'))} />
        </ReportCard>
        <ReportCard icon={<User className="h-5 w-5" />} title="Laporan individu peserta (PDF)" desc="Identitas, skor, hasil per kerentanan, catatan evaluator, dan riwayat perubahan nilai.">
          <div className="w-full sm:w-56"><Select value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Pilih peserta">
            {d.participants.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
          </Select></div>
          <B k="p" icon={<FileText className="h-4 w-4" />} label="Unduh PDF" disabled={!pid} onClick={() => void run('p', async (r) => {
            const p = d.participants.find((x) => x.id === pid)!
            const rk = ranked.find((x) => x.participant.id === pid)
            await r.participantPdf(d, rk ?? scoreParticipant(p, d.vulnerabilities, d.evaluations), rk?.rank ?? null, ranked.length)
          })} />
        </ReportCard>
        <ReportCard icon={<Users className="h-5 w-5" />} title="Rekapitulasi seluruh tim (PDF)" desc="Perbandingan ternormalisasi antartim beserta rincian peserta tiap tim.">
          <B k="t" icon={<FileText className="h-4 w-4" />} label="Unduh PDF" disabled={empty} onClick={() => void run('t', (r) => r.teamsPdf(d, scores, ranked))} />
        </ReportCard>
        <ReportCard icon={<Bug className="h-5 w-5" />} title="Rekapitulasi penyelesaian kerentanan" desc="Jumlah peserta yang menyelesaikan, sedang berjalan, dan gagal untuk setiap kerentanan.">
          <B k="v" icon={<FileText className="h-4 w-4" />} label="PDF" disabled={empty} onClick={() => void run('v', (r) => r.vulnerabilitiesPdf(d, scores))} />
          <B k="vx" icon={<FileSpreadsheet className="h-4 w-4" />} label="Excel" disabled={empty} onClick={() => void run('vx', async (r) => { await r.buildWorkbook(d, ranked, 'rekap-kerentanan', ['Rekap Kerentanan']) })} />
        </ReportCard>
      </div>
    </>
  )
}
