-- ============================================================
-- spas1 exPress — Skema Supabase (Postgres + RLS + audit chain)
-- Jalankan di: Supabase Dashboard → SQL Editor → New query → Run
-- ============================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- Profil karyawan (1:1 dengan auth.users) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null default 'Karyawan',
  email       text,
  employee_id text unique,
  role        text not null default 'Karyawan & Kurir',
  color       text default '#007FFF',
  face_sig    jsonb,           -- tanda tangan biometrik (vektor ternormalisasi)
  face_photo  text,            -- atau path ke bucket storage 'face-snaps'
  face_at     bigint,
  created_at  timestamptz not null default now()
);

-- ---------- Absensi (insert-only: anti manipulasi) ----------
create table if not exists public.attendance (
  id        text primary key,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  date      date not null,
  type      text not null check (type in ('masuk','pulang','lembur_masuk','lembur_pulang')),
  ts        bigint not null,
  lat       double precision not null,
  lng       double precision not null,
  acc       int,
  geo       text not null default 'live' check (geo in ('live','sim')),
  in_fence  boolean not null default true,
  photo     text,
  score     int,
  prev_hash text,
  hash      text,
  created_at timestamptz not null default now(),
  unique (user_id, date, type)
);
create index if not exists attendance_user_date on public.attendance (user_id, date desc);

-- ---------- Paket & resi (publik boleh membaca untuk lacak) ----------
create table if not exists public.parcels (
  resi       text primary key check (resi ~ '^SPS1[0-9]{12}$'),
  creator_id uuid default auth.uid() references auth.users on delete set null,
  creator    text,
  origin     text not null,
  dest       text not null,
  service    text not null default 'Reguler',
  recipient  text,
  weight     numeric(6,2),
  stage      int not null default 0 check (stage between 0 and 6),
  created_at bigint not null
);
create table if not exists public.parcel_events (
  id        bigint generated always as identity primary key,
  resi      text not null references public.parcels on delete cascade,
  ts        bigint not null,
  stage     int not null,
  status    text not null,
  loc       text,
  note      text,
  prev_hash text,
  hash      text,
  unique (resi, stage)
);

-- ---------- Jejak audit global per-user (hash chain di SERVER) ----------
create table if not exists public.audit_log (
  seq       bigint generated always as identity primary key,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  ts        bigint not null,
  type      text not null,
  actor     text not null,
  detail    jsonb not null default '{}'::jsonb,
  prev_hash text,
  hash      text
);
create index if not exists audit_user_seq on public.audit_log (user_id, seq desc);

-- ---------- Perangkat tepercaya (2FA dilewati s.d. waktu ini) ----------
create table if not exists public.trusted_devices (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  email   text not null,
  until   bigint not null,
  primary key (user_id, email)
);

-- ============================================================
-- Trigger rantai audit: hash dihitung SERVER (pgcrypto), insert-only
-- ============================================================
create or replace function public.audit_chain() returns trigger
language plpgsql security definer set search_path = public as $$
declare prev text;
begin
  perform pg_advisory_xact_lock(hashtext('audit:' || coalesce(new.user_id::text, 'anon')));
  select hash into prev from public.audit_log
    where user_id = new.user_id order by seq desc limit 1;
  prev := coalesce(prev, repeat('0', 64));
  new.prev_hash := prev;
  new.hash := encode(extensions.digest(
    new.seq || '|' || new.ts || '|' || new.type || '|' || new.actor || '|' || new.detail::text || '|' || prev,
    'sha256'), 'hex');
  return new;
end $$;
drop trigger if exists trg_audit_chain on public.audit_log;
create trigger trg_audit_chain before insert on public.audit_log
  for each row execute function public.audit_chain();

create or replace function public.parcel_chain() returns trigger
language plpgsql security definer set search_path = public as $$
declare prev text;
begin
  perform pg_advisory_xact_lock(hashtext('parcel:' || new.resi));
  select hash into prev from public.parcel_events
    where resi = new.resi order by stage desc limit 1;
  prev := coalesce(prev, encode(extensions.digest('genesis|' || new.resi, 'sha256'), 'hex'));
  new.prev_hash := prev;
  new.hash := encode(extensions.digest(prev || '|' || new.resi || '|' || new.ts || '|' || new.status || '|' || new.loc, 'sha256'), 'hex');
  update public.parcels set stage = greatest(stage, new.stage) where resi = new.resi;
  return new;
end $$;
drop trigger if exists trg_parcel_chain on public.parcel_events;
create trigger trg_parcel_chain before insert on public.parcel_events
  for each row execute function public.parcel_chain();

-- Profil otomatis saat user baru mendaftar
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email, employee_id)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
          new.email,
          'SPS1-EMP-' || lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles        enable row level security;
alter table public.attendance      enable row level security;
alter table public.parcels         enable row level security;
alter table public.parcel_events   enable row level security;
alter table public.audit_log       enable row level security;
alter table public.trusted_devices enable row level security;

-- profiles: hanya milik sendiri
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

-- attendance: baca & tambah milik sendiri; TANPA update/delete (append-only)
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select using (user_id = auth.uid());
drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance for insert with check (user_id = auth.uid());

-- parcels: publik boleh lacak (select), tulis hanya user login
drop policy if exists parcels_public_read on public.parcels;
create policy parcels_public_read on public.parcels for select using (true);
drop policy if exists parcels_auth_insert on public.parcels;
create policy parcels_auth_insert on public.parcels for insert to authenticated with check (true);
drop policy if exists parcels_owner_update on public.parcels;
create policy parcels_owner_update on public.parcels for update to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());

-- parcel_events: publik baca; insert hanya pemilik paket; tanpa update/delete
drop policy if exists events_public_read on public.parcel_events;
create policy events_public_read on public.parcel_events for select using (true);
drop policy if exists events_owner_insert on public.parcel_events;
create policy events_owner_insert on public.parcel_events for insert to authenticated
  with check (exists (select 1 from public.parcels p where p.resi = resi and p.creator_id = auth.uid()));

-- audit_log: baca & tambah milik sendiri; TANPA update/delete
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select using (user_id = auth.uid());
drop policy if exists audit_insert on public.audit_log;
create policy audit_insert on public.audit_log for insert to authenticated with check (user_id = auth.uid());

-- trusted_devices: milik sendiri
drop policy if exists trusted_own on public.trusted_devices;
create policy trusted_own on public.trusted_devices
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- Realtime (lacak paket live) & Storage (snapshot wajah privat)
-- ============================================================
do $$ begin
  alter publication supabase_realtime add table public.parcels;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.parcel_events;
exception when duplicate_object then null; end $$;

insert into storage.buckets (id, name, public) values ('face-snaps', 'face-snaps', false)
on conflict (id) do nothing;
drop policy if exists face_snaps_own on storage.objects;
create policy face_snaps_own on storage.objects for all to authenticated
  using (bucket_id = 'face-snaps' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'face-snaps' and (storage.foldername(name))[1] = auth.uid()::text);
