# Cyber Drill Scoring System

React + TypeScript + Tailwind + Recharts + Supabase (PostgreSQL & Auth). Sistem penilaian Cyber Drill berbasis bobot kerentanan.

## Menjalankan (mode demo, tanpa backend)
```
npm install
npm run dev
```
Tanpa env Supabase, aplikasi memakai mode **Demo lokal** (data di localStorage, dengan data simulasi 15 peserta).
Akun demo: `admin@cyberdrill.local` / `Admin123!`; evaluator `eval.pentest@…`, `eval.monitoring@…`, `eval.grc@…` / `Evaluator123!`.

## Memakai Supabase
1. Buat project Supabase, jalankan `supabase/schema.sql` di SQL Editor (tabel, RLS, trigger audit & validasi poin).
2. (Opsional) jalankan `supabase/seed.sql` untuk data simulasi (`npm run gen:seed` membuatnya ulang).
3. Salin `.env.example` ke `.env`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
4. Daftar lewat halaman login: **pengguna pertama otomatis admin**; pengguna berikutnya nonaktif sampai diaktifkan admin (menu Pengguna & Evaluator).

## Arsitektur
- `src/lib/scoring.ts` — mesin skor murni (poin efektif, ranking + tie-breaker, statistik tim/kerentanan). Diuji di `scoring.test.ts` (`npm test`).
- `src/lib/backend/` — antarmuka `Backend` dengan dua implementasi: `local.ts` dan `supabase.ts`.
- Di Supabase, trigger DB menormalisasi poin, mengisi evaluator/waktu, dan menulis `audit_log`; unique `(participant_id, vulnerability_id)` mencegah penilaian ganda.

## Catatan
- Evaluator terikat pada **tim** (bukan per peserta). Evaluator hanya melihat/menilai peserta timnya, tetapi leaderboard & dashboard terbuka (transparansi).
- `schema.sql` belum diuji pada project Supabase sungguhan; jalankan di project baru dan periksa.
