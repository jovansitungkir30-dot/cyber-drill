import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from '@/context/AppContext'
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
import type { ReactNode } from 'react'

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useApp()
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />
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
        <Route index element={<Dashboard />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="teams" element={<TeamPerformance />} />
        <Route path="scoring" element={<Scoring />} />
        <Route path="participants" element={<Participants />} />
        <Route path="participants/:id" element={<ParticipantDetail />} />
        <Route path="vulnerabilities" element={<Vulnerabilities />} />
        <Route path="reports" element={<AdminOnly><Reports /></AdminOnly>} />
        <Route path="evaluators" element={<AdminOnly><Evaluators /></AdminOnly>} />
        <Route path="audit" element={<AdminOnly><Audit /></AdminOnly>} />
        <Route path="settings" element={<AdminOnly><SettingsPage /></AdminOnly>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
