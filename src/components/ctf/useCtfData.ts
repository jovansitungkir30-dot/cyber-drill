import { useMemo } from 'react'
import { useApp } from '@/context/AppContext'
import { useCtf } from '@/context/CtfContext'
import { canReviewFindings } from '@/lib/types'

/** Akses ringkas data inti + CTF yang pasti terisi (halaman CTF dirender setelah keduanya dimuat). */
export function useCtfData() {
  const app = useApp()
  const c = useCtf()
  const teamById = useMemo(() => new Map(app.data!.teams.map((t) => [t.id, t])), [app.data])
  const partById = useMemo(() => new Map(app.data!.participants.map((p) => [p.id, p])), [app.data])
  const chalById = useMemo(() => new Map((c.ctf?.challenges ?? []).map((x) => [x.id, x])), [c.ctf])
  return { ...c, ctf: c.ctf!, data: app.data!, profile: app.profile!, isAdmin: app.isAdmin, canReview: canReviewFindings(app.profile?.role), teamById, partById, chalById }
}
