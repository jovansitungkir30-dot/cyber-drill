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
