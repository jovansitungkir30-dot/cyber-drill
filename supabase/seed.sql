-- Data simulasi (dihasilkan oleh `npm run gen:seed`). Jalankan SETELAH schema.sql.

begin;

insert into teams (id, code, name, description, color) values
  ('00000001-0000-4000-8000-000000000001', 'pentest', 'Penetration Testing', 'Identifikasi, eksploitasi terkontrol, dan validasi kerentanan.', '#22d3ee'),
  ('00000001-0000-4000-8000-000000000002', 'monitoring', 'Monitoring', 'Monitoring, deteksi, analisis, dan respons insiden keamanan siber.', '#a78bfa'),
  ('00000001-0000-4000-8000-000000000003', 'grc', 'Audit / GRC', 'Evaluasi kontrol, identifikasi ketidaksesuaian, dokumentasi, dan rekomendasi.', '#fbbf24')
on conflict (id) do nothing;

insert into vulnerabilities (id, code, name, description, team_id, max_points, criteria, scoring_mode, active) values
  ('00000002-0000-4000-8000-000000000001', 'VULN-A', 'Kerentanan A', 'Kerentanan tingkat menengah pada layanan web internal.', null, 15, 'Temuan terbukti dengan bukti (screenshot/log) dan dampak dijelaskan.', 'binary', 'true'),
  ('00000002-0000-4000-8000-000000000002', 'VULN-B', 'Kerentanan B', 'Miskonfigurasi pada komponen pendukung.', null, 10, 'Miskonfigurasi teridentifikasi beserta rekomendasi perbaikan.', 'binary', 'true'),
  ('00000002-0000-4000-8000-000000000003', 'VULN-C', 'Kerentanan C', 'Kerentanan kritis yang memerlukan rantai eksploitasi/analisis lanjut.', null, 20, 'Eksploitasi/deteksi/penanganan berhasil dan terdokumentasi lengkap.', 'binary', 'true')
on conflict (id) do nothing;

insert into participants (id, code, name, team_id, status) values
  ('00000003-0000-4000-8000-000000000001', 'PT-001', 'Peserta X', '00000001-0000-4000-8000-000000000001', 'active'),
  ('00000003-0000-4000-8000-000000000002', 'PT-002', 'Rizky Pratama', '00000001-0000-4000-8000-000000000001', 'active'),
  ('00000003-0000-4000-8000-000000000003', 'PT-003', 'Dewi Lestari', '00000001-0000-4000-8000-000000000001', 'active'),
  ('00000003-0000-4000-8000-000000000004', 'PT-004', 'Bagas Wicaksono', '00000001-0000-4000-8000-000000000001', 'active'),
  ('00000003-0000-4000-8000-000000000005', 'PT-005', 'Anita Maharani', '00000001-0000-4000-8000-000000000001', 'active'),
  ('00000003-0000-4000-8000-000000000006', 'MN-001', 'Peserta Y', '00000001-0000-4000-8000-000000000002', 'active'),
  ('00000003-0000-4000-8000-000000000007', 'MN-002', 'Fajar Nugroho', '00000001-0000-4000-8000-000000000002', 'active'),
  ('00000003-0000-4000-8000-000000000008', 'MN-003', 'Sinta Rahayu', '00000001-0000-4000-8000-000000000002', 'active'),
  ('00000003-0000-4000-8000-000000000009', 'MN-004', 'Hendra Saputra', '00000001-0000-4000-8000-000000000002', 'active'),
  ('00000003-0000-4000-8000-000000000010', 'MN-005', 'Lestari Wulandari', '00000001-0000-4000-8000-000000000002', 'active'),
  ('00000003-0000-4000-8000-000000000011', 'GR-001', 'Peserta Z', '00000001-0000-4000-8000-000000000003', 'active'),
  ('00000003-0000-4000-8000-000000000012', 'GR-002', 'Maya Anggraini', '00000001-0000-4000-8000-000000000003', 'active'),
  ('00000003-0000-4000-8000-000000000013', 'GR-003', 'Doni Kurniawan', '00000001-0000-4000-8000-000000000003', 'active'),
  ('00000003-0000-4000-8000-000000000014', 'GR-004', 'Putri Ayu', '00000001-0000-4000-8000-000000000003', 'active'),
  ('00000003-0000-4000-8000-000000000015', 'GR-005', 'Eko Prasetyo', '00000001-0000-4000-8000-000000000003', 'active')
on conflict (id) do nothing;

-- Trigger menormalisasi poin & mengisi waktu; evaluator_id kosong pada data simulasi.
insert into evaluations (id, participant_id, vulnerability_id, status, points, notes, evidence_url) values
  ('00000004-0000-4000-8000-000000000001', '00000003-0000-4000-8000-000000000001', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000002', '00000003-0000-4000-8000-000000000001', '00000002-0000-4000-8000-000000000002', 'failed', 0, 'Percobaan tidak berhasil dalam batas waktu.', ''),
  ('00000004-0000-4000-8000-000000000003', '00000003-0000-4000-8000-000000000001', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000004', '00000003-0000-4000-8000-000000000002', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000005', '00000003-0000-4000-8000-000000000002', '00000002-0000-4000-8000-000000000002', 'completed', 10, 'Kerentanan B terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000007', '00000003-0000-4000-8000-000000000003', '00000002-0000-4000-8000-000000000001', 'in_progress', 0, 'Analisis masih berjalan.', ''),
  ('00000004-0000-4000-8000-000000000009', '00000003-0000-4000-8000-000000000003', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000010', '00000003-0000-4000-8000-000000000004', '00000002-0000-4000-8000-000000000001', 'failed', 0, 'Percobaan tidak berhasil dalam batas waktu.', ''),
  ('00000004-0000-4000-8000-000000000013', '00000003-0000-4000-8000-000000000005', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000014', '00000003-0000-4000-8000-000000000005', '00000002-0000-4000-8000-000000000002', 'completed', 10, 'Kerentanan B terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000015', '00000003-0000-4000-8000-000000000005', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000018', '00000003-0000-4000-8000-000000000006', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000019', '00000003-0000-4000-8000-000000000007', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000022', '00000003-0000-4000-8000-000000000008', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000023', '00000003-0000-4000-8000-000000000008', '00000002-0000-4000-8000-000000000002', 'completed', 10, 'Kerentanan B terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000024', '00000003-0000-4000-8000-000000000008', '00000002-0000-4000-8000-000000000003', 'in_progress', 0, 'Analisis masih berjalan.', ''),
  ('00000004-0000-4000-8000-000000000025', '00000003-0000-4000-8000-000000000009', '00000002-0000-4000-8000-000000000001', 'in_progress', 0, 'Analisis masih berjalan.', ''),
  ('00000004-0000-4000-8000-000000000026', '00000003-0000-4000-8000-000000000009', '00000002-0000-4000-8000-000000000002', 'failed', 0, 'Percobaan tidak berhasil dalam batas waktu.', ''),
  ('00000004-0000-4000-8000-000000000027', '00000003-0000-4000-8000-000000000009', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000028', '00000003-0000-4000-8000-000000000010', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000030', '00000003-0000-4000-8000-000000000010', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000031', '00000003-0000-4000-8000-000000000011', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000032', '00000003-0000-4000-8000-000000000011', '00000002-0000-4000-8000-000000000002', 'completed', 10, 'Kerentanan B terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000035', '00000003-0000-4000-8000-000000000012', '00000002-0000-4000-8000-000000000002', 'failed', 0, 'Percobaan tidak berhasil dalam batas waktu.', ''),
  ('00000004-0000-4000-8000-000000000037', '00000003-0000-4000-8000-000000000013', '00000002-0000-4000-8000-000000000001', 'completed', 15, 'Kerentanan A terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000039', '00000003-0000-4000-8000-000000000013', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000040', '00000003-0000-4000-8000-000000000014', '00000002-0000-4000-8000-000000000001', 'in_progress', 0, 'Analisis masih berjalan.', ''),
  ('00000004-0000-4000-8000-000000000041', '00000003-0000-4000-8000-000000000014', '00000002-0000-4000-8000-000000000002', 'in_progress', 0, 'Analisis masih berjalan.', ''),
  ('00000004-0000-4000-8000-000000000044', '00000003-0000-4000-8000-000000000015', '00000002-0000-4000-8000-000000000002', 'completed', 10, 'Kerentanan B terbukti dan terdokumentasi.', ''),
  ('00000004-0000-4000-8000-000000000045', '00000003-0000-4000-8000-000000000015', '00000002-0000-4000-8000-000000000003', 'completed', 20, 'Kerentanan C terbukti dan terdokumentasi.', '')
on conflict (participant_id, vulnerability_id) do nothing;

update settings set value = '"Cyber Drill 2026"'::jsonb where key = 'event_name';

commit;
