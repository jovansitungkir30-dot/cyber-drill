import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { backend } from '@/lib/backend'
import { overallStats, rankScores, scoreParticipant, type OverallStats, type ParticipantScore, type RankedScore } from '@/lib/scoring'
import type { Dataset, Participant, Profile } from '@/lib/types'
import { errMessage } from '@/lib/utils'

interface AppState {
  mode: 'local' | 'supabase'
  profile: Profile | null
  sessionLoading: boolean
  data: Dataset | null
  dataLoading: boolean
  dataError: string | null
  isAdmin: boolean
  /** Skor semua peserta aktif (tanpa peringkat). */
  scores: ParticipantScore[]
  /** Peringkat global peserta aktif sesuai tie-breaker pada pengaturan. */
  ranked: RankedScore[]
  stats: OverallStats
  scoreOf: (participantId: string) => RankedScore | undefined
  canManageTeam: (teamId: string) => boolean
  /** Peserta yang boleh dikelola/dinilai pengguna saat ini. */
  myParticipants: Participant[]
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, name: string) => Promise<{ pending: boolean }>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
  /** Jalankan mutasi lalu muat ulang data agar seluruh halaman langsung konsisten. */
  mutate: (fn: () => Promise<void>) => Promise<void>
}

const Ctx = createContext<AppState | null>(null)
export const useApp = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp harus di dalam AppProvider')
  return v
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [data, setData] = useState<Dataset | null>(null)
  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setDataLoading(true)
    try {
      setData(await backend.loadAll())
      setDataError(null)
    } catch (e) {
      setDataError(errMessage(e))
    } finally {
      setDataLoading(false)
    }
  }, [])

  useEffect(() => {
    backend.getSession().then(setProfile).catch(() => setProfile(null)).finally(() => setSessionLoading(false))
  }, [])

  useEffect(() => {
    if (profile?.active) void load()
    else setData(null)
  }, [profile, load])

  const signIn = useCallback(async (email: string, password: string) => setProfile(await backend.signIn(email, password)), [])
  const signUp = useCallback((email: string, password: string, name: string) => backend.signUp(email, password, name), [])
  const signOut = useCallback(async () => { await backend.signOut(); setProfile(null); setData(null) }, [])
  const refresh = useCallback(() => load(true), [load])
  const mutate = useCallback(async (fn: () => Promise<void>) => {
    await fn()
    await load(true)
  }, [load])

  // Sinkronkan profil sesi dengan data terbaru (peran/tim bisa diubah admin).
  useEffect(() => {
    const fresh = data?.profiles.find((x) => x.id === profile?.id)
    if (fresh && profile && JSON.stringify(fresh) !== JSON.stringify(profile)) setProfile(fresh)
  }, [data, profile])

  const derived = useMemo(() => {
    const empty = { scores: [] as ParticipantScore[], ranked: [] as RankedScore[] }
    if (!data) return { ...empty, stats: overallStats([]), myParticipants: [] as Participant[] }
    const scores = data.participants
      .filter((p) => p.status === 'active')
      .map((p) => scoreParticipant(p, data.vulnerabilities, data.evaluations))
    const ranked = rankScores(scores, data.settings.tie_breaker)
    const mine = profile?.role === 'admin' ? data.participants : data.participants.filter((p) => profile?.team_ids.includes(p.team_id))
    return { scores, ranked, stats: overallStats(ranked), myParticipants: mine }
  }, [data, profile])

  const value: AppState = {
    mode: backend.mode, profile, sessionLoading, data, dataLoading, dataError,
    isAdmin: profile?.role === 'admin',
    ...derived,
    scoreOf: (id) => derived.ranked.find((r) => r.participant.id === id),
    canManageTeam: (teamId) => profile?.role === 'admin' || !!profile?.team_ids.includes(teamId),
    signIn, signUp, signOut, refresh, mutate,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
