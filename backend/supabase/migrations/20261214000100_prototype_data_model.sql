-- Prototype data model (docs/UIUX_Prototype.pdf, DEV_LOG decisions 27-29).
--
-- * Categories: the services table gains icon_key, is_active and sort_order;
--   the six old rows are renamed in place and eight more are added.
-- * Worker profiles: slug, experience, part/full time, skills, languages,
--   shift, admin-checked phone badge, admin "hide profile" flag.
-- * Bookings: duration in hours, and no two accepted bookings may overlap.
-- * Reviews: tags (direction-specific), household rating.
-- * Reports on worker profiles; sample-data visibility switch and removal.
-- * Admin edits to categories and areas are written to audit_logs.
--
-- Down (manual): drop the functions created here, drop the new columns,
-- restore create_booking/submit_review from 20261213000100.

------------------------------------------------------------------------------
-- Categories (services)
------------------------------------------------------------------------------

alter table public.services
  add column if not exists icon_key   text     not null default 'briefcase',
  add column if not exists is_active  boolean  not null default true,
  add column if not exists sort_order smallint not null default 100;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'services_icon_key_valid') then
    alter table public.services add constraint services_icon_key_valid
      check (icon_key ~ '^[a-z][a-z-]{1,29}$');
  end if;
end $$;

-- Rename the earlier six in place (ids and foreign keys stay the same).
-- Names are moved through a temporary value so the unique index never clashes.
update public.services set name = 'tmp-' || id, slug = 'tmp-' || id where id between 1 and 6;
update public.services as s set
  name = v.name, slug = v.slug, description = v.description, icon_key = v.icon, sort_order = v.ord
from (values
  (1, 'Maid',    'maid',    'House cleaning, laundry and everyday chores', 'broom',    1),
  (2, 'Driver',  'driver',  'Family, school-run and office drivers',        'car',      2),
  (3, 'Skilled', 'skilled', 'Handymen and general repair work',             'wrench',   5),
  (4, 'Cook',    'cook',    'Daily meals, desi cooking and event help',     'pot',      3),
  (5, 'Nanny',   'nanny',   'Child care and babysitting',                   'baby',     4),
  (6, 'Cleaner', 'cleaner', 'Deep cleaning for homes, shops and offices',   'sparkles', 6)
) as v(id, name, slug, description, icon, ord)
where s.id = v.id;

insert into public.services (id, name, slug, description, icon_key, sort_order) values
  (7,  'Gardener',      'gardener',      'Lawns, plants and rooftop gardens',           'leaf',      7),
  (8,  'Laundry',       'laundry',       'Washing, ironing and folding',                'shirt',     8),
  (9,  'Elder care',    'elder-care',    'Companionship and daily help for elders',     'heart',     9),
  (10, 'Electrician',   'electrician',   'Wiring, UPS, fans and fittings',              'bolt',      10),
  (11, 'Plumber',       'plumber',       'Leaks, taps, tanks and motors',               'droplet',   11),
  (12, 'Carpenter',     'carpenter',     'Furniture repair, doors and fittings',        'hammer',    12),
  (13, 'Painter',       'painter',       'Interior and exterior painting',              'brush',     13),
  (14, 'AC technician', 'ac-technician', 'Split AC servicing, gas refill and repair',   'snowflake', 14)
on conflict (id) do nothing;

select setval(pg_get_serial_sequence('public.services', 'id'),
              greatest((select max(id) from public.services), 1));

------------------------------------------------------------------------------
-- Worker profile fields
------------------------------------------------------------------------------

alter table public.worker_profiles
  add column if not exists slug             text,
  add column if not exists experience_years smallint not null default 0,
  add column if not exists employment_type  text     not null default 'part_time',
  add column if not exists skills           text[]   not null default '{}',
  add column if not exists languages        text[]   not null default '{}',
  add column if not exists shift            text,
  add column if not exists phone_verified   boolean  not null default false,
  add column if not exists is_hidden        boolean  not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_experience_range') then
    alter table public.worker_profiles add constraint worker_profiles_experience_range
      check (experience_years between 0 and 50);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_employment_type_valid') then
    alter table public.worker_profiles add constraint worker_profiles_employment_type_valid
      check (employment_type in ('part_time', 'full_time'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_skills_valid') then
    alter table public.worker_profiles add constraint worker_profiles_skills_valid
      check (cardinality(skills) <= 12 and char_length(array_to_string(skills, ',')) <= 400);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_languages_valid') then
    alter table public.worker_profiles add constraint worker_profiles_languages_valid
      check (cardinality(languages) <= 6 and char_length(array_to_string(languages, ',')) <= 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_shift_len') then
    alter table public.worker_profiles add constraint worker_profiles_shift_len
      check (shift is null or char_length(shift) <= 60);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_slug_valid') then
    alter table public.worker_profiles add constraint worker_profiles_slug_valid
      check (slug is null or (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60));
  end if;
end $$;

create unique index if not exists worker_profiles_slug_key on public.worker_profiles (slug);

-- Workers edit their own descriptive fields; badges, slug and hiding are admin-only.
grant update (experience_years, employment_type, skills, languages, shift)
  on public.worker_profiles to authenticated;

-- Slug from the name: first word plus last initial ("Rubina Bano" -> rubina-b),
-- with -2, -3 ... when taken. Never changes once set, so links keep working.
create or replace function public.make_worker_slug(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_parts text[];
  v_base text;
  v_slug text;
  v_n integer := 1;
begin
  select coalesce(full_name, '') into v_name from public.profiles where id = p_id;
  v_name := regexp_replace(lower(regexp_replace(v_name, '\(.*\)', '', 'g')), '[^a-z ]', '', 'g');
  v_parts := array_remove(string_to_array(trim(v_name), ' '), '');
  if cardinality(v_parts) = 0 then
    v_base := 'worker';
  elsif cardinality(v_parts) = 1 then
    v_base := left(v_parts[1], 30);
  else
    v_base := left(v_parts[1], 30) || '-' || left(v_parts[cardinality(v_parts)], 1);
  end if;
  v_slug := v_base;
  while exists (select 1 from public.worker_profiles where slug = v_slug and id <> p_id) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;
  return v_slug;
end;
$$;
revoke all on function public.make_worker_slug(uuid) from public, anon, authenticated;

create or replace function public.worker_profiles_set_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.slug is null then
    new.slug := public.make_worker_slug(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists worker_profiles_set_slug on public.worker_profiles;
create trigger worker_profiles_set_slug
  before insert on public.worker_profiles
  for each row execute function public.worker_profiles_set_slug();

-- Backfill existing rows one at a time so each sees the previous slugs.
do $$
declare r record;
begin
  for r in select id from public.worker_profiles where slug is null order by created_at, id loop
    update public.worker_profiles set slug = public.make_worker_slug(r.id) where id = r.id;
  end loop;
end $$;

------------------------------------------------------------------------------
-- Sample-data flag on profiles and the visibility switch
------------------------------------------------------------------------------

alter table public.profiles
  add column if not exists is_sample boolean not null default false;
-- Not client-updatable (no grant); readable so the UI can label sample people.
grant select (is_sample) on public.profiles to anon, authenticated;

create table if not exists public.app_settings (
  key        text primary key check (key ~ '^[a-z_]{2,40}$'),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select to anon, authenticated using (true);

insert into public.app_settings (key, value) values ('show_sample_data', 'true')
on conflict (key) do nothing;

create or replace function public.show_sample_data()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value)::text::boolean from public.app_settings where key = 'show_sample_data'), true);
$$;
grant execute on function public.show_sample_data() to anon, authenticated;

-- Public directory: active, not hidden by an admin, and sample rows only
-- while sample data is switched on. Owners, admins and booking parties still
-- see the row.
drop policy if exists worker_profiles_select on public.worker_profiles;
create policy worker_profiles_select on public.worker_profiles
  for select to anon, authenticated
  using (
    (public.is_active_user(id) and not is_hidden and (not is_sample or public.show_sample_data()))
    or id = auth.uid()
    or public.is_admin()
    or public.shares_booking_with(id)
  );

------------------------------------------------------------------------------
-- Bookings: duration and clash check
------------------------------------------------------------------------------

alter table public.bookings
  add column if not exists duration_hours smallint not null default 4;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_duration_range') then
    alter table public.bookings add constraint bookings_duration_range
      check (duration_hours between 1 and 12);
  end if;
end $$;

create index if not exists bookings_worker_time_idx on public.bookings (worker_id, scheduled_for);

-- Times a worker is already booked (accepted bookings only), so the booking
-- form can strike those slots out. Returns times only, never who booked.
create or replace function public.worker_busy_slots(p_worker uuid, p_from timestamptz, p_days integer)
returns table (starts_at timestamptz, duration_hours smallint)
language sql
stable
security definer
set search_path = public
as $$
  select b.scheduled_for, b.duration_hours
  from public.bookings b
  where b.worker_id = p_worker
    and b.status = 'accepted'
    and b.scheduled_for >= p_from
    and b.scheduled_for < p_from + make_interval(days => least(greatest(p_days, 1), 62))
  order by b.scheduled_for;
$$;
grant execute on function public.worker_busy_slots(uuid, timestamptz, integer) to anon, authenticated;

drop function if exists public.create_booking(uuid, uuid, integer, integer, timestamptz, text);
create or replace function public.create_booking(
  p_employer uuid,
  p_worker uuid,
  p_service_id integer,
  p_area_id integer,
  p_scheduled_for timestamptz,
  p_notes text,
  p_duration_hours integer default 4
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
    raise exception 'Only household accounts can request bookings.' using errcode = '42501';
  end if;
  if not public.is_active_user(p_employer) then
    raise exception 'Your account is suspended. Please contact support.' using errcode = '42501';
  end if;
  if p_employer = p_worker then
    raise exception 'You cannot book yourself.' using errcode = '22023';
  end if;
  if not public.is_active_user(p_worker)
     or not exists (select 1 from public.worker_profiles where id = p_worker and is_available and not is_hidden) then
    raise exception 'This worker is not taking bookings right now.' using errcode = '22023';
  end if;
  if p_scheduled_for is null
     or p_scheduled_for < now()
     or p_scheduled_for > now() + interval '90 days' then
    raise exception 'Choose a date and time within the next 90 days.' using errcode = '22023';
  end if;
  if p_duration_hours is null or p_duration_hours not between 1 and 12 then
    raise exception 'Duration must be between 1 and 12 hours.' using errcode = '22023';
  end if;
  if p_notes is not null and char_length(p_notes) > 500 then
    raise exception 'Notes must be 500 characters or fewer.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.bookings
    where worker_id = p_worker and status = 'accepted'
      and tstzrange(scheduled_for, scheduled_for + make_interval(hours => duration_hours))
          && tstzrange(p_scheduled_for, p_scheduled_for + make_interval(hours => p_duration_hours))
  ) then
    raise exception 'That time is already booked. Please pick another slot.' using errcode = '22023';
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

  insert into public.bookings (employer_id, worker_id, service_id, area_id, scheduled_for, notes, duration_hours)
  values (p_employer, p_worker, p_service_id, p_area_id, p_scheduled_for, nullif(trim(p_notes), ''), p_duration_hours)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.create_booking(uuid, uuid, integer, integer, timestamptz, text, integer)
  from public, anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, integer, integer, timestamptz, text, integer)
  to service_role;

------------------------------------------------------------------------------
-- Reviews: tags and household rating
------------------------------------------------------------------------------

alter table public.reviews
  add column if not exists tags text[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_tags_valid') then
    alter table public.reviews add constraint reviews_tags_valid
      check (cardinality(tags) <= 4 and tags <@ array[
        'Punctual', 'Careful', 'Clean work', 'Friendly',
        'Clear instructions', 'Respectful', 'On time', 'Safe home'
      ]::text[]);
  end if;
end $$;

drop function if exists public.submit_review(uuid, uuid, integer, text);
create or replace function public.submit_review(
  p_reviewer uuid, p_booking uuid, p_rating integer, p_comment text, p_tags text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
  v_reviewee uuid;
  v_allowed text[];
  v_tags text[] := coalesce(p_tags, '{}');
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
  -- Households pick from worker tags; workers pick from household tags.
  v_allowed := case when v_b.employer_id = p_reviewer
    then array['Punctual', 'Careful', 'Clean work', 'Friendly']
    else array['Clear instructions', 'Respectful', 'On time', 'Safe home'] end;
  if not (v_tags <@ v_allowed) or cardinality(v_tags) > 4 then
    raise exception 'Please choose tags from the list.' using errcode = '22023';
  end if;
  if exists (select 1 from public.reviews where booking_id = p_booking and reviewer_id = p_reviewer) then
    raise exception 'You have already reviewed this booking.' using errcode = '23505';
  end if;
  if not public.check_rate_limit(p_reviewer::text, 'review', 10, 3600) then
    raise exception 'Too many reviews. Please try again in an hour.' using errcode = '54000';
  end if;

  v_reviewee := case when v_b.employer_id = p_reviewer then v_b.worker_id else v_b.employer_id end;

  insert into public.reviews (booking_id, reviewer_id, reviewee_id, rating, comment, tags)
  values (p_booking, p_reviewer, v_reviewee, p_rating, nullif(trim(p_comment), ''),
          array(select distinct unnest(v_tags) order by 1))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_review(uuid, uuid, integer, text, text[]) from public, anon, authenticated;
grant execute on function public.submit_review(uuid, uuid, integer, text, text[]) to service_role;

-- Average rating a household received from workers. Visible to workers so
-- they can see how a household treats its staff before accepting.
create or replace function public.household_rating(p_employer uuid)
returns table (rating_avg numeric, rating_count integer)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(round(avg(r.rating)::numeric, 2), 0), count(*)::integer
  from public.reviews r
  join public.profiles p on p.id = r.reviewee_id and p.role = 'employer'
  where r.reviewee_id = p_employer and r.status = 'published';
$$;
grant execute on function public.household_rating(uuid) to authenticated;

-- Trust signals per worker, computed from real bookings and reviews:
-- distinct employers with a completed booking, jobs done, tag counts and the
-- star breakdown. Nothing here can be typed in by anyone.
create or replace function public.worker_trust(p_worker uuid default null)
returns table (
  worker_id uuid,
  employers_confirmed integer,
  jobs_done integer,
  tag_counts jsonb,
  rating_breakdown jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select w.id,
    (select count(distinct b.employer_id)::integer from public.bookings b
      where b.worker_id = w.id and b.status = 'completed'),
    (select count(*)::integer from public.bookings b
      where b.worker_id = w.id and b.status = 'completed'),
    coalesce((select jsonb_object_agg(t.tag, t.n) from (
      select unnest(r.tags) as tag, count(*) as n from public.reviews r
      where r.reviewee_id = w.id and r.status = 'published' group by 1) t), '{}'::jsonb),
    coalesce((select jsonb_object_agg(s.rating::text, s.n) from (
      select r.rating, count(*) as n from public.reviews r
      where r.reviewee_id = w.id and r.status = 'published' group by 1) s), '{}'::jsonb)
  from public.worker_profiles w
  where (p_worker is null or w.id = p_worker)
    and ((public.is_active_user(w.id) and not w.is_hidden and (not w.is_sample or public.show_sample_data()))
         or w.id = auth.uid() or public.is_admin());
$$;
grant execute on function public.worker_trust(uuid) to anon, authenticated;

------------------------------------------------------------------------------
-- Reports on worker profiles
------------------------------------------------------------------------------

alter table public.complaints drop constraint if exists complaints_target_valid;
alter table public.complaints add constraint complaints_target_valid
  check ((target_type is null and target_id is null)
      or (target_type in ('review', 'user', 'booking', 'worker') and target_id is not null));

-- Reports get their own rate-limit bucket (10 per hour).
alter table public.rate_limit_events drop constraint if exists rate_limit_events_action_check;
alter table public.rate_limit_events add constraint rate_limit_events_action_check
  check (action in ('otp', 'booking', 'complaint', 'review', 'report'));

create or replace function public.report_worker(p_worker uuid, p_reason text)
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
  if not exists (select 1 from public.worker_profiles where id = p_worker) or v_uid = p_worker then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;
  if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 then
    raise exception 'Please describe the problem in 10 to 2000 characters.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.complaints
    where reporter_id = v_uid and target_type = 'worker' and target_id = p_worker and status <> 'resolved'
  ) then
    raise exception 'You have already reported this profile.' using errcode = '23505';
  end if;
  if not public.check_rate_limit(v_uid::text, 'report', 10, 3600) then
    raise exception 'Too many reports. Please try again in an hour.' using errcode = '54000';
  end if;

  insert into public.complaints (reporter_id, subject, message, target_type, target_id)
  values (v_uid, 'Profile reported', trim(p_reason), 'worker', p_worker)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.report_worker(uuid, text) from public, anon;
grant execute on function public.report_worker(uuid, text) to authenticated;

------------------------------------------------------------------------------
-- Admin: worker badges, categories and areas logging, sample data
------------------------------------------------------------------------------

alter table public.audit_logs drop constraint if exists audit_logs_target_type_check;
alter table public.audit_logs add constraint audit_logs_target_type_check
  check (target_type in ('user', 'review', 'report', 'booking', 'area', 'service', 'worker', 'settings'));

create or replace function public.admin_set_worker_flags(
  p_worker uuid, p_phone_verified boolean, p_hidden boolean, p_is_sample boolean, p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.worker_profiles;
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  perform public.require_admin_reason(p_reason);
  select * into v_old from public.worker_profiles where id = p_worker for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;
  update public.worker_profiles set
    phone_verified = coalesce(p_phone_verified, phone_verified),
    is_hidden      = coalesce(p_hidden, is_hidden),
    is_sample      = coalesce(p_is_sample, is_sample)
  where id = p_worker;
  if p_phone_verified is not null and p_phone_verified <> v_old.phone_verified then
    perform public.log_admin_action(
      case when p_phone_verified then 'worker_phone_verified' else 'worker_phone_unverified' end,
      'worker', p_worker::text, p_reason);
  end if;
  if p_hidden is not null and p_hidden <> v_old.is_hidden then
    perform public.log_admin_action(
      case when p_hidden then 'worker_hide' else 'worker_show' end, 'worker', p_worker::text, p_reason);
  end if;
  if p_is_sample is not null and p_is_sample <> v_old.is_sample then
    perform public.log_admin_action(
      case when p_is_sample then 'worker_mark_sample' else 'worker_unmark_sample' end,
      'worker', p_worker::text, p_reason);
  end if;
end;
$$;
revoke all on function public.admin_set_worker_flags(uuid, boolean, boolean, boolean, text) from public, anon;
grant execute on function public.admin_set_worker_flags(uuid, boolean, boolean, boolean, text) to authenticated;

-- Category and area edits go through table RLS (admin only); this trigger
-- records each change in the activity log.
create or replace function public.log_reference_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target text := case tg_table_name when 'services' then 'service' else 'area' end;
  v_id text;
  v_name text;
begin
  if tg_op = 'DELETE' then
    v_id := old.id::text; v_name := old.name;
  else
    v_id := new.id::text; v_name := new.name;
  end if;
  if auth.uid() is not null then
    insert into public.audit_logs (actor_id, action, target_type, target_id, reason)
    values (auth.uid(), v_target || '_' || lower(tg_op), v_target, v_id, v_name);
  end if;
  return null;
end;
$$;
revoke all on function public.log_reference_change() from public, anon, authenticated;

drop trigger if exists services_audit on public.services;
create trigger services_audit after insert or update or delete on public.services
  for each row execute function public.log_reference_change();
drop trigger if exists areas_audit on public.areas;
create trigger areas_audit after insert or update or delete on public.areas
  for each row execute function public.log_reference_change();

create or replace function public.admin_set_sample_visibility(p_show boolean, p_reason text)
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
  insert into public.app_settings (key, value, updated_at) values ('show_sample_data', to_jsonb(p_show), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.log_admin_action(
    case when p_show then 'sample_data_shown' else 'sample_data_hidden' end, 'settings', 'show_sample_data', p_reason);
end;
$$;
revoke all on function public.admin_set_sample_visibility(boolean, text) from public, anon;
grant execute on function public.admin_set_sample_visibility(boolean, text) to authenticated;

create or replace function public.admin_sample_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'show_sample_data', public.show_sample_data(),
    'sample_workers',   (select count(*) from public.worker_profiles where is_sample),
    'sample_people',    (select count(*) from public.profiles where is_sample),
    'sample_bookings',  (select count(*) from public.bookings where is_sample),
    'sample_reviews',   (select count(*) from public.reviews where is_sample)
  );
end;
$$;
revoke all on function public.admin_sample_stats() from public, anon;
grant execute on function public.admin_sample_stats() to authenticated;

-- Deletes every sample row. The caller must type the confirmation phrase.
-- Sample sign-in accounts (auth.users) need the service role, so the seed
-- script's --remove option deletes those; without a profile they can do nothing.
create or replace function public.admin_remove_sample_data(p_confirm text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reviews integer;
  v_bookings integer;
  v_workers integer;
  v_people integer;
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if p_confirm is distinct from 'REMOVE SAMPLE DATA' then
    raise exception 'Type REMOVE SAMPLE DATA to confirm.' using errcode = '22023';
  end if;
  perform public.require_admin_reason(p_reason);

  delete from public.reviews where is_sample;
  get diagnostics v_reviews = row_count;
  delete from public.bookings where is_sample;
  get diagnostics v_bookings = row_count;
  delete from public.worker_profiles where is_sample;
  get diagnostics v_workers = row_count;
  delete from public.profiles where is_sample and role <> 'admin';
  get diagnostics v_people = row_count;

  perform public.log_admin_action('sample_data_removed', 'settings', 'sample_data',
    p_reason || format(' (%s reviews, %s bookings, %s workers, %s people)', v_reviews, v_bookings, v_workers, v_people));
  return jsonb_build_object('reviews', v_reviews, 'bookings', v_bookings, 'workers', v_workers, 'people', v_people);
end;
$$;
revoke all on function public.admin_remove_sample_data(text, text) from public, anon;
grant execute on function public.admin_remove_sample_data(text, text) to authenticated;

------------------------------------------------------------------------------
-- Public reviews with a short reviewer name ("Sana A.")
------------------------------------------------------------------------------

-- Households' profiles are private, so the full name is never exposed. This
-- returns published reviews of one person with first name and last initial.
create or replace function public.public_reviews(p_reviewee uuid, p_limit integer default 50)
returns table (
  id uuid,
  booking_id uuid,
  reviewer_id uuid,
  reviewee_id uuid,
  reviewer_short_name text,
  rating smallint,
  comment text,
  tags text[],
  created_at timestamptz,
  is_sample boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.booking_id, r.reviewer_id, r.reviewee_id,
    nullif(trim(
      split_part(trim(regexp_replace(coalesce(p.full_name, ''), '\(.*\)', '', 'g')), ' ', 1) || ' ' ||
      coalesce(left(nullif(regexp_replace(trim(regexp_replace(coalesce(p.full_name, ''), '\(.*\)', '', 'g')), '^\S+\s*', ''), ''), 1) || '.', '')
    ), ''),
    r.rating, r.comment, r.tags, r.created_at, r.is_sample
  from public.reviews r
  left join public.profiles p on p.id = r.reviewer_id
  where r.reviewee_id = p_reviewee and r.status = 'published'
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
grant execute on function public.public_reviews(uuid, integer) to anon, authenticated;
