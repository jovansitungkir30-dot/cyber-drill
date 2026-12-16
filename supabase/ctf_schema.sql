-- ============================================================================
-- Cyber Drill Arena (modul CTF) — tambahan skema Supabase.
-- Jalankan SETELAH schema.sql (sekali; aman dijalankan ulang).
-- Prinsip keamanan:
--   * Flag TIDAK pernah disimpan polos: hanya salt + SHA-256(salt || ':' || flag) di ctf_challenge_secrets,
--     tabel tanpa policy RLS sehingga tidak bisa dibaca lewat API; hanya fungsi security definer yang mengaksesnya.
--   * Submission hanya lewat RPC ctf_submit_flag (validasi, rate limit, status drill, satu poin per challenge).
--   * Skor dihitung dari submission accepted (sumber kebenaran server); tidak ada kolom skor yang bisa ditulis klien.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------- Peran participant & tautan akun ke peserta -----------------------
-- Empat role: admin (verifikator), pentest, monitoring (SOC), grc. Role 'evaluator' dihapus: akun lama dipindah ke 'pentest' nonaktif agar admin menetapkan ulang.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add column if not exists participant_id uuid references public.participants(id) on delete set null;
update public.profiles pr set role = coalesce((select t.code from participants p join teams t on t.id = p.team_id where p.id = pr.participant_id), 'pentest')
  where pr.role = 'participant';
update public.profiles set role = 'pentest', active = false where role = 'evaluator';
alter table public.profiles add constraint profiles_role_check check (role in ('admin','pentest','monitoring','grc'));
alter table public.profiles alter column role set default 'pentest';

-- Pendaftaran baru: pengguna pertama = admin aktif; berikutnya role 'pentest' NONAKTIF sampai admin menetapkan role & mengaktifkan.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles) into first_user;
  insert into profiles (id, email, full_name, role, active)
  values (new.id, coalesce(new.email, ''),
          coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
          case when first_user then 'admin' else 'pentest' end, first_user);
  return new;
end $$;

create or replace function public.is_participant() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active and role in ('pentest','monitoring','grc'))
$$;

create or replace function public.my_team() returns uuid
language sql stable security definer set search_path = public as $$
  select p.team_id from profiles pr join participants p on p.id = pr.participant_id where pr.id = auth.uid()
$$;

-- Perketat: akun participant tidak boleh menilai (sebelumnya cukup memiliki team_ids).
create or replace function public.can_evaluate(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and active and role = 'admin'
  )
$$;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select
  using (id = auth.uid() or (public.is_active_user() and not public.is_participant()));
drop policy if exists evaluations_read on public.evaluations;
create policy evaluations_read on public.evaluations for select
  using (public.is_active_user() and not public.is_participant());
drop policy if exists "vulnerabilities_read" on public.vulnerabilities;
create policy "vulnerabilities_read" on public.vulnerabilities for select
  using (public.is_active_user() and not public.is_participant());

-- ---------- Tabel ------------------------------------------------------------
create table if not exists public.ctf_scenarios (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  attack_type text not null check (attack_type in ('rce','lfi','xss')),
  description text not null default '',
  objective text not null default '',
  difficulty text not null check (difficulty in ('easy','medium','hard','critical')),
  status text not null default 'planned' check (status in ('planned','active','completed'))
);

create table if not exists public.ctf_challenges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  team_id uuid not null references public.teams(id),
  category text not null,
  skill text not null,
  difficulty text not null check (difficulty in ('easy','medium','hard','critical')),
  points int not null check (points between 1 and 1000),
  description text not null default '',
  hints jsonb not null default '[]',
  target text not null default '',
  attachments jsonb not null default '[]',
  scenario_id uuid references public.ctf_scenarios(id) on delete set null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- Rahasia flag. RLS aktif TANPA policy => tidak terbaca oleh anon/authenticated.
create table if not exists public.ctf_challenge_secrets (
  challenge_id uuid primary key references public.ctf_challenges(id) on delete cascade,
  salt text not null,
  flag_hash text not null
);

create table if not exists public.ctf_submissions (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.ctf_challenges(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  status text not null check (status in ('accepted','incorrect','already_solved','pending','rejected')),
  at timestamptz not null default now()
);
-- Database lama: perluas constraint status (pending = menunggu GRC, rejected = ditolak GRC).
alter table public.ctf_submissions drop constraint if exists ctf_submissions_status_check;
alter table public.ctf_submissions add constraint ctf_submissions_status_check
  check (status in ('accepted','incorrect','already_solved','pending','rejected'));
create index if not exists ctf_sub_part_idx on public.ctf_submissions (participant_id, at desc);
create index if not exists ctf_sub_chal_idx on public.ctf_submissions (challenge_id);
-- Satu challenge hanya memberi poin satu kali per peserta (dijamin level database).
create unique index if not exists ctf_one_accept on public.ctf_submissions (participant_id, challenge_id) where status = 'accepted';

-- Jawaban (flag) & catatan penyelesaian untuk bahan persetujuan GRC. Dipisah dari ctf_submissions karena tabel itu terbaca semua pengguna.
create table if not exists public.ctf_submission_details (
  submission_id uuid primary key references public.ctf_submissions(id) on delete cascade,
  answer text not null check (char_length(answer) <= 300),
  note text not null default '' check (char_length(note) <= 1000)
);
alter table public.ctf_submission_details enable row level security;
drop policy if exists ctf_sub_details_read on public.ctf_submission_details;
create policy ctf_sub_details_read on public.ctf_submission_details for select using (
  public.is_admin()
  or exists (select 1 from public.profiles where id = auth.uid() and active and role = 'grc')
  or exists (select 1 from public.ctf_submissions s join public.profiles pr on pr.participant_id = s.participant_id
             where s.id = submission_id and pr.id = auth.uid() and pr.active)
);
-- Tanpa policy insert/update/delete: hanya lewat RPC ctf_submit_flag.

create table if not exists public.ctf_state (
  id int primary key default 1 check (id = 1),
  status text not null default 'not_started' check (status in ('not_started','running','paused','ended')),
  started_at timestamptz,
  ended_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.ctf_state (id) values (1) on conflict (id) do nothing;

-- ---------- Validasi challenge & pembekuan skor -------------------------------
create or replace function public.ctf_guard_challenge() returns trigger
language plpgsql set search_path = public as $$
declare v_host text; v_ended boolean;
begin
  select status = 'ended' into v_ended from ctf_state where id = 1;
  if v_ended then raise exception 'Drill sudah berakhir. Skor dibekukan, challenge tidak dapat diubah.'; end if;
  if tg_op = 'DELETE' then return old; end if;

  if new.target <> '' then
    v_host := lower(substring(new.target from '^[a-z]+://([^:/?#]+)'));
    if v_host is null then v_host := lower(substring(new.target from '^([^:/?#]+)')); end if;
    if not (v_host = 'localhost'
         or v_host ~ '^(10|127)\.\d+\.\d+\.\d+$'
         or v_host ~ '^192\.168\.\d+\.\d+$'
         or v_host ~ '^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$'
         or v_host ~ '\.(lab|local|internal|test|example|localhost)$') then
      raise exception 'Target harus host lab (localhost, IP privat, atau domain .lab/.local/.internal/.test).';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists ctf_challenges_guard on public.ctf_challenges;
create trigger ctf_challenges_guard before insert or update or delete on public.ctf_challenges
  for each row execute function public.ctf_guard_challenge();

create or replace function public.ctf_guard_editable() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from ctf_state where id = 1 and status = 'ended') then
    raise exception 'Drill sudah berakhir. Data dibekukan.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists ctf_scenarios_guard on public.ctf_scenarios;
create trigger ctf_scenarios_guard before insert or update or delete on public.ctf_scenarios
  for each row execute function public.ctf_guard_editable();

-- ---------- Audit trail (perubahan poin/publikasi, solve, drill) ---------------
create or replace function public.ctf_log_challenge() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_actor text; v_b jsonb; v_a jsonb;
  f constant text[] := array['code','title','points','difficulty','published','scenario_id'];
begin
  select full_name into v_actor from profiles where id = auth.uid();
  if tg_op <> 'INSERT' then v_b := (select jsonb_object_agg(k, to_jsonb(old) -> k) from unnest(f) k); end if;
  if tg_op <> 'DELETE' then v_a := (select jsonb_object_agg(k, to_jsonb(new) -> k) from unnest(f) k); end if;
  if tg_op = 'UPDATE' and v_b = v_a then return null; end if;
  insert into audit_log (actor_id, actor_name, entity, entity_id, action, before, after)
  values (auth.uid(), coalesce(v_actor, 'system'), 'challenges', (case when tg_op = 'DELETE' then old.id else new.id end)::text, lower(tg_op), v_b, v_a);
  return null;
end $$;
drop trigger if exists ctf_challenges_audit on public.ctf_challenges;
create trigger ctf_challenges_audit after insert or update or delete on public.ctf_challenges
  for each row execute function public.ctf_log_challenge();

create or replace function public.ctf_log_generic() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_actor text; v_b jsonb; v_a jsonb;
begin
  select full_name into v_actor from profiles where id = auth.uid();
  if tg_op <> 'INSERT' then v_b := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_a := to_jsonb(new); end if;
  insert into audit_log (actor_id, actor_name, entity, entity_id, action, before, after)
  values (auth.uid(), coalesce(v_actor, 'system'),
          case tg_table_name when 'ctf_scenarios' then 'scenarios' else 'ctf_state' end,
          coalesce(v_a ->> 'id', v_b ->> 'id'), lower(tg_op), v_b, v_a);
  return null;
end $$;
drop trigger if exists ctf_scenarios_audit on public.ctf_scenarios;
create trigger ctf_scenarios_audit after insert or update or delete on public.ctf_scenarios
  for each row execute function public.ctf_log_generic();
drop trigger if exists ctf_state_audit on public.ctf_state;
create trigger ctf_state_audit after update on public.ctf_state
  for each row execute function public.ctf_log_generic();

-- ---------- RLS --------------------------------------------------------------
alter table public.ctf_scenarios enable row level security;
alter table public.ctf_challenges enable row level security;
alter table public.ctf_challenge_secrets enable row level security;   -- sengaja tanpa policy
alter table public.ctf_submissions enable row level security;
alter table public.ctf_state enable row level security;

drop policy if exists ctf_scenarios_read on public.ctf_scenarios;
create policy ctf_scenarios_read on public.ctf_scenarios for select using (public.is_active_user());
drop policy if exists ctf_scenarios_write on public.ctf_scenarios;
create policy ctf_scenarios_write on public.ctf_scenarios for all using (public.is_admin()) with check (public.is_admin());

-- Admin melihat semua; evaluator melihat challenge terbit; peserta hanya challenge terbit pada divisinya.
drop policy if exists ctf_challenges_read on public.ctf_challenges;
create policy ctf_challenges_read on public.ctf_challenges for select using (
  public.is_admin()
  or (public.is_active_user() and published and (not public.is_participant() or team_id = public.my_team()))
);
drop policy if exists ctf_challenges_write on public.ctf_challenges;
create policy ctf_challenges_write on public.ctf_challenges for all using (public.is_admin()) with check (public.is_admin());

-- Submission: dapat dibaca semua pengguna aktif (leaderboard/analitik; tidak memuat isi flag). TIDAK ada policy tulis.
drop policy if exists ctf_submissions_read on public.ctf_submissions;
create policy ctf_submissions_read on public.ctf_submissions for select using (public.is_active_user());

drop policy if exists ctf_state_read on public.ctf_state;
create policy ctf_state_read on public.ctf_state for select using (public.is_active_user());

-- ---------- RPC --------------------------------------------------------------
-- Kirim flag: seluruh validasi di server.
-- Normalisasi jawaban: huruf kecil, spasi berlebih & spasi di sekitar koma/strip dibuang, garis miring akhir dibuang. Harus sama dengan normalizeAnswer di klien.
create or replace function public.ctf_norm_answer(p text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(lower(btrim(p)), '\s*([,-])\s*', '\1', 'g'), '\s+', ' ', 'g'), '/+$', '')
$$;

drop function if exists public.ctf_submit_flag(uuid, text);
create or replace function public.ctf_submit_flag(p_challenge uuid, p_flag text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_prof profiles; v_part participants; v_ch ctf_challenges; v_state ctf_state; v_sec ctf_challenge_secrets;
  v_wrong_ch int; v_wrong_all int; v_oldest timestamptz; v_ok boolean; v_sub_id uuid;
begin
  select * into v_prof from profiles where id = auth.uid() and active and role in ('pentest','monitoring','grc');
  if not found or v_prof.participant_id is null then raise exception 'Hanya akun tim (Pentest/Monitoring/Audit) yang dapat mengirim flag. Admin bertindak sebagai verifikator.'; end if;
  select * into v_part from participants where id = v_prof.participant_id;

  select * into v_state from ctf_state where id = 1;
  if v_state.status = 'not_started' then raise exception 'Drill belum dimulai.'; end if;
  if v_state.status = 'paused' then raise exception 'Drill sedang dijeda. Submission ditutup sementara.'; end if;
  if v_state.status = 'ended' then raise exception 'Drill sudah berakhir. Submission ditutup.'; end if;

  select * into v_ch from ctf_challenges where id = p_challenge and published and team_id = v_part.team_id
    and v_prof.role = (select code from teams where id = v_part.team_id);
  if not found then raise exception 'Challenge tidak tersedia untuk Anda.'; end if;

  -- Serialkan percobaan peserta+challenge agar tidak ada dua accepted bersamaan.
  perform pg_advisory_xact_lock(hashtextextended(v_part.id::text || p_challenge::text, 0));

  -- Rate limit: hanya percobaan Incorrect dihitung (5/challenge/menit dan 15/menit total).
  select count(*) filter (where challenge_id = p_challenge), count(*)
    into v_wrong_ch, v_wrong_all
    from ctf_submissions where participant_id = v_part.id and status = 'incorrect' and at > now() - interval '60 seconds';
  if v_wrong_ch >= 5 or v_wrong_all >= 15 then
    select min(at) into v_oldest from ctf_submissions
      where participant_id = v_part.id and status = 'incorrect' and at > now() - interval '60 seconds';
    raise exception 'Terlalu banyak percobaan salah. Coba lagi dalam % detik.', greatest(1, ceil(extract(epoch from (v_oldest + interval '60 seconds' - now()))))::int;
  end if;

  if exists (select 1 from ctf_submissions where participant_id = v_part.id and challenge_id = p_challenge and status = 'accepted') then
    insert into ctf_submissions (challenge_id, participant_id, status) values (p_challenge, v_part.id, 'already_solved');
    return jsonb_build_object('status', 'already_solved', 'message', 'Challenge ini sudah Anda selesaikan. Tidak ada poin tambahan.', 'points', 0);
  end if;
  if exists (select 1 from ctf_submissions where participant_id = v_part.id and challenge_id = p_challenge and status = 'pending') then
    insert into ctf_submissions (challenge_id, participant_id, status) values (p_challenge, v_part.id, 'already_solved');
    return jsonb_build_object('status', 'already_solved', 'message', 'Flag Anda untuk challenge ini sudah benar dan sedang menunggu persetujuan GRC.', 'points', 0);
  end if;

  select * into v_sec from ctf_challenge_secrets where challenge_id = p_challenge;
  if not found then raise exception 'Flag challenge belum dikonfigurasi.'; end if;
  v_ok := encode(digest(v_sec.salt || ':' || public.ctf_norm_answer(p_flag), 'sha256'), 'hex') = v_sec.flag_hash;

  if char_length(coalesce(p_note, '')) > 1000 then raise exception 'Catatan maksimal 1000 karakter.'; end if;
  insert into ctf_submissions (challenge_id, participant_id, status)
  values (p_challenge, v_part.id, case when v_ok then 'pending' else 'incorrect' end)
  returning id into v_sub_id;

  if v_ok then
    insert into ctf_submission_details (submission_id, answer, note) values (v_sub_id, left(btrim(p_flag), 300), trim(coalesce(p_note, '')));
  end if;

  if not v_ok then
    return jsonb_build_object('status', 'incorrect', 'message', 'Incorrect Flag. Coba lagi.', 'points', 0);
  end if;
  insert into audit_log (actor_id, actor_name, entity, entity_id, action, participant_id, after)
  values (auth.uid(), v_prof.full_name, 'solves', p_challenge::text, 'insert', v_part.id,
          jsonb_build_object('challenge', v_ch.code, 'points', v_ch.points, 'participant', v_part.name, 'status', 'pending'));
  return jsonb_build_object('status', 'pending', 'message', 'Flag benar! Menunggu persetujuan GRC — +' || v_ch.points || ' poin setelah disetujui.', 'points', 0);
end $$;

-- GRC (atau admin) menyetujui/menolak flag benar berstatus pending. Poin dihitung hanya dari status accepted.
create or replace function public.ctf_review_submission(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_prof profiles; v_state ctf_state; v_s ctf_submissions;
begin
  select * into v_prof from profiles where id = auth.uid() and active and role in ('admin','grc');
  if not found then raise exception 'Hanya GRC atau Administrator yang dapat menyetujui submission.'; end if;
  select * into v_state from ctf_state where id = 1;
  if v_state.status = 'ended' then raise exception 'Drill sudah berakhir. Skor dibekukan.'; end if;
  select * into v_s from ctf_submissions where id = p_id for update;
  if not found then raise exception 'Submission tidak ditemukan.'; end if;
  if v_s.status <> 'pending' then raise exception 'Submission ini sudah diproses.'; end if;
  if p_approve and exists (select 1 from ctf_submissions where participant_id = v_s.participant_id and challenge_id = v_s.challenge_id and status = 'accepted') then
    raise exception 'Peserta ini sudah memiliki submission yang disetujui untuk challenge tersebut.';
  end if;
  update ctf_submissions set status = case when p_approve then 'accepted' else 'rejected' end where id = p_id;
  insert into audit_log (actor_id, actor_name, entity, entity_id, action, participant_id, before, after)
  values (auth.uid(), v_prof.full_name, 'solves', v_s.challenge_id::text, 'update', v_s.participant_id,
          jsonb_build_object('status', 'pending'), jsonb_build_object('status', case when p_approve then 'accepted' else 'rejected' end));
end $$;
revoke all on function public.ctf_review_submission(uuid, boolean) from public, anon;
grant execute on function public.ctf_review_submission(uuid, boolean) to authenticated;

-- Verifikasi flag oleh admin: tidak mencatat submission dan tidak memberi poin.
create or replace function public.ctf_verify_flag(p_challenge uuid, p_flag text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_sec ctf_challenge_secrets;
begin
  if not public.is_admin() then raise exception 'Hanya administrator (verifikator).'; end if;
  select * into v_sec from ctf_challenge_secrets where challenge_id = p_challenge;
  if not found then raise exception 'Flag challenge belum dikonfigurasi.'; end if;
  return encode(digest(v_sec.salt || ':' || public.ctf_norm_answer(p_flag), 'sha256'), 'hex') = v_sec.flag_hash;
end $$;

-- Atur/ganti flag (admin). Flag hanya dikirim sekali saat diatur, lalu disimpan sebagai hash.
create or replace function public.ctf_set_flag(p_challenge uuid, p_flag text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_salt text := encode(gen_random_bytes(12), 'hex'); v_existing boolean; v_actor text; v_code text;
begin
  if not public.is_admin() then raise exception 'Hanya administrator.'; end if;
  if exists (select 1 from ctf_state where id = 1 and status = 'ended') then raise exception 'Drill sudah berakhir. Flag dibekukan.'; end if;
  if char_length(btrim(p_flag)) < 1 or char_length(btrim(p_flag)) > 200 then
    raise exception 'Jawaban 1–200 karakter.';
  end if;
  select code into v_code from ctf_challenges where id = p_challenge;
  if v_code is null then raise exception 'Challenge tidak ditemukan.'; end if;
  v_existing := exists (select 1 from ctf_challenge_secrets where challenge_id = p_challenge);
  insert into ctf_challenge_secrets (challenge_id, salt, flag_hash)
  values (p_challenge, v_salt, encode(digest(v_salt || ':' || public.ctf_norm_answer(p_flag), 'sha256'), 'hex'))
  on conflict (challenge_id) do update set salt = excluded.salt, flag_hash = excluded.flag_hash;
  select full_name into v_actor from profiles where id = auth.uid();
  if v_existing then
    insert into audit_log (actor_id, actor_name, entity, entity_id, action, before, after)
    values (auth.uid(), coalesce(v_actor, 'system'), 'challenges', p_challenge::text, 'update',
            jsonb_build_object('code', v_code), jsonb_build_object('code', v_code, 'flag', 'diganti'));
  end if;
end $$;

-- Kontrol drill (admin): start | pause | resume | end.
create or replace function public.ctf_set_drill(p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare v_st ctf_state;
begin
  if not public.is_admin() then raise exception 'Hanya administrator.'; end if;
  select * into v_st from ctf_state where id = 1 for update;
  if p_action = 'start' then
    if v_st.status <> 'not_started' then raise exception 'Drill sudah dimulai.'; end if;
    if not exists (select 1 from ctf_challenges where published) then raise exception 'Terbitkan minimal satu challenge sebelum memulai drill.'; end if;
    update ctf_state set status = 'running', started_at = now(), updated_at = now() where id = 1;
  elsif p_action = 'pause' then
    if v_st.status <> 'running' then raise exception 'Hanya drill yang berjalan yang dapat dijeda.'; end if;
    update ctf_state set status = 'paused', updated_at = now() where id = 1;
  elsif p_action = 'resume' then
    if v_st.status <> 'paused' then raise exception 'Drill tidak sedang dijeda.'; end if;
    update ctf_state set status = 'running', updated_at = now() where id = 1;
  elsif p_action = 'end' then
    if v_st.status in ('not_started','ended') then raise exception 'Drill belum berjalan atau sudah berakhir.'; end if;
    update ctf_state set status = 'ended', ended_at = now(), updated_at = now() where id = 1;
  else
    raise exception 'Aksi tidak dikenal.';
  end if;
end $$;

revoke all on function public.ctf_submit_flag(uuid, text, text) from public, anon;
revoke all on function public.ctf_set_flag(uuid, text) from public, anon;
revoke all on function public.ctf_set_drill(text) from public, anon;
revoke all on function public.ctf_verify_flag(uuid, text) from public, anon;
grant execute on function public.ctf_verify_flag(uuid, text) to authenticated;
grant execute on function public.ctf_submit_flag(uuid, text, text) to authenticated;
grant execute on function public.ctf_set_flag(uuid, text) to authenticated;
grant execute on function public.ctf_set_drill(text) to authenticated;

-- ---------- Realtime ---------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.ctf_submissions;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.ctf_state;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.ctf_challenges;
exception when others then null; end $$;

-- ---------- Temuan kerentanan baru / zero-day (diajukan Pentest & SOC, diverifikasi GRC/admin) ------------------
-- Detail hanya terlihat oleh pengaju & admin (RLS). Tim lain hanya mendapat poin bonus lewat ctf_accepted_findings().
create table if not exists public.ctf_findings (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants(id) on delete cascade,
  kind text not null check (kind in ('zero_day','new_vuln')),
  title text not null check (char_length(title) between 5 and 150),
  severity text not null check (severity in ('low','medium','high','critical')),
  target text not null,
  description text not null check (char_length(description) <= 8000),
  steps text not null check (char_length(steps) <= 8000),
  impact text not null check (char_length(impact) <= 8000),
  status text not null default 'pending' check (status in ('pending','need_info','accepted','rejected')),
  points numeric not null default 0 check (points >= 0 and points <= 1000),
  reviewer_note text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists ctf_findings_part_idx on public.ctf_findings (participant_id, created_at desc);
alter table public.ctf_findings enable row level security;

drop policy if exists ctf_findings_read on public.ctf_findings;
create policy ctf_findings_read on public.ctf_findings for select using (
  public.is_admin()
  or exists (select 1 from public.profiles where id = auth.uid() and active and role = 'grc')
  or participant_id = (select participant_id from public.profiles where id = auth.uid() and active)
);
-- Tidak ada policy insert/update/delete: semua perubahan lewat RPC di bawah.

create or replace function public.ctf_accepted_findings() returns setof public.ctf_findings
language sql stable security definer set search_path = public as $$
  select id, participant_id, kind, '' as title, severity, '' as target, '' as description, '' as steps, '' as impact,
         status, points, '' as reviewer_note, created_at, reviewed_at
  from ctf_findings where status = 'accepted' and public.is_active_user()
$$;

create or replace function public.ctf_submit_finding(
  p_id uuid, p_kind text, p_title text, p_severity text, p_target text, p_description text, p_steps text, p_impact text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_prof profiles; v_state ctf_state; v_old ctf_findings; v_row ctf_findings; v_h text;
begin
  select * into v_prof from profiles where id = auth.uid() and active and role in ('pentest','monitoring');
  if not found or v_prof.participant_id is null then raise exception 'Hanya akun Penetration Tester dan SOC yang dapat mengajukan temuan.'; end if;
  select * into v_state from ctf_state where id = 1;
  if v_state.status = 'not_started' then raise exception 'Drill belum dimulai.'; end if;
  if v_state.status = 'paused' then raise exception 'Drill sedang dijeda. Pengajuan ditutup sementara.'; end if;
  if v_state.status = 'ended' then raise exception 'Drill sudah berakhir. Pengajuan ditutup.'; end if;
  if char_length(trim(p_title)) < 5 then raise exception 'Judul temuan minimal 5 karakter.'; end if;
  if char_length(trim(p_description)) < 20 then raise exception 'Deskripsi minimal 20 karakter.'; end if;
  if char_length(trim(p_steps)) < 20 then raise exception 'Langkah reproduksi minimal 20 karakter.'; end if;
  if trim(p_impact) = '' then raise exception 'Dampak wajib diisi.'; end if;
  -- Target harus host lab/privat (sama dengan validateLabTarget di klien).
  v_h := lower(trim(p_target));
  if v_h = '' then raise exception 'Target lab wajib diisi.'; end if;
  if not (v_h ~ '^(localhost|127\.[0-9.]+|10\.[0-9.]+|192\.168\.[0-9.]+|172\.(1[6-9]|2[0-9]|3[01])\.[0-9.]+)(:[0-9]+)?(/.*)?$'
          or v_h ~ '^[a-z0-9.-]+\.(lab|local|internal|test|example|localhost)(:[0-9]+)?(/.*)?$') then
    raise exception 'Target harus host lab/privat (localhost, IP privat, atau domain .lab/.local/.internal/.test/.example).';
  end if;

  if p_id is null then
    if (select count(*) from ctf_findings where participant_id = v_prof.participant_id and status = 'pending') >= 10 then
      raise exception 'Maksimal 10 temuan menunggu verifikasi. Tunggu GRC memprosesnya.';
    end if;
    insert into ctf_findings (participant_id, kind, title, severity, target, description, steps, impact)
    values (v_prof.participant_id, p_kind, trim(p_title), p_severity, trim(p_target), trim(p_description), trim(p_steps), trim(p_impact))
    returning * into v_row;
  else
    select * into v_old from ctf_findings where id = p_id and participant_id = v_prof.participant_id;
    if not found then raise exception 'Temuan tidak ditemukan.'; end if;
    if v_old.status <> 'need_info' then raise exception 'Hanya temuan berstatus "Perlu info tambahan" yang dapat direvisi.'; end if;
    update ctf_findings set kind = p_kind, title = trim(p_title), severity = p_severity, target = trim(p_target),
      description = trim(p_description), steps = trim(p_steps), impact = trim(p_impact), status = 'pending', reviewed_at = null
    where id = p_id returning * into v_row;
  end if;
  insert into audit_log (actor_id, actor_name, entity, entity_id, action, participant_id, after)
  values (auth.uid(), v_prof.full_name, 'findings', v_row.id::text, case when p_id is null then 'insert' else 'update' end, v_prof.participant_id,
          jsonb_build_object('title', v_row.title, 'severity', v_row.severity, 'status', v_row.status));
  return to_jsonb(v_row);
end $$;

create or replace function public.ctf_review_finding(p_id uuid, p_status text, p_points numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_prof profiles; v_state ctf_state; v_f ctf_findings;
begin
  select * into v_prof from profiles where id = auth.uid() and active and role in ('admin','grc');
  if not found then raise exception 'Hanya GRC atau Administrator yang dapat memverifikasi temuan.'; end if;
  select * into v_state from ctf_state where id = 1;
  if v_state.status = 'ended' then raise exception 'Drill sudah berakhir. Skor dibekukan.'; end if;
  if p_status not in ('accepted','rejected','need_info') then raise exception 'Status tidak valid.'; end if;
  if p_status = 'accepted' and (p_points < 1 or p_points > 1000 or p_points <> floor(p_points)) then raise exception 'Poin bonus harus bilangan bulat 1–1000.'; end if;
  if p_status <> 'accepted' and trim(coalesce(p_note, '')) = '' then raise exception 'Catatan wajib diisi saat menolak atau meminta info tambahan.'; end if;
  select * into v_f from ctf_findings where id = p_id for update;
  if not found then raise exception 'Temuan tidak ditemukan.'; end if;
  update ctf_findings set status = p_status, points = case when p_status = 'accepted' then p_points else 0 end,
    reviewer_note = trim(coalesce(p_note, '')), reviewed_at = now() where id = p_id;
  insert into audit_log (actor_id, actor_name, entity, entity_id, action, participant_id, before, after)
  values (auth.uid(), v_prof.full_name, 'findings', p_id::text, 'update', v_f.participant_id,
          jsonb_build_object('status', v_f.status, 'points', v_f.points),
          jsonb_build_object('title', v_f.title, 'status', p_status, 'points', case when p_status = 'accepted' then p_points else 0 end));
end $$;

revoke all on function public.ctf_accepted_findings() from public, anon;
revoke all on function public.ctf_submit_finding(uuid, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.ctf_review_finding(uuid, text, numeric, text) from public, anon;
grant execute on function public.ctf_accepted_findings() to authenticated;
grant execute on function public.ctf_submit_finding(uuid, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.ctf_review_finding(uuid, text, numeric, text) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.ctf_findings;
exception when others then null; end $$;
