-- Apply after schema.sql and platform.sql.
-- Require an AAL2 Supabase Auth session for private app data and RPCs.
begin;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer
set search_path = public, auth
as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false) and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and account_status = 'active'
  );
$$;

create or replace function public.has_active_role(allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = public, auth
as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false) and exists (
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

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.attendance_chain() from public, anon, authenticated;
revoke all on function public.audit_chain() from public, anon, authenticated;
revoke all on function public.parcel_chain() from public, anon, authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;

drop policy if exists trusted_own on public.trusted_devices;
create policy trusted_own on public.trusted_devices
  for all to authenticated
  using (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
  with check (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2');

drop policy if exists role_applications_owner_read on public.role_applications;
create policy role_applications_owner_read on public.role_applications
  for select to authenticated
  using (
    (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
    or public.is_super_admin()
  );
drop policy if exists role_applications_owner_insert on public.role_applications;
create policy role_applications_owner_insert on public.role_applications
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and auth.jwt() ->> 'aal' = 'aal2'
    and status = 'pending'
    and octet_length(details::text) <= 8000
  );
drop policy if exists role_applications_admin_update on public.role_applications;
create policy role_applications_admin_update on public.role_applications
  for update to authenticated using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists payments_owner_read on public.payments;
create policy payments_owner_read on public.payments
  for select to authenticated
  using (
    (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
    or public.is_super_admin()
  );

drop policy if exists support_messages_read on public.support_messages;
create policy support_messages_read on public.support_messages
  for select to authenticated
  using (
    (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
    or public.is_super_admin()
  );
drop policy if exists support_messages_customer_insert on public.support_messages;
create policy support_messages_customer_insert on public.support_messages
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and auth.jwt() ->> 'aal' = 'aal2'
    and sender = 'customer'
    and channel = 'web'
  );
drop policy if exists support_messages_admin_insert on public.support_messages;
create policy support_messages_admin_insert on public.support_messages
  for insert to authenticated
  with check (public.is_super_admin() and sender = 'admin');

drop policy if exists parcels_owner_admin_read on public.parcels;
create policy parcels_owner_admin_read on public.parcels
  for select to authenticated using (
    (creator_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
    or public.has_active_role(array['employee', 'courier', 'super_admin'])
  );
drop policy if exists parcels_staff_insert on public.parcels;
create policy parcels_staff_insert on public.parcels
  for insert to authenticated
  with check (
    creator_id = auth.uid()
    and public.has_active_role(array['employee', 'courier', 'super_admin'])
  );
drop policy if exists parcels_admin_update on public.parcels;
create policy parcels_admin_update on public.parcels
  for update to authenticated
  using (public.has_active_role(array['employee', 'courier', 'super_admin']))
  with check (public.has_active_role(array['employee', 'courier', 'super_admin']));

drop policy if exists events_owner_admin_read on public.parcel_events;
create policy events_owner_admin_read on public.parcel_events
  for select to authenticated using (
    public.has_active_role(array['employee', 'courier', 'super_admin'])
    or (
      auth.jwt() ->> 'aal' = 'aal2'
      and exists (
        select 1 from public.parcels p
        where p.resi = parcel_events.resi and p.creator_id = auth.uid()
      )
    )
  );
drop policy if exists events_staff_insert on public.parcel_events;
create policy events_staff_insert on public.parcel_events
  for insert to authenticated
  with check (public.has_active_role(array['employee', 'courier', 'super_admin']));

drop policy if exists attendance_owner_admin_read on public.attendance;
create policy attendance_owner_admin_read on public.attendance
  for select to authenticated
  using (
    (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
    or public.is_super_admin()
  );
drop policy if exists attendance_staff_insert on public.attendance;
create policy attendance_staff_insert on public.attendance
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.has_active_role(array['employee', 'courier', 'super_admin'])
  );

drop policy if exists audit_owner_admin_read on public.audit_log;
create policy audit_owner_admin_read on public.audit_log
  for select to authenticated
  using (
    (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
    or public.is_super_admin()
  );
drop policy if exists audit_insert_own on public.audit_log;
create policy audit_insert_own on public.audit_log
  for insert to authenticated
  with check (user_id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2');

drop policy if exists profiles_read_own_admin on public.profiles;
create policy profiles_read_own_admin on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_super_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2')
  with check (id = auth.uid() and auth.jwt() ->> 'aal' = 'aal2');

drop policy if exists face_snaps_own on storage.objects;
create policy face_snaps_own on storage.objects
  for all to authenticated
  using (
    bucket_id = 'face-snaps'
    and (storage.foldername(name))[1] = auth.uid()::text
    and auth.jwt() ->> 'aal' = 'aal2'
  )
  with check (
    bucket_id = 'face-snaps'
    and (storage.foldername(name))[1] = auth.uid()::text
    and auth.jwt() ->> 'aal' = 'aal2'
  );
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
    and (
      public.is_super_admin()
      or (
        (storage.foldername(name))[1] = auth.uid()::text
        and auth.jwt() ->> 'aal' = 'aal2'
      )
    )
  );
drop policy if exists payment_proofs_owner_insert on storage.objects;
create policy payment_proofs_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and auth.jwt() ->> 'aal' = 'aal2'
  );

create or replace function public.cancel_payment(payment_id uuid)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.has_active_role(array['customer']) then
    raise exception 'Active customer account with MFA required';
  end if;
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

create or replace function public.submit_payment_proof(payment_id uuid, proof_file_path text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.has_active_role(array['customer']) then
    raise exception 'Active customer account with MFA required';
  end if;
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

revoke all on function public.cancel_payment(uuid) from public, anon;
grant execute on function public.cancel_payment(uuid) to authenticated;
revoke all on function public.submit_payment_proof(uuid, text) from public, anon;
grant execute on function public.submit_payment_proof(uuid, text) to authenticated;

commit;
