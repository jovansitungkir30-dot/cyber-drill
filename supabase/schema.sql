-- ============================================================================
-- Cyber Drill Scoring System — skema Supabase / PostgreSQL
-- Jalankan di Supabase Dashboard > SQL Editor (sekali). Aman dijalankan ulang.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------- Tabel -----------------------------------------------------------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  color text not null default '#22d3ee',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role text not null default 'evaluator' check (role in ('admin','evaluator')),
  team_ids uuid[] not null default '{}',
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  team_id uuid not null references public.teams(id) on delete restrict,
  status text not null default 'active' check (status in ('active','absent','withdrawn')),
  created_at timestamptz not null default now()
);

create table if not exists public.vulnerabilities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  team_id uuid references public.teams(id) on delete restrict,  -- null = semua tim
  max_points numeric(7,2) not null check (max_points > 0),
  criteria text not null default '',
  scoring_mode text not null default 'binary' check (scoring_mode in ('binary','partial')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants(id) on delete cascade,
  vulnerability_id uuid not null references public.vulnerabilities(id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started','in_progress','completed','failed')),
  points numeric(7,2) not null default 0 check (points >= 0),
  notes text not null default '',
  evidence_url text not null default '',
  evaluator_id uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  -- Mencegah penilaian/poin ganda untuk peserta + kerentanan yang sama.
  unique (participant_id, vulnerability_id)
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null default '',
  entity text not null,
  entity_id text not null,
  action text not null check (action in ('insert','update','delete')),
  participant_id uuid,
  vulnerability_id uuid,
  before jsonb,
  after jsonb
);
create index if not exists audit_participant_idx on public.audit_log (participant_id, at desc);

-- ---------- Fungsi bantu (security definer agar tidak rekursif pada RLS) ----
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and active)
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active)
$$;

create or replace function public.can_evaluate(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and active and (role = 'admin' or p_team = any (team_ids))
  )
$$;

-- ---------- Profil otomatis saat user mendaftar -----------------------------
-- Pengguna pertama menjadi admin aktif; berikutnya evaluator nonaktif sampai disetujui admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles) into first_user;
  insert into profiles (id, email, full_name, role, active)
  values (new.id, coalesce(new.email, ''),
          coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
          case when first_user then 'admin' else 'evaluator' end, first_user);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Validasi & normalisasi poin (sumber kebenaran di server) --------
create or replace function public.enforce_evaluation() returns trigger
language plpgsql security definer set search_path = public as $$
declare v vulnerabilities; p participants;
begin
  select * into v from vulnerabilities where id = new.vulnerability_id;
  select * into p from participants where id = new.participant_id;
  if v.team_id is not null and v.team_id <> p.team_id then
    raise exception 'Kerentanan % tidak berlaku untuk tim peserta ini', v.code;
  end if;

  if new.status = 'completed' then
    new.points := case when v.scoring_mode = 'binary' then v.max_points
                       else least(greatest(new.points, 0), v.max_points) end;
  elsif new.status = 'in_progress' and v.scoring_mode = 'partial' then
    new.points := least(greatest(new.points, 0), v.max_points);
  else
    new.points := 0;
  end if;

  new.evaluator_id := auth.uid();
  new.updated_at := now();
  new.completed_at := case
    when new.status <> 'completed' then null
    when tg_op = 'UPDATE' and old.status = 'completed' then coalesce(old.completed_at, now())
    else now() end;
  return new;
end $$;

drop trigger if exists evaluations_enforce on public.evaluations;
create trigger evaluations_enforce before insert or update on public.evaluations
  for each row execute function public.enforce_evaluation();

-- ---------- Audit log otomatis ----------------------------------------------
create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_before jsonb; v_after jsonb; v_row jsonb; v_actor text;
begin
  if tg_table_name = 'evaluations' and tg_op = 'UPDATE'
     and (old.status, old.points, old.notes, old.evidence_url)
         is not distinct from (new.status, new.points, new.notes, new.evidence_url) then
    return null;
  end if;

  select full_name into v_actor from profiles where id = auth.uid();
  if tg_op <> 'INSERT' then v_before := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_after := to_jsonb(new); end if;
  v_row := coalesce(v_after, v_before);

  if tg_table_name = 'evaluations' then
    v_before := case when v_before is null then null else
      jsonb_build_object('status', v_before->'status', 'points', v_before->'points',
                         'notes', v_before->'notes', 'evidence_url', v_before->'evidence_url') end;
    v_after := case when v_after is null then null else
      jsonb_build_object('status', v_after->'status', 'points', v_after->'points',
                         'notes', v_after->'notes', 'evidence_url', v_after->'evidence_url') end;
  end if;

  insert into audit_log (actor_id, actor_name, entity, entity_id, action,
                         participant_id, vulnerability_id, before, after)
  values (auth.uid(), coalesce(v_actor, 'system'), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'key'), lower(tg_op),
          case when tg_table_name = 'evaluations' then (v_row ->> 'participant_id')::uuid end,
          case when tg_table_name = 'evaluations' then (v_row ->> 'vulnerability_id')::uuid end,
          v_before, v_after);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['teams','profiles','participants','vulnerabilities','evaluations','settings'] loop
    execute format('drop trigger if exists %I_audit on public.%I', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function public.log_change()', t, t);
  end loop;
end $$;

-- ---------- Row Level Security ---------------------------------------------
alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.participants enable row level security;
alter table public.vulnerabilities enable row level security;
alter table public.evaluations enable row level security;
alter table public.settings enable row level security;
alter table public.audit_log enable row level security;

-- Semua pengguna aktif boleh membaca (leaderboard/dashboard transparan); tulis dibatasi per peran.
do $$ declare t text; begin
  foreach t in array array['teams','participants','vulnerabilities','settings'] loop
    execute format('drop policy if exists "%1$s_read" on public.%1$s', t);
    execute format('create policy "%1$s_read" on public.%1$s for select using (public.is_active_user())', t);
    execute format('drop policy if exists "%1$s_admin_write" on public.%1$s', t);
    execute format('create policy "%1$s_admin_write" on public.%1$s for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (public.is_active_user() or id = auth.uid());
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists evaluations_read on public.evaluations;
create policy evaluations_read on public.evaluations for select using (public.is_active_user());
drop policy if exists evaluations_insert on public.evaluations;
create policy evaluations_insert on public.evaluations for insert
  with check (public.can_evaluate((select team_id from public.participants where id = participant_id)));
drop policy if exists evaluations_update on public.evaluations;
create policy evaluations_update on public.evaluations for update
  using (public.can_evaluate((select team_id from public.participants where id = participant_id)))
  with check (public.can_evaluate((select team_id from public.participants where id = participant_id)));
drop policy if exists evaluations_delete on public.evaluations;
create policy evaluations_delete on public.evaluations for delete using (public.is_admin());

-- Audit log: admin melihat semua; evaluator hanya riwayat nilai pada tim tanggung jawabnya. Tidak ada policy tulis.
drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select using (
  public.is_admin()
  or (entity = 'evaluations' and participant_id is not null
      and public.can_evaluate((select team_id from public.participants where id = participant_id)))
);

-- ---------- Pengaturan awal -------------------------------------------------
insert into public.settings (key, value) values
  ('event_name', '"Cyber Drill"'), ('tie_breaker', '"shared"')
on conflict (key) do nothing;
