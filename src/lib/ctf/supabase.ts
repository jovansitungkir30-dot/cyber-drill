import { AppError } from '../backend/types'
import { fail, supabaseClient } from '../backend/supabase'
import type { CtfBackend } from './backend-types'
import type { Challenge, CtfDataset, DrillState, Finding, Scenario, SubmitResult } from './types'
import { DEFAULT_STATE } from './types'

const sb = supabaseClient
/** Pesan exception dari RPC (raise exception) sudah berbahasa pengguna. */
const rpcFail = (e: { message: string; code?: string } | null) => {
  if (!e) return
  if (e.code === '42501') throw new AppError('Anda tidak memiliki akses untuk aksi ini.')
  throw new AppError(e.message)
}

export const supabaseCtf: CtfBackend = {
  async load(): Promise<CtfDataset> {
    const [ch, sc, su, st, fi, fp, sd] = await Promise.all([
      sb().from('ctf_challenges').select('*').order('code'),
      sb().from('ctf_scenarios').select('*').order('code'),
      // Batas atas 20k baris; untuk drill lebih besar gunakan agregasi di sisi server.
      sb().from('ctf_submissions').select('*').order('at', { ascending: true }).limit(20000),
      sb().from('ctf_state').select('*').eq('id', 1).maybeSingle(),
      sb().from('ctf_findings').select('*').order('created_at'),   // RLS: milik sendiri / semua untuk admin
      sb().rpc('ctf_accepted_findings'),                              // temuan diterima tim lain, tanpa isi
      sb().from('ctf_submission_details').select('*'),                // RLS: reviewer (GRC/admin) & pemilik
    ])
    for (const r of [ch, sc, su, st, fi, fp, sd]) fail(r.error)
    const details = new Map(((sd.data ?? []) as { submission_id: string; answer: string; note: string }[]).map((d) => [d.submission_id, d]))
    const full = (fi.data ?? []) as Finding[]
    const blank = (f: Finding): Finding => ({ ...f, title: 'Temuan diterima', target: '', description: '', steps: '', impact: '', reviewer_note: '' })
    const others = ((fp.data ?? []) as Finding[]).filter((f) => !full.some((x) => x.id === f.id)).map((f) => blank({ ...f, kind: f.kind ?? 'new_vuln' }))
    return {
      challenges: ((ch.data ?? []) as Challenge[]).map((c) => ({ ...c, points: Number(c.points), hints: c.hints ?? [], attachments: c.attachments ?? [] })),
      scenarios: (sc.data ?? []) as Scenario[],
      findings: [...full.map((f) => ({ ...f, points: Number(f.points) })), ...others.map((f) => ({ ...f, points: Number(f.points) }))],
      submissions: ((su.data ?? []) as CtfDataset['submissions']).map((s) => {
        const d = details.get(s.id)
        return d ? { ...s, answer: d.answer, ...(d.note ? { note: d.note } : {}) } : s
      }),
      state: (st.data as DrillState | null) ?? DEFAULT_STATE,
    }
  },

  async submitFlag(challengeId, flag, note): Promise<SubmitResult> {
    const { data, error } = await sb().rpc('ctf_submit_flag', { p_challenge: challengeId, p_flag: flag, p_note: note ?? '' })
    rpcFail(error)
    return data as SubmitResult
  },

  async verifyFlag(challengeId, flag) {
    const { data, error } = await sb().rpc('ctf_verify_flag', { p_challenge: challengeId, p_flag: flag })
    rpcFail(error)
    return data === true
  },

  async submitFinding(input, id) {
    const { data, error } = await sb().rpc('ctf_submit_finding', {
      p_id: id ?? null, p_kind: input.kind, p_title: input.title, p_severity: input.severity, p_target: input.target,
      p_description: input.description, p_steps: input.steps, p_impact: input.impact,
    })
    rpcFail(error)
    return data as Finding
  },

  async reviewSubmission(id, approve) {
    rpcFail((await sb().rpc('ctf_review_submission', { p_id: id, p_approve: approve })).error)
  },

  async reviewFinding(id, review) {
    rpcFail((await sb().rpc('ctf_review_finding', { p_id: id, p_status: review.status, p_points: review.points, p_note: review.note })).error)
  },

  async saveChallenge(input, isNew) {
    const { flag, ...row } = input
    const { error } = await sb().from('ctf_challenges').upsert(row)
    rpcFail(error)
    if (flag) {
      const r = await sb().rpc('ctf_set_flag', { p_challenge: row.id, p_flag: flag })
      if (r.error && isNew) await sb().from('ctf_challenges').delete().eq('id', row.id) // jangan sisakan challenge tanpa flag
      rpcFail(r.error)
    }
  },

  async deleteChallenge(id) { rpcFail((await sb().from('ctf_challenges').delete().eq('id', id)).error) },
  async saveScenario(s) { rpcFail((await sb().from('ctf_scenarios').upsert(s)).error) },
  async deleteScenario(id) { rpcFail((await sb().from('ctf_scenarios').delete().eq('id', id)).error) },
  async setDrill(action) { rpcFail((await sb().rpc('ctf_set_drill', { p_action: action })).error) },

  subscribe(cb) {
    const ch = sb().channel('ctf-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ctf_submissions' }, cb)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ctf_state' }, cb)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ctf_findings' }, cb)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ctf_challenges' }, cb)
      .subscribe()
    return () => { void sb().removeChannel(ch) }
  },
}
