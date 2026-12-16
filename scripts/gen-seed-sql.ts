// Menghasilkan supabase/seed.sql dari data simulasi yang sama dengan mode demo lokal.
import { writeFileSync } from 'node:fs'
import { buildSeed } from '../src/lib/seed'

const q = (v: unknown) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const d = buildSeed()
const out: string[] = ['-- Data simulasi (dihasilkan oleh `npm run gen:seed`). Jalankan SETELAH schema.sql.', 'begin;']

out.push(`insert into teams (id, code, name, description, color) values\n` +
  d.teams.map((t) => `  (${[t.id, t.code, t.name, t.description, t.color].map(q).join(', ')})`).join(',\n') + '\non conflict (id) do nothing;')
out.push(`insert into vulnerabilities (id, code, name, description, team_id, max_points, criteria, scoring_mode, active) values\n` +
  d.vulnerabilities.map((v) => `  (${[v.id, v.code, v.name, v.description, v.team_id, v.max_points, v.criteria, v.scoring_mode, v.active].map(q).join(', ')})`).join(',\n') + '\non conflict (id) do nothing;')
out.push(`insert into participants (id, code, name, team_id, status) values\n` +
  d.participants.map((p) => `  (${[p.id, p.code, p.name, p.team_id, p.status].map(q).join(', ')})`).join(',\n') + '\non conflict (id) do nothing;')
out.push(`-- Trigger menormalisasi poin & mengisi waktu; evaluator_id kosong pada data simulasi.\ninsert into evaluations (id, participant_id, vulnerability_id, status, points, notes, evidence_url) values\n` +
  d.evaluations.map((e) => `  (${[e.id, e.participant_id, e.vulnerability_id, e.status, e.points, e.notes, e.evidence_url].map(q).join(', ')})`).join(',\n') + '\non conflict (participant_id, vulnerability_id) do nothing;')
out.push(`update settings set value = ${q(JSON.stringify(d.settings.event_name))}::jsonb where key = 'event_name';`)
out.push('commit;')
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), out.join('\n\n') + '\n')
console.log(`seed.sql: ${d.teams.length} tim, ${d.vulnerabilities.length} kerentanan, ${d.participants.length} peserta, ${d.evaluations.length} penilaian`)

// ---- Seed modul CTF (supabase/ctf_seed.sql). Jalankan setelah schema.sql, ctf_schema.sql, dan seed.sql. ----
import { buildCtfSeed } from '../src/lib/ctf/seed'
import { normalizeAnswer } from '../src/lib/ctf/engine'
const NOW = Date.now()
const c = buildCtfSeed(NOW)
const ago = (iso: string) => `now() - interval '${Math.max(0, Math.round((NOW - Date.parse(iso)) / 1000))} seconds'`
const o: string[] = ['-- Seed CTF (dihasilkan oleh `npm run gen:seed`). Flag di-hash di database; flag polos hanya ada di file ini untuk DEMO.', 'begin;']
o.push(`insert into ctf_scenarios (id, code, name, attack_type, description, objective, difficulty, status) values\n` +
  c.data.scenarios.map((s) => `  (${[s.id, s.code, s.name, s.attack_type, s.description, s.objective, s.difficulty, s.status].map(q).join(', ')})`).join(',\n') + '\non conflict (id) do nothing;')
o.push(`insert into ctf_challenges (id, code, title, team_id, category, skill, difficulty, points, description, hints, target, attachments, scenario_id, published) values\n` +
  c.data.challenges.map((x) => `  (${[x.id, x.code, x.title, x.team_id, x.category, x.skill, x.difficulty, x.points, x.description].map(q).join(', ')}, ${q(JSON.stringify(x.hints))}::jsonb, ${q(x.target)}, ${q(JSON.stringify(x.attachments))}::jsonb, ${q(x.scenario_id)}, ${x.published})`).join(',\n') + '\non conflict (id) do nothing;')
o.push(`insert into ctf_challenge_secrets (challenge_id, salt, flag_hash) values\n` +
  c.secrets.map((s) => `  (${q(s.challenge_id)}, ${q(s.salt)}, encode(digest(${q(s.salt)} || ':' || ${q(normalizeAnswer(s.flag))}, 'sha256'), 'hex'))`).join(',\n') + '\non conflict (challenge_id) do nothing;')
o.push(`insert into ctf_submissions (id, challenge_id, participant_id, status, at) values\n` +
  c.data.submissions.map((s) => `  (${[s.id, s.challenge_id, s.participant_id, s.status].map(q).join(', ')}, ${ago(s.at)})`).join(',\n') + '\non conflict (id) do nothing;')
const withAnswer = c.data.submissions.filter((s) => s.answer)
if (withAnswer.length) o.push(`insert into ctf_submission_details (submission_id, answer, note) values\n` +
  withAnswer.map((s) => `  (${q(s.id)}, ${q(s.answer!)}, ${q(s.note ?? '')})`).join(',\n') + '\non conflict (submission_id) do nothing;')
o.push(`insert into ctf_findings (id, participant_id, kind, title, severity, target, description, steps, impact, status, points, reviewer_note, created_at, reviewed_at) values\n` +
  c.data.findings.map((f) => `  (${[f.id, f.participant_id, f.kind, f.title, f.severity, f.target, f.description, f.steps, f.impact, f.status].map(q).join(', ')}, ${f.points}, ${q(f.reviewer_note)}, ${ago(f.created_at)}, ${f.reviewed_at ? ago(f.reviewed_at) : 'null'})`).join(',\n') + '\non conflict (id) do nothing;')
o.push(`update ctf_state set status = 'running', started_at = ${ago(c.data.state.started_at!)}, updated_at = now() where id = 1;`)
o.push('commit;')
writeFileSync(new URL('../supabase/ctf_seed.sql', import.meta.url), o.join('\n\n') + '\n')
console.log(`ctf_seed.sql: ${c.data.challenges.length} challenge, ${c.data.scenarios.length} skenario, ${c.data.submissions.length} submission`)
