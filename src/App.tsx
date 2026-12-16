import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { useApp } from '@/context/AppContext'
import { type Role } from '@/lib/types'
import { Layout } from '@/components/Layout'
import { Button } from '@/components/ui/button'
import { ErrorState, Spinner } from '@/components/ui/misc'
import Audit from '@/pages/Audit'
import Dashboard from '@/pages/Dashboard'
import Evaluators from '@/pages/Evaluators'
import Leaderboard from '@/pages/Leaderboard'
import Login from '@/pages/Login'
import Participants from '@/pages/Participants'
import ParticipantDetail from '@/pages/ParticipantDetail'
import Reports from '@/pages/Reports'
import Scoring from '@/pages/Scoring'
import SettingsPage from '@/pages/Settings'
import TeamPerformance from '@/pages/TeamPerformance'
import Vulnerabilities from '@/pages/Vulnerabilities'
import { CtfGate } from '@/components/ctf/CtfGate'
import Analytics from '@/pages/ctf/Analytics'
import ChallengeAdmin from '@/pages/ctf/ChallengeAdmin'
import Challenges from '@/pages/ctf/Challenges'
import Findings from '@/pages/ctf/Findings'
import CtfHome from '@/pages/ctf/CtfHome'
import CtfLeaderboard from '@/pages/ctf/CtfLeaderboard'
import CtfReports from '@/pages/ctf/CtfReports'
import DrillControl from '@/pages/ctf/DrillControl'
import Scenarios from '@/pages/ctf/Scenarios'
import Submissions from '@/pages/ctf/Submissions'
import type { ReactNode } from 'react'
import { canReviewFindings, canSubmitFindings } from '@/lib/types'

/** Halaman submit flag: hanya Pentest & SOC (+ admin sebagai verifikator). GRC tidak submit, tugasnya mereview temuan. */
function TeamOnly({ children }: { children: ReactNode }) {
  const { profile } = useApp()
  const { division } = useParams()
  const ok = division !== 'grc' && (profile?.role === 'admin' || profile?.role === (division as Role))
  return ok ? <>{children}</> : <Navigate to="/ctf" replace />
}

/** Temuan baru: Pentest & SOC (pengaju), GRC dan admin (verifikator). */
function FindingsOnly({ children }: { children: ReactNode }) {
  const { profile } = useApp()
  return canSubmitFindings(profile?.role) || canReviewFindings(profile?.role) ? <>{children}</> : <Navigate to="/ctf" replace />
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useApp()
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />
}

/** Halaman penilaian hanya untuk administrator; role tim diarahkan ke Arena. */
function StaffOnly({ children }: { children: ReactNode }) {
  const { profile } = useApp()
  return profile?.role === 'admin' ? <>{children}</> : <Navigate to="/ctf" replace />
}

export default function App() {
  const { profile, sessionLoading, data, dataLoading, dataError, refresh, signOut } = useApp()

  if (sessionLoading) return <Spinner label="Memeriksa sesi…" />
  if (!profile) return <Login />
  if (!profile.active) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-lg font-semibold">Menunggu aktivasi</h1>
        <p className="max-w-sm text-sm text-muted-foreground">Akun Anda telah terdaftar tetapi belum diaktifkan. Hubungi administrator Cyber Drill.</p>
        <Button variant="outline" onClick={() => void signOut()}>Keluar</Button>
      </div>
    )
  }
  if (dataLoading && !data) return <Spinner />
  if (dataError && !data) return <div className="min-h-screen"><ErrorState message={dataError} onRetry={() => void refresh()} /></div>
  if (!data) return <Spinner />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<StaffOnly><Dashboard /></StaffOnly>} />
        <Route path="leaderboard" element={<StaffOnly><Leaderboard /></StaffOnly>} />
        <Route path="teams" element={<StaffOnly><TeamPerformance /></StaffOnly>} />
        <Route path="scoring" element={<StaffOnly><Scoring /></StaffOnly>} />
        <Route path="participants" element={<StaffOnly><Participants /></StaffOnly>} />
        <Route path="participants/:id" element={<StaffOnly><ParticipantDetail /></StaffOnly>} />
        <Route path="vulnerabilities" element={<StaffOnly><Vulnerabilities /></StaffOnly>} />
        <Route path="ctf" element={<CtfGate />}>
          <Route index element={<CtfHome />} />
          <Route path="challenges" element={<Navigate to="/ctf" replace />} />
          <Route path="findings" element={<FindingsOnly><Findings /></FindingsOnly>} />
          <Route path="submit/:division" element={<TeamOnly><Challenges /></TeamOnly>} />
          <Route path="leaderboard" element={<CtfLeaderboard />} />
          <Route path="scenarios" element={<Scenarios />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="submissions" element={<Submissions />} />
          <Route path="manage/:division?" element={<AdminOnly><ChallengeAdmin /></AdminOnly>} />
          <Route path="drill" element={<AdminOnly><DrillControl /></AdminOnly>} />
          <Route path="reports" element={<AdminOnly><CtfReports /></AdminOnly>} />
        </Route>
        <Route path="reports" element={<AdminOnly><Reports /></AdminOnly>} />
        <Route path="evaluators" element={<AdminOnly><Evaluators /></AdminOnly>} />
        <Route path="audit" element={<AdminOnly><Audit /></AdminOnly>} />
        <Route path="settings" element={<AdminOnly><SettingsPage /></AdminOnly>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
