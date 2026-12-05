-- Platform roles, approval workflow, manual payments, and support chat.
-- Run after schema.sql in Supabase SQL Editor.

alter table public.profiles
  add column if not exists phone text,
  add column if not exists account_status text not null default 'active';

alter table public.profiles alter column role set default 'customer';
update public.profiles
set role = case
  when role in ('customer', 'courier', 'agent', 'vendor', 'employee', 'super_admin') then role
  else 'customer'
end;
update public.profiles set account_status = 'active' where account_status is null;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('customer', 'courier', 'agent', 'vendor', 'employee', 'super_admin'));
alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check
  check (account_status in ('active', 'suspended'));

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, new.phone), '@', 1), 'Pelanggan'),
    new.email,
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.attendance_chain()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare previous_hash text;
begin
  perform pg_advisory_xact_lock(hashtext('attendance:' || new.user_id::text));
  select hash into previous_hash
  from public.attendance
  where user_id = new.user_id
  order by created_at desc, id desc
  limit 1;
  new.prev_hash := coalesce(previous_hash, repeat('0', 64));
  new.hash := encode(extensions.digest(
    new.user_id::text || '|' || new.id || '|' || new.date::text || '|' || new.type || '|' ||
    new.ts::text || '|' || new.lat::text || '|' || new.lng::text || '|' ||
    coalesce(new.geo, '') || '|' || new.in_fence::text || '|' ||
    coalesce(new.score::text, '') || '|' || new.prev_hash,
    'sha256'
  ), 'hex');
  return new;
end;
$$;
drop trigger if exists trg_attendance_chain on public.attendance;
create trigger trg_attendance_chain before insert on public.attendance
  for each row execute function public.attendance_chain();

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and account_status = 'active'
  );
$$;

create or replace function public.has_active_role(allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = any(allowed_roles)
      and account_status = 'active'
  );
$$;

grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.has_active_role(text[]) to authenticated;
revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.has_active_role(text[]) from public, anon;

create table if not exists public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  requested_role text not null check (requested_role in ('courier', 'agent', 'vendor', 'employee')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  details jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users,
  review_note text
);
create index if not exists role_applications_status_date
  on public.role_applications (status, submitted_at desc);
create unique index if not exists role_applications_one_pending
  on public.role_applications (user_id, requested_role) where status = 'pending';
alter table public.role_applications enable row level security;
drop policy if exists role_applications_owner_read on public.role_applications;
create policy role_applications_owner_read on public.role_applications
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
drop policy if exists role_applications_owner_insert on public.role_applications;
create policy role_applications_owner_insert on public.role_applications
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and octet_length(details::text) <= 8000);
drop policy if exists role_applications_admin_update on public.role_applications;
create policy role_applications_admin_update on public.role_applications
  for update to authenticated using (public.is_super_admin())
  with check (public.is_super_admin());

create or replace function public.review_role_application(
  application_id uuid,
  approve boolean,
  note text default null
)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare application_row public.role_applications%rowtype;
begin
  if not public.is_super_admin() then
    raise exception 'Super Admin access required';
  end if;

  select * into application_row
  from public.role_applications
  where id = application_id
  for update;

  if not found or application_row.status <> 'pending' then
    raise exception 'Application is missing or already reviewed';
  end if;

  if approve then
    update public.profiles
    set role = application_row.requested_role,
        account_status = 'active',
        employee_id = case
          when application_row.requested_role in ('courier', 'employee')
            then coalesce(employee_id, 'SPS1-EMP-' || upper(encode(gen_random_bytes(4), 'hex')))
          else employee_id
        end
    where id = application_row.user_id;
  end if;

  update public.role_applications
  set status = case when approve then 'approved' else 'rejected' end,
      reviewed_at = now(), reviewed_by = auth.uid(), review_note = note
  where id = application_row.id;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  select auth.uid(), floor(extract(epoch from now()) * 1000)::bigint, 'ROLE_REVIEW',
         coalesce(name, 'Super Admin'),
         jsonb_build_object('application_id', application_row.id, 'user_id', application_row.user_id,
                            'role', application_row.requested_role, 'approved', approve)
  from public.profiles where id = auth.uid();
end;
$$;
grant execute on function public.review_role_application(uuid, boolean, text) to authenticated;
revoke all on function public.review_role_application(uuid, boolean, text) from public, anon;
revoke update, delete on public.role_applications from authenticated;

create or replace function public.set_account_status(target_user uuid, next_status text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Super Admin access required';
  end if;
  if next_status not in ('active', 'suspended') then
    raise exception 'Invalid account status';
  end if;
  if target_user = auth.uid() and next_status = 'suspended' then
    raise exception 'You cannot suspend your own account';
  end if;
  update public.profiles set account_status = next_status where id = target_user;
  if not found then
    raise exception 'Profile not found';
  end if;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  select auth.uid(), floor(extract(epoch from now()) * 1000)::bigint, 'ACCOUNT_STATUS',
         coalesce(name, 'Super Admin'),
         jsonb_build_object('target_user', target_user, 'status', next_status)
  from public.profiles where id = auth.uid();
end;
$$;
grant execute on function public.set_account_status(uuid, text) to authenticated;
revoke all on function public.set_account_status(uuid, text) from public, anon;

create table if not exists public.payment_settings (
  id smallint primary key default 1 check (id = 1),
  bank_name text not null default '',
  bank_account text not null default '',
  account_name text not null default '',
  qris_image_url text not null default '',
  qris_enabled boolean not null default false,
  bank_transfer_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users
);
insert into public.payment_settings (id) values (1) on conflict (id) do nothing;
alter table public.payment_settings enable row level security;
drop policy if exists payment_settings_public_read on public.payment_settings;
create policy payment_settings_public_read on public.payment_settings
  for select to anon, authenticated using (true);
drop policy if exists payment_settings_admin_update on public.payment_settings;
create policy payment_settings_admin_update on public.payment_settings
  for update to authenticated using (public.is_super_admin())
  with check (public.is_super_admin());
grant update (bank_name, bank_account, account_name, qris_image_url, qris_enabled, bank_transfer_enabled, updated_at, updated_by)
  on public.payment_settings to authenticated;

create table if not exists public.shipping_rates (
  service text not null check (service in ('Reguler', 'Express', 'Same Day')),
  zone text not null check (zone in ('within_city', 'within_province', 'cross_province')),
  amount_per_kg bigint not null check (amount_per_kg > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users,
  primary key (service, zone)
);
alter table public.shipping_rates enable row level security;
drop policy if exists shipping_rates_public_read on public.shipping_rates;
create policy shipping_rates_public_read on public.shipping_rates
  for select to anon, authenticated using (true);
drop policy if exists shipping_rates_admin_write on public.shipping_rates;
create policy shipping_rates_admin_write on public.shipping_rates
  for all to authenticated using (public.is_super_admin())
  with check (public.is_super_admin());
grant select on public.shipping_rates to anon, authenticated;
grant insert, update on public.shipping_rates to authenticated;
revoke delete on public.shipping_rates from authenticated;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  resi text not null unique references public.parcels(resi) on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  amount bigint not null check (amount > 0),
  method text not null check (method in ('qris', 'bank_transfer')),
  status text not null default 'pending'
    check (status in ('pending', 'submitted', 'confirmed', 'rejected', 'cancelled')),
  proof_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users,
  review_note text
);
create index if not exists payments_user_date on public.payments (user_id, created_at desc);
create index if not exists payments_status_date on public.payments (status, created_at desc);
alter table public.payments enable row level security;
drop policy if exists payments_owner_read on public.payments;
create policy payments_owner_read on public.payments
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
revoke update, delete on public.payments from authenticated;

create or replace function public.create_customer_order(
  order_resi text,
  origin_address text,
  origin_regency_code text,
  destination_address text,
  destination_regency_code text,
  shipping_service text,
  recipient_name text,
  package_weight numeric,
  payment_method text
)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare
  profile_name text;
  new_payment_id uuid;
  payment_amount bigint;
  amount_per_kg bigint;
  shipping_zone text;
  created_ms bigint;
  first_event public.parcel_events%rowtype;
  initial_status text;
begin
  if not public.has_active_role(array['customer']) then
    raise exception 'Active customer account required';
  end if;
  if order_resi is null or order_resi !~ '^SPS1[0-9]{12}$'
     or origin_regency_code is null or origin_regency_code !~ '^[0-9]{2}\.[0-9]{2}$'
     or destination_regency_code is null or destination_regency_code !~ '^[0-9]{2}\.[0-9]{2}$'
     or shipping_service is null
     or payment_method is null
     or shipping_service not in ('Reguler', 'Express', 'Same Day')
     or payment_method not in ('qris', 'bank_transfer')
     or package_weight is null or package_weight <= 0 or package_weight > 100
     or nullif(trim(origin_address), '') is null or length(origin_address) > 500
     or nullif(trim(destination_address), '') is null or length(destination_address) > 500
     or length(coalesce(recipient_name, '')) > 120 then
    raise exception 'Invalid order or payment details';
  end if;

  shipping_zone := case
    when left(origin_regency_code, 2) <> left(destination_regency_code, 2) then 'cross_province'
    when origin_regency_code <> destination_regency_code then 'within_province'
    else 'within_city'
  end;
  select rate.amount_per_kg into amount_per_kg
  from public.shipping_rates rate
  where rate.service = shipping_service and rate.zone = shipping_zone;
  if not found then
    raise exception 'Tarif layanan untuk zona ini belum diatur oleh Super Admin';
  end if;
  payment_amount := amount_per_kg * ceil(package_weight);

  if not exists (
    select 1 from public.payment_settings
    where id = 1 and
      ((payment_method = 'qris' and qris_enabled) or
       (payment_method = 'bank_transfer' and bank_transfer_enabled))
  ) then
    raise exception 'Selected payment method is not configured';
  end if;

  select name into profile_name from public.profiles where id = auth.uid();
  initial_status := 'Menunggu pembayaran';
  created_ms := floor(extract(epoch from now()) * 1000)::bigint;
  insert into public.parcels
    (resi, creator_id, creator, origin, dest, service, recipient, weight, stage, created_at)
  values
    (order_resi, auth.uid(), coalesce(profile_name, 'Pelanggan'), origin_address,
     destination_address, shipping_service, recipient_name, package_weight, 0, created_ms);
  insert into public.parcel_events (resi, ts, stage, status, loc, note)
  values (order_resi, created_ms, 0, initial_status, origin_address, 'Menunggu pembayaran pengiriman')
  returning * into first_event;
  insert into public.payments (resi, user_id, amount, method)
  values (order_resi, auth.uid(), payment_amount, payment_method)
  returning id into new_payment_id;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  values (auth.uid(), created_ms, 'ORDER_CREATED', coalesce(profile_name, 'Pelanggan'),
          jsonb_build_object('resi', order_resi, 'payment_id', new_payment_id, 'amount', payment_amount));
  return jsonb_build_object(
    'payment_id', new_payment_id,
    'amount', payment_amount,
    'created_at', created_ms,
    'event', jsonb_build_object(
      'ts', first_event.ts, 'stage', first_event.stage, 'status', first_event.status,
      'loc', first_event.loc, 'note', first_event.note,
      'prev_hash', first_event.prev_hash, 'hash', first_event.hash
    )
  );
end;
$$;
grant execute on function public.create_customer_order(text, text, text, text, text, text, text, numeric, text) to authenticated;
revoke all on function public.create_customer_order(text, text, text, text, text, text, text, numeric, text) from public, anon;

create or replace function public.cancel_payment(payment_id uuid)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  update public.payments
  set status = 'cancelled', updated_at = now()
  where id = payment_id and user_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Payment cannot be cancelled';
  end if;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  select auth.uid(), floor(extract(epoch from now()) * 1000)::bigint, 'PAYMENT_CANCELLED',
         coalesce(name, 'Pelanggan'), jsonb_build_object('payment_id', payment_id)
  from public.profiles where id = auth.uid();
end;
$$;
grant execute on function public.cancel_payment(uuid) to authenticated;
revoke all on function public.cancel_payment(uuid) from public, anon;

create or replace function public.submit_payment_proof(payment_id uuid, proof_file_path text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if proof_file_path !~ ('^' || auth.uid()::text || '/') then
    raise exception 'Invalid proof file path';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'payment-proofs' and name = proof_file_path
      and metadata->>'mimetype' in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  ) then
    raise exception 'Payment proof file not found';
  end if;
  update public.payments
  set status = 'submitted', proof_path = proof_file_path, updated_at = now()
  where id = payment_id and user_id = auth.uid() and status in ('pending', 'rejected');
  if not found then
    raise exception 'Payment is not awaiting proof';
  end if;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  select auth.uid(), floor(extract(epoch from now()) * 1000)::bigint, 'PAYMENT_PROOF_SUBMITTED',
         coalesce(name, 'Pelanggan'), jsonb_build_object('payment_id', payment_id)
  from public.profiles where id = auth.uid();
end;
$$;
grant execute on function public.submit_payment_proof(uuid, text) to authenticated;
revoke all on function public.submit_payment_proof(uuid, text) from public, anon;

create or replace function public.review_payment(
  payment_id uuid,
  decision text,
  note text default null
)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Super Admin access required';
  end if;
  if decision not in ('confirmed', 'rejected') then
    raise exception 'Invalid payment decision';
  end if;
  update public.payments
  set status = decision, updated_at = now(), reviewed_at = now(),
      reviewed_by = auth.uid(), review_note = note
  where id = payment_id and status = 'submitted';
  if not found then
    raise exception 'Payment is missing or not awaiting review';
  end if;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  select auth.uid(), floor(extract(epoch from now()) * 1000)::bigint, 'PAYMENT_REVIEW',
         coalesce(name, 'Super Admin'),
         jsonb_build_object('payment_id', payment_id, 'decision', decision)
  from public.profiles where id = auth.uid();
end;
$$;
grant execute on function public.review_payment(uuid, text, text) to authenticated;
revoke all on function public.review_payment(uuid, text, text) from public, anon;

create or replace function public.create_staff_parcel(
  order_resi text,
  origin_address text,
  destination_address text,
  shipping_service text,
  recipient_name text,
  package_weight numeric
)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare
  profile_name text;
  created_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
  first_event public.parcel_events%rowtype;
begin
  if not public.has_active_role(array['employee', 'courier', 'super_admin']) then
    raise exception 'Active staff account required';
  end if;
  if order_resi is null or order_resi !~ '^SPS1[0-9]{12}$'
     or shipping_service is null
     or shipping_service not in ('Reguler', 'Express', 'Same Day')
     or package_weight is null or package_weight <= 0 or package_weight > 100
     or nullif(trim(origin_address), '') is null or length(origin_address) > 500
     or nullif(trim(destination_address), '') is null or length(destination_address) > 500
     or length(coalesce(recipient_name, '')) > 120 then
    raise exception 'Invalid parcel details';
  end if;
  select name into profile_name from public.profiles where id = auth.uid();
  insert into public.parcels
    (resi, creator_id, creator, origin, dest, service, recipient, weight, stage, created_at)
  values
    (order_resi, auth.uid(), coalesce(profile_name, 'Staf'), origin_address,
     destination_address, shipping_service, recipient_name, package_weight, 0, created_ms);
  insert into public.parcel_events (resi, ts, stage, status, loc, note)
  values (order_resi, created_ms, 0, 'Pesanan Dibuat', origin_address, 'Resi dibuat oleh staf')
  returning * into first_event;
  insert into public.audit_log (user_id, ts, type, actor, detail)
  values (auth.uid(), created_ms, 'RESI_GENERATED', coalesce(profile_name, 'Staf'),
          jsonb_build_object('resi', order_resi, 'service', shipping_service));
  return jsonb_build_object(
    'created_at', created_ms,
    'event', jsonb_build_object(
      'ts', first_event.ts, 'stage', first_event.stage, 'status', first_event.status,
      'loc', first_event.loc, 'note', first_event.note,
      'prev_hash', first_event.prev_hash, 'hash', first_event.hash
    )
  );
end;
$$;
grant execute on function public.create_staff_parcel(text, text, text, text, text, numeric) to authenticated;
revoke all on function public.create_staff_parcel(text, text, text, text, text, numeric) from public, anon;

create or replace function public.advance_parcel(parcel_resi text, next_stage integer)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare
  parcel_row public.parcels%rowtype;
  profile_name text;
  new_status text;
  new_location text;
  new_note text;
  event_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
begin
  if not public.has_active_role(array['employee', 'courier', 'super_admin']) then
    raise exception 'Active staff account required';
  end if;
  select * into parcel_row from public.parcels where resi = parcel_resi for update;
  if not found or next_stage not between 1 and 6 or next_stage <> parcel_row.stage + 1 then
    raise exception 'Parcel status transition is invalid';
  end if;
  if exists (select 1 from public.payments p where p.resi = parcel_resi)
     and not exists (select 1 from public.payments p where p.resi = parcel_resi and p.status = 'confirmed') then
    raise exception 'Payment must be confirmed before shipment processing';
  end if;

  new_status := case next_stage
    when 1 then 'Paket Dijemput'
    when 2 then 'Tiba di Hub Sortir'
    when 3 then 'Dalam Perjalanan'
    when 4 then 'Tiba di Kota Tujuan'
    when 5 then 'Kurir Mengantar'
    else 'Paket Diterima'
  end;
  new_location := case
    when next_stage <= 2 then 'Hub ' || parcel_row.origin
    when next_stage = 3 then 'Dalam transit menuju ' || parcel_row.dest
    else 'Hub ' || parcel_row.dest
  end;
  new_note := case next_stage
    when 1 then 'Kurir spas1 telah menjemput paket dari pengirim'
    when 2 then 'Paket sedang diproses di pusat sortir asal'
    when 3 then 'Paket diberangkatkan menuju hub kota tujuan'
    when 4 then 'Paket telah tiba di hub tujuan'
    when 5 then 'Paket sedang diantar kurir ke alamat penerima'
    else 'Paket telah diterima oleh penerima. Terima kasih!'
  end;
  insert into public.parcel_events (resi, ts, stage, status, loc, note)
  values (parcel_resi, event_ms, next_stage, new_status, new_location, new_note);
  select name into profile_name from public.profiles where id = auth.uid();
  insert into public.audit_log (user_id, ts, type, actor, detail)
  values (auth.uid(), event_ms, 'PARCEL_STATUS', coalesce(profile_name, 'Staf'),
          jsonb_build_object('resi', parcel_resi, 'status', new_status));
end;
$$;
grant execute on function public.advance_parcel(text, integer) to authenticated;
revoke all on function public.advance_parcel(text, integer) from public, anon;

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  customer_phone text,
  sender text not null check (sender in ('customer', 'admin')),
  channel text not null default 'web' check (channel in ('web', 'whatsapp')),
  body text not null check (char_length(body) between 1 and 2000),
  wa_message_id text unique,
  delivery_status text not null default 'received'
    check (delivery_status in ('received', 'pending', 'sent', 'failed')),
  delivery_error text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists support_messages_user_date on public.support_messages (user_id, created_at);
create index if not exists support_messages_phone_date on public.support_messages (customer_phone, created_at);
alter table public.support_messages enable row level security;
drop policy if exists support_messages_read on public.support_messages;
create policy support_messages_read on public.support_messages
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
drop policy if exists support_messages_customer_insert on public.support_messages;
create policy support_messages_customer_insert on public.support_messages
  for insert to authenticated
  with check (user_id = auth.uid() and sender = 'customer' and channel = 'web');
drop policy if exists support_messages_admin_insert on public.support_messages;
create policy support_messages_admin_insert on public.support_messages
  for insert to authenticated
  with check (public.is_super_admin() and sender = 'admin');
revoke insert, update, delete on public.support_messages from authenticated;

-- Only owners and Super Admins can read full parcel records.
drop policy if exists parcels_public_read on public.parcels;
drop policy if exists parcels_auth_insert on public.parcels;
drop policy if exists parcels_owner_update on public.parcels;
drop policy if exists parcels_owner_admin_read on public.parcels;
drop policy if exists parcels_staff_insert on public.parcels;
drop policy if exists parcels_admin_update on public.parcels;
create policy parcels_owner_admin_read on public.parcels
  for select to authenticated using (
    creator_id = auth.uid() or public.has_active_role(array['employee', 'courier', 'super_admin'])
  );
create policy parcels_staff_insert on public.parcels
  for insert to authenticated
  with check (creator_id = auth.uid() and public.has_active_role(array['employee', 'courier', 'super_admin']));
create policy parcels_admin_update on public.parcels
  for update to authenticated
  using (public.has_active_role(array['employee', 'courier', 'super_admin']))
  with check (public.has_active_role(array['employee', 'courier', 'super_admin']));
drop policy if exists events_public_read on public.parcel_events;
drop policy if exists events_owner_insert on public.parcel_events;
drop policy if exists events_owner_admin_read on public.parcel_events;
drop policy if exists events_staff_insert on public.parcel_events;
create policy events_owner_admin_read on public.parcel_events
  for select to authenticated using (
    public.has_active_role(array['employee', 'courier', 'super_admin']) or exists (
      select 1 from public.parcels p where p.resi = parcel_events.resi and p.creator_id = auth.uid()
    )
  );
create policy events_staff_insert on public.parcel_events
  for insert to authenticated
  with check (public.has_active_role(array['employee', 'courier', 'super_admin']));
revoke insert, update, delete on public.parcels from authenticated;
revoke insert, update, delete on public.parcel_events from authenticated;
drop policy if exists attendance_select on public.attendance;
drop policy if exists attendance_owner_admin_read on public.attendance;
drop policy if exists attendance_staff_insert on public.attendance;
create policy attendance_owner_admin_read on public.attendance
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
drop policy if exists attendance_insert on public.attendance;
create policy attendance_staff_insert on public.attendance
  for insert to authenticated
  with check (user_id = auth.uid() and public.has_active_role(array['employee', 'courier', 'super_admin']));
drop policy if exists audit_select on public.audit_log;
drop policy if exists audit_owner_admin_read on public.audit_log;
create policy audit_owner_admin_read on public.audit_log
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());

create or replace function public.track_parcel_public(parcel_resi text)
returns table (
  resi text, stage integer, status text, location text, event_ts bigint,
  service text, event_prev_hash text, event_hash text, chain_valid boolean, payment_status text
)
language sql stable security definer
set search_path = public
as $$
  with ordered_events as (
    select e.*,
      lag(e.hash) over (partition by e.resi order by e.stage) as prior_hash,
      row_number() over (partition by e.resi order by e.stage) as event_number
    from public.parcel_events e
    where e.resi = parcel_resi
  ),
  checked_events as (
    select e.*,
      coalesce(
        e.prev_hash = case when e.event_number = 1
          then encode(extensions.digest('genesis|' || e.resi, 'sha256'), 'hex')
          else e.prior_hash end
        and e.hash = encode(extensions.digest(
          e.prev_hash || '|' || e.resi || '|' || e.ts || '|' || e.status || '|' || e.loc,
          'sha256'
        ), 'hex'),
        false
      ) as row_valid
    from ordered_events e
  )
  select p.resi, e.stage, e.status,
         case
           when e.stage <= 2 then 'Hub asal'
           when e.stage = 3 then 'Dalam perjalanan'
           when e.stage <= 5 then 'Hub tujuan'
           else 'Terkirim'
         end,
         e.ts, p.service, e.prev_hash, e.hash,
         (select bool_and(c.row_valid) from checked_events c),
         coalesce(pay.status, 'not_required')
  from public.parcels p
  join checked_events e on e.resi = p.resi
  left join public.payments pay on pay.resi = p.resi
  where p.resi = parcel_resi
  order by e.stage;
$$;
revoke all on function public.track_parcel_public(text) from public;
grant execute on function public.track_parcel_public(text) to anon, authenticated;

drop policy if exists profiles_own on public.profiles;
drop policy if exists profiles_read_own_admin on public.profiles;
create policy profiles_read_own_admin on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_super_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, color, phone) on public.profiles to authenticated;
grant update (face_sig, face_photo, face_at) on public.profiles to authenticated;
grant select, insert on public.role_applications to authenticated;
grant select on public.payment_settings to anon, authenticated;
grant select on public.payments to authenticated;
grant select, insert on public.attendance to authenticated;
grant select on public.parcels, public.parcel_events, public.audit_log to authenticated;
grant insert on public.audit_log to authenticated;
grant usage, select on sequence public.audit_log_seq_seq to authenticated;
grant select on public.support_messages to authenticated;

drop policy if exists audit_insert on public.audit_log;
create policy audit_insert_own on public.audit_log
  for insert to authenticated with check (user_id = auth.uid());

-- Public QRIS image; writes are limited to Super Admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qris-assets', 'qris-assets', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set
  public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
alter table public.support_messages
  add column if not exists delivery_status text not null default 'received',
  add column if not exists delivery_error text;
drop policy if exists qris_assets_admin_manage on storage.objects;
create policy qris_assets_admin_manage on storage.objects
  for all to authenticated
  using (bucket_id = 'qris-assets' and public.is_super_admin())
  with check (bucket_id = 'qris-assets' and public.is_super_admin());
drop policy if exists payment_proofs_owner_admin_read on storage.objects;
create policy payment_proofs_owner_admin_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (public.is_super_admin() or (storage.foldername(name))[1] = auth.uid()::text)
  );
drop policy if exists payment_proofs_owner_insert on storage.objects;
create policy payment_proofs_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
