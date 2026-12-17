// Data simulasi CTF: 9 challenge (6 Pentest + 3 SOC), 3 skenario, 12 peserta dengan variasi hasil submission.
// Semua target adalah host lab fiktif. Flag di sini HANYA untuk demo/uji; di backend hanya hash+salt yang disimpan.
import { uid } from '../seed'
import type { Attachment, Challenge, CtfDataset, Finding, Scenario, Submission } from './types'

const PT = uid(1, 1), MN = uid(1, 2), GR = uid(1, 3)
export const SEED_PARTICIPANT_PASSWORD = 'Peserta123!'
export const SEED_PARTICIPANT_IDS = Array.from({ length: 12 }, (_, i) => uid(3, i + 1))

const scenarios: Scenario[] = [
  { id: uid(7, 1), code: 'SC-01', name: 'Remote Code Execution (RCE)', attack_type: 'rce', difficulty: 'hard', status: 'active',
    description: 'Aplikasi web lab memiliki kelemahan yang memungkinkan eksekusi perintah tanpa otorisasi.',
    objective: 'Mengidentifikasi kerentanan dan memvalidasi dampaknya pada lingkungan simulasi yang terisolasi, lalu mendeteksi dan menilai kegagalan kontrolnya.' },
  { id: uid(7, 2), code: 'SC-02', name: 'Local File Inclusion (LFI)', attack_type: 'lfi', difficulty: 'medium', status: 'active',
    description: 'Aplikasi lab memuat file berdasarkan parameter pengguna sehingga file lokal yang seharusnya tidak dapat diakses menjadi terbaca.',
    objective: 'Menemukan artefak flag pada lab, mendeteksi jejak path traversal pada alert, dan memetakan kontrol yang gagal.' },
  { id: uid(7, 3), code: 'SC-03', name: 'Cross-Site Scripting (XSS)', attack_type: 'xss', difficulty: 'hard', status: 'active',
    description: 'Aplikasi lab menampilkan input pengguna tanpa sanitasi sehingga skrip dapat berjalan pada konteks browser korban.',
    objective: 'Membuktikan injeksi skrip pada skenario yang disiapkan, menangani insiden pencurian sesi, dan menilai risikonya.' },
]

// ---- Lab WordPress + Wazuh/Suricata: lampiran untuk soal divisi Pentest & SOC (data dari hasil drill lab). ----
const reconNotes = `# Catatan recon lab -- subnet 10.10.10.0/24
netdiscover : 10.10.10.10 (Kali Linux, attacker), 10.10.10.20 (Ubuntu target: WordPress + Wazuh Agent)
Monitoring  : 10.20.20.10 (Ubuntu: Suricata + Wazuh Manager + dashboard)
nmap -sS 10.10.10.20
  22/tcp open  ssh
  80/tcp open  http
wpscan      : plugin rentan = Social Warfare, versi 3.5.2
robots.txt  : Disallow: /wp-admin/
              Allow: /wp-admin/admin-ajax.php
Directory listing terbuka : /wp-content/uploads/
Brute force wp-login : kredensial valid ditemukan (user admin)`

const wazuhAlerts = `waktu,sumber,rule_id,deskripsi,src_ip,dst_ip,mitre
08:43,suricata,-,Pemindaian port terdeteksi (nmap),10.10.10.10,10.10.10.20,-
09:05,suricata,-,User-Agent WPScan terdeteksi (enumerasi WordPress),10.10.10.10,10.10.10.20,-
09:11,suricata,100200,Serangan aplikasi web (probe SQLi),10.10.10.10,10.10.10.20,-
09:40,wazuh,100103,Percobaan login WordPress,10.10.10.10,10.10.10.20,T1110`

const att = (name: string, kind: Attachment['kind'], content: string): Attachment => ({ name, kind, content })

type Spec = Omit<Challenge, 'id' | 'created_at' | 'published'> & { flag: string; published?: boolean }
const specs: Spec[] = [
  // ---- Pentest ----
  { code: 'PT-01', title: 'Target', team_id: PT, category: 'Recon', skill: 'Documentation', difficulty: 'easy', points: 50,
    scenario_id: null, target: '', attachments: [att('recon-notes.txt', 'document', reconNotes)],
    description: 'Tentukan IP mesin target (Ubuntu yang menjalankan WordPress). Jawaban: alamat IP.',
    hints: ['Target dan attacker berada di subnet 10.10.10.0/24.'], flag: '10.10.10.20' },
  { code: 'PT-02', title: 'Pintu yang Terbuka', team_id: PT, category: 'Recon', skill: 'Vulnerability Identification', difficulty: 'easy', points: 50,
    scenario_id: null, target: '', attachments: [att('recon-notes.txt', 'document', reconNotes)],
    description: 'Hasil nmap pada target menunjukkan dua port terbuka. Jawaban: dua nomor port dipisah koma, urut dari kecil ke besar.',
    hints: ['Satu untuk remote login, satu untuk web.'], flag: '22,80' },
  { code: 'PT-03', title: 'Plugin Rentan', team_id: PT, category: 'WordPress', skill: 'Vulnerability Identification', difficulty: 'medium', points: 100,
    scenario_id: null, target: '', attachments: [att('recon-notes.txt', 'document', reconNotes)],
    description: 'WPScan menemukan satu plugin WordPress yang rentan. Apa nama plugin-nya? Jawaban: nama plugin saja, tanpa versi.',
    hints: ['Lihat bagian plugin pada keluaran WPScan.'], flag: 'Social Warfare' },
  { code: 'PT-04', title: 'Direktori Terbuka', team_id: PT, category: 'WordPress', skill: 'Validation', difficulty: 'medium', points: 100,
    scenario_id: null, target: '', attachments: [att('recon-notes.txt', 'document', reconNotes)],
    description: 'Satu direktori WordPress menampilkan daftar isinya (directory listing). Jawaban: path direktori.',
    hints: ['Tempat file unggahan media disimpan.'], flag: '/wp-content/uploads/' },
  { code: 'PT-05', title: 'Rahasia di robots.txt', team_id: PT, category: 'WordPress', skill: 'Validation', difficulty: 'hard', points: 100,
    scenario_id: null, target: '', attachments: [att('recon-notes.txt', 'document', reconNotes)],
    description: 'Berkas robots.txt melarang (Disallow) satu path. Jawaban: path tersebut.',
    hints: ['Path administrasi WordPress.'], flag: '/wp-admin/' },
  { code: 'PT-06', title: 'Kredensial WordPress', team_id: PT, category: 'Exploitation', skill: 'Exploitation', difficulty: 'critical', points: 150,
    scenario_id: null, target: '', attachments: [att('recon-notes.txt', 'document', reconNotes)],
    description: 'Kredensial login WordPress (user admin) berhasil didapat. Jawaban: password-nya.',
    hints: ['Ditemukan lewat brute force pada wp-login.'], flag: 'admin213' },
  // ---- SOC ----
  { code: 'SOC-01', title: 'IP Penyerang', team_id: MN, category: 'Threat Detection', skill: 'Threat Detection', difficulty: 'easy', points: 50,
    scenario_id: null, target: '', attachments: [att('wazuh-suricata-alerts.csv', 'alert', wazuhAlerts)],
    description: 'Dari alert Wazuh/Suricata, tentukan IP penyerang (kolom src_ip). Jawaban: alamat IP.',
    hints: ['Sumber alert pemindaian dan probe web.'], flag: '10.10.10.10' },
  { code: 'SOC-02', title: 'Tools Recon', team_id: MN, category: 'Threat Detection', skill: 'Log Analysis', difficulty: 'easy', points: 50,
    scenario_id: null, target: '', attachments: [att('wazuh-suricata-alerts.csv', 'alert', wazuhAlerts)],
    description: 'Tools apa yang dipakai penyerang untuk memindai port target? Jawaban: nama tools.',
    hints: ['Disebut pada alert pemindaian port.'], flag: 'nmap' },
  { code: 'SOC-03', title: 'Tools Enumeration', team_id: MN, category: 'Threat Detection', skill: 'Incident Identification', difficulty: 'medium', points: 75,
    scenario_id: null, target: '', attachments: [att('wazuh-suricata-alerts.csv', 'alert', wazuhAlerts)],
    description: 'Tools apa yang dipakai penyerang untuk enumerasi WordPress? Jawaban: nama tools.',
    hints: ['Lihat alert User-Agent.'], flag: 'wpscan' },
]

export interface SeedSecret { challenge_id: string; salt: string; flag: string }

/** pola[participant][challenge urutan spec]: 1 = solved, x = hanya percobaan salah, 0 = belum mencoba. */
const PATTERNS = [
  '', '', '', '',   // Pentest: belum ada yang menyelesaikan
  '', '', '', '',   // SOC
  '', '', '', '',   // GRC: reviewer temuan
]

/** Contoh temuan (simulasi): satu diterima, satu menunggu, satu perlu info. Semua target host lab. */
function seedFindings(startMs: number): Finding[] {
  const at = (min: number) => new Date(startMs + min * 60_000).toISOString()
  return [
    { id: uid(9, 1), participant_id: SEED_PARTICIPANT_IDS[3], kind: 'new_vuln', title: 'Path traversal pada endpoint unduh laporan', severity: 'high',
      target: 'reports.lab.local', description: 'Parameter file pada /download tidak dinormalisasi sehingga dapat keluar dari direktori laporan (lab).',
      steps: '1. Buka /download?file=laporan.pdf\n2. Ubah menjadi ../../etc/hostname\n3. Isi file host lab dikembalikan.', impact: 'Pembacaan file sembarang pada server lab.',
      status: 'accepted', points: 25, reviewer_note: 'Terbukti, dapat direproduksi.', created_at: at(210), reviewed_at: at(250) },
    { id: uid(9, 2), participant_id: SEED_PARTICIPANT_IDS[1], kind: 'zero_day', title: 'Bypass autentikasi lewat header X-Forwarded-User', severity: 'critical',
      target: '10.10.0.12', description: 'Gateway lab mempercayai header X-Forwarded-User dari klien sehingga sesi admin dapat dipalsukan.',
      steps: '1. Kirim GET /admin dengan header X-Forwarded-User: admin\n2. Halaman admin tampil tanpa login.', impact: 'Pengambilalihan akun administratif di lab.',
      status: 'pending', points: 0, reviewer_note: '', created_at: at(400), reviewed_at: null },
    { id: uid(9, 3), participant_id: SEED_PARTICIPANT_IDS[2], kind: 'new_vuln', title: 'Reflected XSS pada parameter pencarian', severity: 'medium',
      target: 'portal.lab', description: 'Parameter q dipantulkan tanpa encoding pada halaman hasil.', steps: 'Masukkan payload uji pada parameter q.', impact: 'Eksekusi skrip pada sesi korban (lab).',
      status: 'need_info', points: 0, reviewer_note: 'Lampirkan payload dan versi komponen yang diuji.', created_at: at(300), reviewed_at: at(330) },
  ]
}

export function buildCtfSeed(nowMs: number): { data: CtfDataset; secrets: SeedSecret[] } {
  const startMs = nowMs - 8 * 3_600_000
  const challenges: Challenge[] = specs.map((s, i) => {
    const { flag: _f, published, ...rest } = s
    return { ...rest, id: uid(6, i + 1), published: published ?? true, created_at: new Date(startMs - 3_600_000).toISOString() }
  })
  const secrets: SeedSecret[] = specs.map((s, i) => ({ challenge_id: uid(6, i + 1), salt: `seed-${s.code.toLowerCase()}`, flag: s.flag }))

  const subs: Submission[] = []
  let n = 1
  const push = (c: Challenge, p: string, status: Submission['status'], at: number) =>
    subs.push({ id: uid(8, n++), challenge_id: c.id, participant_id: p, status, at: new Date(at).toISOString() })

  PATTERNS.forEach((pattern, pi) => {
    const team = pi < 4 ? PT : pi < 8 ? MN : GR
    const own = challenges.filter((c) => c.team_id === team)
    pattern.split('').forEach((ch, ci) => {
      if (ch === '0') return
      const c = own[ci]
      const pid = SEED_PARTICIPANT_IDS[pi]
      // Waktu deterministik 20–460 menit sejak drill dimulai, selalu sebelum "sekarang".
      const solveAt = startMs + (20 + ((pi * 47 + ci * 83) % 440)) * 60_000
      const wrong = ch === 'x' ? 4 : (pi + ci) % 4
      for (let w = 0; w < wrong; w++) push(c, pid, 'incorrect', solveAt - (wrong - w) * (45_000 + ((pi + w) % 3) * 20_000))
      if (ch === 'p') {
        push(c, pid, 'pending', solveAt)
        const last = subs[subs.length - 1]
        last.answer = specs.find((x) => x.code === c.code)?.flag
        last.note = 'Ditemukan dari hasil recon dan log lab (contoh catatan penyelesaian).'
      }
      if (ch === '1') {
        push(c, pid, 'accepted', solveAt)
        if ((pi + ci) % 5 === 0) push(c, pid, 'already_solved', solveAt + 6 * 60_000)
      }
    })
  })
  subs.sort((a, b) => a.at.localeCompare(b.at))

  return {
    data: {
      challenges, scenarios, submissions: subs, findings: seedFindings(startMs),
      state: { status: 'running', started_at: new Date(startMs).toISOString(), ended_at: null, updated_at: new Date(startMs).toISOString() },
    },
    secrets,
  }
}
