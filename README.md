# Cyber Drill Scoring System

React + TypeScript + Tailwind + Recharts + Supabase (PostgreSQL & Auth). Sistem penilaian Cyber Drill berbasis bobot kerentanan.

## Menjalankan (mode demo, tanpa backend)
```
npm install
npm run dev
```
Tanpa env Supabase, aplikasi memakai mode **Demo lokal** (data di localStorage, dengan data simulasi 15 peserta).
Empat role / akun demo (mode lokal):
| Role | Email | Password |
|---|---|---|
| Administrator (verifikator, akses semua) | `admin@cyberdrill.local` | `Admin123!` |
| Penetration Tester | `pentest@cyberdrill.local` | `Pentest123!` |
| Security Operation Center | `soc@cyberdrill.local` | `Soc123!` |
| Governance, Risk, and Compliance | `grc@cyberdrill.local` | `Grc123!` |

## Memakai Supabase
1. Buat project Supabase, jalankan `supabase/schema.sql` di SQL Editor (tabel, RLS, trigger audit & validasi poin).
2. (Opsional) jalankan `supabase/seed.sql` untuk data simulasi (`npm run gen:seed` membuatnya ulang).
3. Salin `.env.example` ke `.env`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
4. Daftar lewat halaman login: **pengguna pertama otomatis admin**; pengguna berikutnya nonaktif sampai diaktifkan admin (menu Pengguna; admin menetapkan salah satu dari 4 role).

## Arsitektur
- `src/lib/scoring.ts` — mesin skor murni (poin efektif, ranking + tie-breaker, statistik tim/kerentanan). Diuji di `scoring.test.ts` (`npm test`).
- `src/lib/backend/` — antarmuka `Backend` dengan dua implementasi: `local.ts` dan `supabase.ts`.
- Di Supabase, trigger DB menormalisasi poin, mengisi evaluator/waktu, dan menulis `audit_log`; unique `(participant_id, vulnerability_id)` mencegah penilaian ganda.

## Catatan
- Hanya ada 4 role: Administrator, Penetration Tester, SOC, GRC. Role Evaluator dihapus; halaman penilaian lama kini khusus Administrator. Tiap role tim hanya mengakses halaman submit divisinya.
- `schema.sql` belum diuji pada project Supabase sungguhan; jalankan di project baru dan periksa.

## Cyber Drill Arena (modul CTF)
Menu **Cyber Drill CTF** di sidebar: Arena, Challenges (submit flag), Live Leaderboard (podium + per divisi), Attack Scenario, Analytics (7 grafik Recharts + filter waktu/tim/peserta/skenario), Submission history. Admin: Kelola Challenge (per divisi, flag, hint, lampiran, publish), Kontrol Drill (start/pause/resume/end), Laporan CTF (PDF & Excel).
Penilaian lama tetap ada di grup "Penilaian" (khusus Administrator).

**Akun tim** mewakili peserta pertama tiap divisi (X, Y, Z); skor submit dicatat atas nama peserta tersebut.
**Peserta dummy (12):** Pentest — Albryan, Arsito, Alvino, Angelica; SOC — Jovan, Johanes, Joshua, Jonathan; Audit/GRC — Aulia, Rahma, Husni, Elok. Akun tim mewakili peserta pertama tiap divisi (Albryan, Jovan, Aulia).

**Temuan Baru (zero-day / kerentanan baru):** akun Penetration Tester mengajukan temuan (jenis, keparahan, target lab, deskripsi, langkah reproduksi, dampak) lewat menu *Temuan Baru* saat drill berjalan. Admin memverifikasi: Terima (menetapkan poin bonus 1–1000), Tolak, atau Minta info (pengaju dapat merevisi & mengajukan ulang). Poin bonus masuk ke skor/leaderboard; persentase tetap dihitung dari challenge. Detail temuan hanya terlihat oleh pengaju dan admin (RLS di Supabase; di mode lokal difilter backend). Target harus host lab. Catatan: verifikasi bersifat manual oleh admin — sistem tidak menguji eksploit.

Flag demo mengikuti pola `FLAG{CYBER_DRILL_LFI_002}`, `FLAG{CYBER_DRILL_RCE_001}`, dll. (lihat `src/lib/ctf/seed.ts`; challenge SOC/GRC berasal dari analisis artefak).

**Supabase:** jalankan `schema.sql` → `ctf_schema.sql` → (opsional) `seed.sql` → `ctf_seed.sql`. Tautkan akun peserta ke data peserta lewat menu Pengguna (role Pentest/SOC/GRC). Jika database sudah berisi soal lama, jalankan `ctf_reset_challenges.sql` (menghapus semua soal + submission) sebelum `ctf_seed.sql`.

### Keamanan & keterbatasan
- Flag disimpan sebagai salt + SHA-256; submit lewat RPC `ctf_submit_flag` (rate limit 5 salah/challenge/menit & 15/menit, satu poin per challenge dijamin unique index, drill harus *running*). Tabel rahasia flag tanpa policy RLS. Skor dihitung dari submission accepted, tidak ada kolom skor yang bisa ditulis klien.
- **Mode demo lokal hanya simulasi backend**: hash dan data berada di localStorage browser sehingga tidak aman secara nyata; keamanan sesungguhnya hanya berlaku pada mode Supabase. `ctf_schema.sql` belum diuji di project Supabase sungguhan.
- Target challenge dibatasi host lab (localhost/IP privat/.lab/.local/.internal/.test). Platform ini **tidak menyediakan target rentan**; target lab harus disiapkan sendiri.
- Lampiran: teks (≤100 KB, disimpan di database) atau tautan; PCAP/gambar hanya lewat tautan (belum ada Supabase Storage).
- Petunjuk gratis (tanpa pengurangan poin); isi flag yang salah tidak disimpan; analitik Supabase memuat maks. 20.000 submission.
- Skor memakai bobot poin *saat ini* sehingga mengubah poin mengubah skor semua yang sudah solve (tercatat di Audit Log). Setelah drill berakhir, challenge/skenario/flag dibekukan dan tidak bisa dibuka kembali.
