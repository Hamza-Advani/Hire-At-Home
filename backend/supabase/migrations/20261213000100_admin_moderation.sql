-- 20261213000100_admin_moderation.sql
--
-- Admin console backend: account suspension, review moderation, a reports
-- queue with readable IDs, user-submitted review reports, dashboard stats and
-- an append-only activity log.
--
-- Rules:
--   * Every admin action goes through a security-definer function that checks
--     is_admin() and writes one row to audit_logs. Clients cannot write to
--     audit_logs at all (no grants), so the log cannot be forged or edited.
--   * Suspended accounts cannot book, accept or review, and suspended workers
--     disappear from public search.
--   * Hidden reviews are not public and do not count toward ratings.
-- Reversible: see the "Down" notes at the end of this file.

------------------------------------------------------------------------------
-- Schema
------------------------------------------------------------------------------

alter table public.profiles
  add column if not exists status text not null default 'active',
  add column if not exists status_reason text;

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_status_valid') then
    alter table public.profiles add constraint profiles_status_valid
      check (status in ('active', 'suspended'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_status_reason_len') then
    alter table public.profiles add constraint profiles_status_reason_len
      check (status_reason is null or char_length(status_reason) <= 500);
  end if;
end
$c$;

-- Status is readable (the UI shows "suspended"), the reason is admin-only.
grant select (status) on public.profiles to anon, authenticated;

alter table public.reviews
  add column if not exists status text not null default 'published',
  add column if not exists moderated_at timestamptz;

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_status_valid') then
    alter table public.reviews add constraint reviews_status_valid
      check (status in ('published', 'hidden'));
  end if;
end
$c$;

-- Reports queue: complaints gain a target (what is being reported), a
-- readable number (shown as R-123) and an "in review" state.
alter table public.complaints
  add column if not exists ref_no bigint generated always as identity,
  add column if not exists target_type text,
  add column if not exists target_id uuid;

alter table public.complaints drop constraint if exists complaints_status_check;
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'complaints_status_valid') then
    alter table public.complaints add constraint complaints_status_valid
      check (status in ('open', 'in_review', 'resolved'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'complaints_target_valid') then
    alter table public.complaints add constraint complaints_target_valid
      check ((target_type is null and target_id is null)
          or (target_type in ('review', 'user', 'booking') and target_id is not null));
  end if;
end
$c$;
create unique index if not exists complaints_ref_no_idx on public.complaints (ref_no);
create index if not exists complaints_target_idx on public.complaints (target_type, target_id);

-- Append-only admin activity log.
create table if not exists public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null check (char_length(action) between 2 and 40),
  target_type  text not null check (target_type in ('user', 'review', 'report', 'booking', 'area', 'service')),
  target_id    text not null check (char_length(target_id) between 1 and 64),
  reason       text check (reason is null or char_length(reason) <= 500),
  created_at   timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_target_idx  on public.audit_logs (target_type, target_id);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;
drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated
  using (public.is_admin());

------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------

create or replace function public.is_active_user(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = p_user and status = 'active');
$$;

-- Internal: write one audit row. Not callable by clients.
create or replace function public.log_admin_action(
  p_action text, p_target_type text, p_target_id text, p_reason text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.audit_logs (actor_id, action, target_type, target_id, reason)
  values (auth.uid(), p_action, p_target_type, p_target_id, nullif(trim(p_reason), ''));
$$;

create or replace function public.require_admin_reason(p_reason text)
returns void
language plpgsql
immutable
as $$
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Please give a short reason (at least 3 characters).' using errcode = '22023';
  end if;
  if char_length(p_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer.' using errcode = '22023';
  end if;
end;
$$;

------------------------------------------------------------------------------
-- Ratings count published reviews only
------------------------------------------------------------------------------

create or replace function public.refresh_worker_rating(p_worker uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.worker_profiles wp
  set rating_avg   = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r
                               where r.reviewee_id = p_worker and r.status = 'published'), 0),
      rating_count = (select count(*) from public.reviews r
                      where r.reviewee_id = p_worker and r.status = 'published')
  where wp.id = p_worker;
$$;

------------------------------------------------------------------------------
-- Policies that change because of suspension and moderation
------------------------------------------------------------------------------

-- Suspended workers drop out of the public directory (still visible to
-- themselves, admins and people they share a booking with).
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to anon, authenticated
  using (
    (role = 'worker' and status = 'active')
    or id = auth.uid()
    or public.is_admin()
    or public.shares_booking_with(id)
  );

drop policy if exists worker_profiles_select on public.worker_profiles;
create policy worker_profiles_select on public.worker_profiles
  for select to anon, authenticated
  using (
    public.is_active_user(id)
    or id = auth.uid()
    or public.is_admin()
    or public.shares_booking_with(id)
  );

drop policy if exists reviews_select_public on public.reviews;
create policy reviews_select_public on public.reviews
  for select to anon, authenticated
  using (
    status = 'published'
    or reviewer_id = auth.uid()
    or reviewee_id = auth.uid()
    or public.is_admin()
  );

------------------------------------------------------------------------------
-- Business functions: block suspended accounts
------------------------------------------------------------------------------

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
  if not public.is_active_user(v_uid) then
    raise exception 'Your account is suspended. Please contact support.' using errcode = '42501';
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
  if public.is_admin() and v_b.employer_id <> v_uid and v_b.worker_id <> v_uid then
    perform public.log_admin_action('booking_' || p_status, 'booking', p_booking::text, null);
  end if;
  return p_status;
end;
$$;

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
  if not public.is_active_user(p_employer) then
    raise exception 'Your account is suspended. Please contact support.' using errcode = '42501';
  end if;
  if p_employer = p_worker then
    raise exception 'You cannot book yourself.' using errcode = '22023';
  end if;
  if not public.is_active_user(p_worker)
     or not exists (select 1 from public.worker_profiles where id = p_worker and is_available) then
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
  if not public.is_active_user(p_reviewer) then
    raise exception 'Your account is suspended. Please contact support.' using errcode = '42501';
  end if;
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

------------------------------------------------------------------------------
-- Users report a review (signed in, rate-limited, no Turnstile needed)
------------------------------------------------------------------------------

create or replace function public.report_review(p_review uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Please sign in first.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.reviews where id = p_review and status = 'published') then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 then
    raise exception 'Please describe the problem in 10 to 2000 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.complaints
    where reporter_id = v_uid and target_type = 'review' and target_id = p_review and status <> 'resolved'
  ) then
    raise exception 'You have already reported this review.' using errcode = '23505';
  end if;
  if not public.check_rate_limit(v_uid::text, 'complaint', 5, 3600) then
    raise exception 'Too many reports. Please try again in an hour.' using errcode = '54000';
  end if;

  insert into public.complaints (reporter_id, subject, message, target_type, target_id)
  values (v_uid, 'Review reported', trim(p_reason), 'review', p_review)
  returning id into v_id;
  return v_id;
end;
$$;

------------------------------------------------------------------------------
-- Admin functions (all check is_admin() and write to audit_logs)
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
  perform public.log_admin_action('set_role_' || p_role, 'user', p_user::text, null);
end;
$$;

create or replace function public.admin_set_user_status(p_user uuid, p_status text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'Unknown account status.' using errcode = '22023';
  end if;
  perform public.require_admin_reason(p_reason);
  if p_user = auth.uid() then
    raise exception 'You cannot change your own account status.' using errcode = '22023';
  end if;
  if p_status = 'suspended' and exists (select 1 from public.profiles where id = p_user and role = 'admin') then
    raise exception 'Remove the admin role before suspending this account.' using errcode = '22023';
  end if;

  update public.profiles
  set status = p_status,
      status_reason = case when p_status = 'suspended' then trim(p_reason) else null end
  where id = p_user;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if p_status = 'suspended' then
    update public.worker_profiles set is_available = false where id = p_user;
  end if;
  perform public.log_admin_action(case when p_status = 'suspended' then 'suspend' else 'reactivate' end,
                                  'user', p_user::text, p_reason);
end;
$$;

create or replace function public.admin_warn_user(p_user uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  perform public.require_admin_reason(p_reason);
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  perform public.log_admin_action('warn', 'user', p_user::text, p_reason);
end;
$$;

create or replace function public.admin_moderate_review(p_review uuid, p_action text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if p_action not in ('approve', 'hide') then
    raise exception 'Unknown moderation action.' using errcode = '22023';
  end if;
  perform public.require_admin_reason(p_reason);

  update public.reviews
  set status = case when p_action = 'hide' then 'hidden' else 'published' end,
      moderated_at = now()
  where id = p_review;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  perform public.log_admin_action('review_' || p_action, 'review', p_review::text, p_reason);
end;
$$;

-- Same signature as before; now supports "in_review" and is logged.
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
  if p_status not in ('open', 'in_review', 'resolved') then
    raise exception 'Unknown report status.' using errcode = '22023';
  end if;
  update public.complaints
  set status = p_status,
      admin_note = nullif(trim(p_note), ''),
      resolved_at = case when p_status = 'resolved' then now() else null end
  where id = p_id;
  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;
  perform public.log_admin_action('report_' || p_status, 'report', p_id::text, p_note);
end;
$$;

-- Return type changes (adds status and counts), so drop first.
drop function if exists public.admin_list_users();
create function public.admin_list_users()
returns table (
  id uuid, email text, full_name text, role text, status text, status_reason text,
  created_at timestamptz, bookings_count bigint, reports_against bigint
)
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
    select p.id, u.email::text, p.full_name, p.role, p.status, p.status_reason, p.created_at,
           (select count(*) from public.bookings b where b.employer_id = p.id or b.worker_id = p.id),
           (select count(*) from public.complaints c where c.target_type = 'user' and c.target_id = p.id)
    from public.profiles p
    left join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;

-- Dashboard numbers, computed from real rows only.
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'users_total',        (select count(*) from public.profiles),
    'employers',          (select count(*) from public.profiles where role = 'employer'),
    'workers',            (select count(*) from public.profiles where role = 'worker'),
    'suspended',          (select count(*) from public.profiles where status = 'suspended'),
    'new_users_today',    (select count(*) from public.profiles where created_at >= date_trunc('day', now())),
    'bookings_total',     (select count(*) from public.bookings),
    'bookings_requested', (select count(*) from public.bookings where status = 'requested'),
    'bookings_completed', (select count(*) from public.bookings where status = 'completed'),
    'bookings_this_week', (select count(*) from public.bookings where created_at >= now() - interval '7 days'),
    'open_reports',       (select count(*) from public.complaints where status <> 'resolved'),
    'reviews_to_moderate',(select count(distinct target_id) from public.complaints
                           where target_type = 'review' and status <> 'resolved'),
    'reports_over_48h',   (select count(*) from public.complaints
                           where status <> 'resolved' and created_at < now() - interval '48 hours'),
    'hidden_reviews',     (select count(*) from public.reviews where status = 'hidden'),
    'bookings_per_day',   (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', n) order by d), '[]'::jsonb)
                           from (select gs as d,
                                        (select count(*) from public.bookings b
                                         where b.created_at >= gs and b.created_at < gs + interval '1 day') as n
                                 from generate_series(date_trunc('day', now()) - interval '13 days',
                                                      date_trunc('day', now()), interval '1 day') gs) t)
  ) into v;
  return v;
end;
$$;

------------------------------------------------------------------------------
-- Function privileges
------------------------------------------------------------------------------

revoke all on function public.is_active_user(uuid) from public;
grant execute on function public.is_active_user(uuid) to anon, authenticated, service_role;

revoke all on function public.log_admin_action(text, text, text, text) from public, anon, authenticated;
revoke all on function public.require_admin_reason(text) from public, anon;
grant execute on function public.require_admin_reason(text) to authenticated, service_role;

revoke all on function public.report_review(uuid, text) from public, anon;
grant execute on function public.report_review(uuid, text) to authenticated;

revoke all on function public.admin_set_user_status(uuid, text, text) from public, anon;
revoke all on function public.admin_warn_user(uuid, text) from public, anon;
revoke all on function public.admin_moderate_review(uuid, text, text) from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_set_user_status(uuid, text, text) to authenticated;
grant execute on function public.admin_warn_user(uuid, text) to authenticated;
grant execute on function public.admin_moderate_review(uuid, text, text) to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_stats() to authenticated;

-- Down (manual, if ever needed):
--   drop function admin_stats, admin_moderate_review, admin_warn_user,
--     admin_set_user_status, report_review, require_admin_reason,
--     log_admin_action, is_active_user; drop table audit_logs;
--   re-run 20261209000400 for the previous policies and functions;
--   alter table complaints drop column target_type, target_id, ref_no;
--   alter table reviews drop column status, moderated_at;
--   alter table profiles drop column status, status_reason.
