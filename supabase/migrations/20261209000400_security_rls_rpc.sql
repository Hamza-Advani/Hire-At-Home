-- 20261209000400_security_rls_rpc.sql
--
-- Row Level Security, column privileges and the server-side functions the
-- app calls. Principles:
--   * RLS is enabled on every table.
--   * Phone numbers are never selectable by clients (column privileges);
--     the only way to a worker's phone is booking_contact_phone().
--   * Bookings, reviews and complaints are created only through
--     security-definer functions that the turnstile-verify Edge Function calls
--     with the service role after checking the Turnstile token. Those
--     functions re-check every business rule and the rate limits, so the
--     rules hold no matter who calls them.
--
-- Policies on the four original tables are replaced wholesale so the final
-- access rules are exactly the ones written (and tested) here.

------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- True when the signed-in user and p_other are the two parties of a booking.
-- Security definer so the profiles policy can use it without granting
-- anyone direct access to bookings.
create or replace function public.shares_booking_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.bookings b
    where (b.employer_id = p_other and b.worker_id = auth.uid())
       or (b.worker_id = p_other and b.employer_id = auth.uid())
  );
$$;

-- Returns true and records the event when under the limit; false otherwise.
create or replace function public.check_rate_limit(
  p_key text, p_action text, p_limit integer, p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_key is null or p_action is null or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit arguments' using errcode = '22023';
  end if;

  -- Serialise concurrent checks for the same bucket.
  perform pg_advisory_xact_lock(hashtext(p_action || ':' || p_key));

  delete from public.rate_limit_events
  where action = p_action and bucket_key = p_key
    and created_at < now() - make_interval(secs => p_window_seconds);

  select count(*) into v_count
  from public.rate_limit_events
  where action = p_action and bucket_key = p_key;

  if v_count >= p_limit then
    return false;
  end if;

  insert into public.rate_limit_events (bucket_key, action) values (p_key, p_action);
  return true;
end;
$$;

------------------------------------------------------------------------------
-- Reset policies on the original tables
------------------------------------------------------------------------------

do $reset$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'worker_profiles', 'bookings', 'reviews')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end
$reset$;

------------------------------------------------------------------------------
-- profiles
------------------------------------------------------------------------------

alter table public.profiles enable row level security;

-- Column privileges: phone is never readable directly.
revoke all on public.profiles from anon, authenticated;
grant select (id, full_name, role, created_at) on public.profiles to anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Visible: worker profiles (public directory), yourself, admins see all, and
-- the other party of any booking you are part of.
create policy profiles_select on public.profiles
  for select to anon, authenticated
  using (
    role = 'worker'
    or id = auth.uid()
    or public.is_admin()
    or public.shares_booking_with(id)
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

------------------------------------------------------------------------------
-- worker_profiles
------------------------------------------------------------------------------

alter table public.worker_profiles enable row level security;

revoke all on public.worker_profiles from anon, authenticated;
grant select on public.worker_profiles to anon, authenticated;
-- Ratings and the sample flag are system-managed, so not client-updatable.
grant update (headline, bio, hourly_rate, is_available, service_id, area_id)
  on public.worker_profiles to authenticated;

create policy worker_profiles_select on public.worker_profiles
  for select to anon, authenticated
  using (true);

create policy worker_profiles_update_own on public.worker_profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

------------------------------------------------------------------------------
-- bookings: parties and admins read; writes only via functions
------------------------------------------------------------------------------

alter table public.bookings enable row level security;

revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;

create policy bookings_select_party on public.bookings
  for select to authenticated
  using (employer_id = auth.uid() or worker_id = auth.uid() or public.is_admin());

------------------------------------------------------------------------------
-- reviews: public read; writes only via submit_review()
------------------------------------------------------------------------------

alter table public.reviews enable row level security;

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;

create policy reviews_select_public on public.reviews
  for select to anon, authenticated
  using (true);

------------------------------------------------------------------------------
-- areas, services: public read, admin write
------------------------------------------------------------------------------

alter table public.areas    enable row level security;
alter table public.services enable row level security;

revoke all on public.areas, public.services from anon, authenticated;
grant select on public.areas, public.services to anon, authenticated;
grant insert, update, delete on public.areas, public.services to authenticated;

drop policy if exists areas_select on public.areas;
create policy areas_select on public.areas for select to anon, authenticated using (true);
drop policy if exists areas_admin_insert on public.areas;
create policy areas_admin_insert on public.areas for insert to authenticated with check (public.is_admin());
drop policy if exists areas_admin_update on public.areas;
create policy areas_admin_update on public.areas for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists areas_admin_delete on public.areas;
create policy areas_admin_delete on public.areas for delete to authenticated using (public.is_admin());

drop policy if exists services_select on public.services;
create policy services_select on public.services for select to anon, authenticated using (true);
drop policy if exists services_admin_insert on public.services;
create policy services_admin_insert on public.services for insert to authenticated with check (public.is_admin());
drop policy if exists services_admin_update on public.services;
create policy services_admin_update on public.services for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists services_admin_delete on public.services;
create policy services_admin_delete on public.services for delete to authenticated using (public.is_admin());

------------------------------------------------------------------------------
-- service_areas, availability: public read, owning worker writes
------------------------------------------------------------------------------

alter table public.service_areas enable row level security;
alter table public.availability  enable row level security;

revoke all on public.service_areas, public.availability from anon, authenticated;
grant select on public.service_areas, public.availability to anon, authenticated;
grant insert, update, delete on public.service_areas, public.availability to authenticated;

drop policy if exists service_areas_select on public.service_areas;
create policy service_areas_select on public.service_areas for select to anon, authenticated using (true);
drop policy if exists service_areas_own_write on public.service_areas;
create policy service_areas_own_write on public.service_areas for all to authenticated
  using (worker_id = auth.uid() or public.is_admin())
  with check (worker_id = auth.uid() or public.is_admin());

drop policy if exists availability_select on public.availability;
create policy availability_select on public.availability for select to anon, authenticated using (true);
drop policy if exists availability_own_write on public.availability;
create policy availability_own_write on public.availability for all to authenticated
  using (worker_id = auth.uid() or public.is_admin())
  with check (worker_id = auth.uid() or public.is_admin());

------------------------------------------------------------------------------
-- favourites: employer's own rows only
------------------------------------------------------------------------------

alter table public.favourites enable row level security;

revoke all on public.favourites from anon, authenticated;
grant select, insert, delete on public.favourites to authenticated;

drop policy if exists favourites_own on public.favourites;
create policy favourites_own on public.favourites for all to authenticated
  using (employer_id = auth.uid())
  with check (
    employer_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'employer')
  );

------------------------------------------------------------------------------
-- complaints: reporter and admins read; writes via functions
------------------------------------------------------------------------------

alter table public.complaints enable row level security;

revoke all on public.complaints from anon, authenticated;
grant select on public.complaints to authenticated;

drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

------------------------------------------------------------------------------
-- rate_limit_events: no client access at all
------------------------------------------------------------------------------

alter table public.rate_limit_events enable row level security;
revoke all on public.rate_limit_events from anon, authenticated;

------------------------------------------------------------------------------
-- hiring_history: an employer's past workers (RLS of bookings applies)
------------------------------------------------------------------------------

create or replace view public.hiring_history
with (security_invoker = true)
as
select
  b.employer_id,
  b.worker_id,
  p.full_name                                         as worker_name,
  wp.headline,
  s.name                                              as service_name,
  a.name                                              as area_name,
  wp.rating_avg,
  wp.is_available,
  wp.is_sample,
  count(*) filter (where b.status = 'completed')      as completed_bookings,
  count(*)                                            as total_bookings,
  max(b.created_at)                                   as last_booked_at
from public.bookings b
join public.worker_profiles wp on wp.id = b.worker_id
join public.profiles p         on p.id = b.worker_id
left join public.services s    on s.id = wp.service_id
left join public.areas a       on a.id = wp.area_id
group by b.employer_id, b.worker_id, p.full_name, wp.headline, s.name, a.name,
         wp.rating_avg, wp.is_available, wp.is_sample;

revoke all on public.hiring_history from anon;
grant select on public.hiring_history to authenticated;

------------------------------------------------------------------------------
-- Functions called by signed-in users
------------------------------------------------------------------------------

-- Own profile including the private phone number.
create or replace function public.get_my_profile()
returns table (id uuid, full_name text, role text, phone text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, p.role, p.phone, p.created_at
  from public.profiles p
  where p.id = auth.uid();
$$;

-- Worker accepts/declines/completes, employer cancels/completes.
create or replace function public.update_booking_status(p_booking uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;

  select * into v_b from public.bookings where id = p_booking for update;
  if not found or (v_b.employer_id <> v_uid and v_b.worker_id <> v_uid and not public.is_admin()) then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;

  if p_status in ('accepted', 'declined') then
    if v_b.worker_id <> v_uid then
      raise exception 'Only the worker can accept or decline this booking.' using errcode = '42501';
    end if;
    if v_b.status <> 'requested' then
      raise exception 'Only new requests can be accepted or declined.' using errcode = '22023';
    end if;
  elsif p_status = 'cancelled' then
    if v_b.employer_id <> v_uid and not public.is_admin() then
      raise exception 'Only the employer can cancel this booking.' using errcode = '42501';
    end if;
    if v_b.status <> 'requested' then
      raise exception 'A booking can only be cancelled before it is accepted.' using errcode = '22023';
    end if;
  elsif p_status = 'completed' then
    if v_b.status <> 'accepted' then
      raise exception 'Only accepted bookings can be marked completed.' using errcode = '22023';
    end if;
  else
    raise exception 'Unknown booking status.' using errcode = '22023';
  end if;

  update public.bookings set status = p_status where id = p_booking;
  return p_status;
end;
$$;

------------------------------------------------------------------------------
-- Functions called only by the turnstile-verify Edge Function (service role)
------------------------------------------------------------------------------

create or replace function public.create_booking(
  p_employer uuid,
  p_worker uuid,
  p_service_id integer,
  p_area_id integer,
  p_scheduled_for timestamptz,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.profiles where id = p_employer and role = 'employer') then
    raise exception 'Only employer accounts can request bookings.' using errcode = '42501';
  end if;
  if p_employer = p_worker then
    raise exception 'You cannot book yourself.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.worker_profiles where id = p_worker and is_available) then
    raise exception 'This worker is not taking bookings right now.' using errcode = '22023';
  end if;
  if p_scheduled_for is null
     or p_scheduled_for < now()
     or p_scheduled_for > now() + interval '90 days' then
    raise exception 'Choose a date and time within the next 90 days.' using errcode = '22023';
  end if;
  if p_notes is not null and char_length(p_notes) > 500 then
    raise exception 'Notes must be 500 characters or fewer.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.bookings
    where employer_id = p_employer and worker_id = p_worker and status = 'requested'
  ) then
    raise exception 'You already have a pending request with this worker.' using errcode = '23505';
  end if;
  if not public.check_rate_limit(p_employer::text, 'booking', 10, 3600) then
    raise exception 'Too many booking requests. Please try again in an hour.' using errcode = '54000';
  end if;

  insert into public.bookings (employer_id, worker_id, service_id, area_id, scheduled_for, notes)
  values (p_employer, p_worker, p_service_id, p_area_id, p_scheduled_for, nullif(trim(p_notes), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.submit_review(
  p_reviewer uuid, p_booking uuid, p_rating integer, p_comment text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
  v_reviewee uuid;
  v_id uuid;
begin
  select * into v_b from public.bookings where id = p_booking;
  if not found or (v_b.employer_id <> p_reviewer and v_b.worker_id <> p_reviewer) then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_b.status <> 'completed' then
    raise exception 'You can review only after the booking is completed.' using errcode = '22023';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5 stars.' using errcode = '22023';
  end if;
  if p_comment is not null and char_length(p_comment) > 1000 then
    raise exception 'Comment must be 1000 characters or fewer.' using errcode = '22023';
  end if;
  if exists (select 1 from public.reviews where booking_id = p_booking and reviewer_id = p_reviewer) then
    raise exception 'You have already reviewed this booking.' using errcode = '23505';
  end if;
  if not public.check_rate_limit(p_reviewer::text, 'review', 10, 3600) then
    raise exception 'Too many reviews. Please try again in an hour.' using errcode = '54000';
  end if;

  v_reviewee := case when v_b.employer_id = p_reviewer then v_b.worker_id else v_b.employer_id end;

  insert into public.reviews (booking_id, reviewer_id, reviewee_id, rating, comment)
  values (p_booking, p_reviewer, v_reviewee, p_rating, nullif(trim(p_comment), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.submit_complaint(
  p_reporter uuid, p_booking uuid, p_subject text, p_message text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.profiles where id = p_reporter) then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;
  if p_booking is not null and not exists (
    select 1 from public.bookings
    where id = p_booking and (employer_id = p_reporter or worker_id = p_reporter)
  ) then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if not public.check_rate_limit(p_reporter::text, 'complaint', 5, 3600) then
    raise exception 'Too many complaints. Please try again in an hour.' using errcode = '54000';
  end if;

  insert into public.complaints (reporter_id, booking_id, subject, message)
  values (p_reporter, p_booking, trim(p_subject), trim(p_message))
  returning id into v_id;
  return v_id;
end;
$$;

------------------------------------------------------------------------------
-- Admin functions
------------------------------------------------------------------------------

create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if p_role not in ('employer', 'worker', 'admin') then
    raise exception 'Unknown role.' using errcode = '22023';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' then
    raise exception 'You cannot remove your own admin role.' using errcode = '22023';
  end if;

  update public.profiles set role = p_role where id = p_user;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if p_role = 'worker' then
    insert into public.worker_profiles (id) values (p_user) on conflict (id) do nothing;
  end if;
end;
$$;

create or replace function public.admin_list_users()
returns table (id uuid, email text, full_name text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.full_name, p.role, p.created_at
    from public.profiles p
    left join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;

create or replace function public.admin_resolve_complaint(p_id uuid, p_status text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if p_status not in ('open', 'resolved') then
    raise exception 'Unknown complaint status.' using errcode = '22023';
  end if;
  update public.complaints
  set status = p_status,
      admin_note = nullif(trim(p_note), ''),
      resolved_at = case when p_status = 'resolved' then now() else null end
  where id = p_id;
  if not found then
    raise exception 'Complaint not found.' using errcode = 'P0002';
  end if;
end;
$$;

------------------------------------------------------------------------------
-- Function privileges
------------------------------------------------------------------------------

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
revoke all on function public.shares_booking_with(uuid) from public;
grant execute on function public.shares_booking_with(uuid) to anon, authenticated, service_role;

revoke all on function public.get_my_profile() from public, anon;
revoke all on function public.update_booking_status(uuid, text) from public, anon;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_resolve_complaint(uuid, text, text) from public, anon;
grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.update_booking_status(uuid, text) to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_resolve_complaint(uuid, text, text) to authenticated;

-- Service-role only (called by the Edge Function after Turnstile passes).
revoke all on function public.check_rate_limit(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.create_booking(uuid, uuid, integer, integer, timestamptz, text) from public, anon, authenticated;
revoke all on function public.submit_review(uuid, uuid, integer, text) from public, anon, authenticated;
revoke all on function public.submit_complaint(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, text, integer, integer) to service_role;
grant execute on function public.create_booking(uuid, uuid, integer, integer, timestamptz, text) to service_role;
grant execute on function public.submit_review(uuid, uuid, integer, text) to service_role;
grant execute on function public.submit_complaint(uuid, uuid, text, text) to service_role;

-- Internal trigger helpers are not callable by clients.
revoke all on function public.refresh_worker_rating(uuid) from public, anon, authenticated;
revoke all on function public.reviews_refresh_rating() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
