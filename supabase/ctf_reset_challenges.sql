-- Hapus SEMUA challenge CTF lama beserta flag-hash, submission, dan jawaban peserta (cascade).
-- Temuan (ctf_findings), skenario, dan status drill TIDAK disentuh.
-- Urutan: jalankan file ini, lalu supabase/ctf_seed.sql (9 soal baru; ctf_seed.sql memakai on conflict do nothing).
begin;
delete from public.ctf_challenges;
commit;
