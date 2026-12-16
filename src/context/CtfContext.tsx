import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '@/context/AppContext'
import { ctfBackend } from '@/lib/ctf'
import { challengeStats, computeScores, rankCtf, type ChallengeStat, type CtfScore, type RankedCtfScore } from '@/lib/ctf/engine'
import type { CtfDataset } from '@/lib/ctf/types'
import { isTeamRole } from '@/lib/types'
import { errMessage } from '@/lib/utils'

interface CtfState {
  ctf: CtfDataset | null
  loading: boolean
  error: string | null
  /** Peserta yang diwakili akun ini (hanya peran participant). */
  myParticipantId: string | null
  /** Challenge yang sudah diselesaikan akun ini. */
  mySolved: Set<string>
  scores: CtfScore[]
  ranked: RankedCtfScore[]
  stats: ChallengeStat[]
  reload: () => Promise<void>
  /** Jalankan mutasi lalu muat ulang data CTF. */
  mutateCtf: <T>(fn: () => Promise<T>) => Promise<T>
}

const Ctx = createContext<CtfState | null>(null)
export const useCtf = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useCtf harus di dalam CtfProvider')
  return v
}

export function CtfProvider({ children }: { children: ReactNode }) {
  const { profile, data, refresh } = useApp()
  const [ctf, setCtf] = useState<CtfDataset | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  const active = !!profile?.active

  const load = useCallback(async (silent: boolean) => {
    if (!silent) setLoading(true)
    try {
      const next = await ctfBackend.load()
      if (alive.current) { setCtf(next); setError(null) }
    } catch (e) {
      if (alive.current) setError(errMessage(e))
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [])

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    if (!active) { setCtf(null); return }
    void load(false)
    // Realtime (Supabase) / sinkron antar tab + polling (lokal): perbarui skor & leaderboard tanpa reload halaman.
    return ctfBackend.subscribe(() => void load(true))
  }, [active, load])

  const reload = useCallback(() => load(true), [load])
  const mutateCtf = useCallback(async <T,>(fn: () => Promise<T>) => {
    try { return await fn() } finally { await load(true); await refresh() }
  }, [load, refresh])

  const myParticipantId = isTeamRole(profile?.role) ? profile.participant_id ?? null : null

  const derived = useMemo(() => {
    if (!ctf || !data) return { scores: [] as CtfScore[], ranked: [] as RankedCtfScore[], stats: [] as ChallengeStat[], mySolved: new Set<string>() }
    const scores = computeScores(data.participants, ctf.challenges, ctf.submissions, ctf.findings)
    const mySolved = new Set(ctf.submissions.filter((s) => s.participant_id === myParticipantId && s.status === 'accepted').map((s) => s.challenge_id))
    return { scores, ranked: rankCtf(scores), stats: challengeStats(ctf.challenges, data.participants, ctf.submissions), mySolved }
  }, [ctf, data, myParticipantId])

  return <Ctx.Provider value={{ ctf, loading, error, myParticipantId, reload, mutateCtf, ...derived }}>{children}</Ctx.Provider>
}
