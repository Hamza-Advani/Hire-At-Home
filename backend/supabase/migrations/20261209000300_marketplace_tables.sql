-- 20261209000300_marketplace_tables.sql
--
-- New columns on the existing tables, the new marketplace tables, input
-- constraints and data triggers. Security (RLS, grants, RPCs) is in the next
-- migration.
--
-- CHECK constraints on pre-existing tables are added NOT VALID: they apply to
-- every new or changed row, but never fail the migration because of rows
-- written before this project existed.

------------------------------------------------------------------------------
-- Existing tables: new columns
------------------------------------------------------------------------------

alter table public.worker_profiles
  add column if not exists service_id integer references public.services (id) on delete set null,
  add column if not exists area_id    integer references public.areas (id) on delete set null,
  add column if not exists bio        text,
  add column if not exists is_sample  boolean not null default false;

alter table public.reviews
  add column if not exists is_sample boolean not null default false;

alter table public.bookings
  add column if not exists service_id integer references public.services (id) on delete set null,
  add column if not exists area_id    integer references public.areas (id) on delete set null,
  add column if not exists is_sample  boolean not null default false;

create index if not exists worker_profiles_service_idx on public.worker_profiles (service_id);
create index if not exists worker_profiles_area_idx    on public.worker_profiles (area_id);
create index if not exists bookings_employer_idx       on public.bookings (employer_id, created_at desc);
create index if not exists bookings_worker_idx         on public.bookings (worker_id, created_at desc);
create index if not exists reviews_reviewee_idx        on public.reviews (reviewee_id);

-- One review per booking per reviewer.
create unique index if not exists reviews_one_per_booking_reviewer
  on public.reviews (booking_id, reviewer_id);

------------------------------------------------------------------------------
-- Existing tables: input validation
------------------------------------------------------------------------------

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_full_name_len') then
    alter table public.profiles add constraint profiles_full_name_len
      check (full_name is null or char_length(full_name) between 2 and 80) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_phone_format') then
    -- Pakistani mobile: 03XX-XXXXXXX (dash optional).
    alter table public.profiles add constraint profiles_phone_format
      check (phone is null or phone ~ '^03[0-9]{2}-?[0-9]{7}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_headline_len') then
    alter table public.worker_profiles add constraint worker_profiles_headline_len
      check (headline is null or char_length(headline) between 5 and 120) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_bio_len') then
    alter table public.worker_profiles add constraint worker_profiles_bio_len
      check (bio is null or char_length(bio) <= 1000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_rate_range') then
    alter table public.worker_profiles add constraint worker_profiles_rate_range
      check (hourly_rate is null or hourly_rate between 100 and 10000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'worker_profiles_city_karachi') then
    alter table public.worker_profiles add constraint worker_profiles_city_karachi
      check (city = 'Karachi') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bookings_notes_len') then
    alter table public.bookings add constraint bookings_notes_len
      check (notes is null or char_length(notes) <= 500) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bookings_not_self') then
    alter table public.bookings add constraint bookings_not_self
      check (employer_id <> worker_id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviews_comment_len') then
    alter table public.reviews add constraint reviews_comment_len
      check (comment is null or char_length(comment) <= 1000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviews_not_self') then
    alter table public.reviews add constraint reviews_not_self
      check (reviewer_id <> reviewee_id) not valid;
  end if;
end
$constraints$;

------------------------------------------------------------------------------
-- New tables
------------------------------------------------------------------------------

-- Which services a worker offers in which areas (a worker can cover several).
create table if not exists public.service_areas (
  worker_id   uuid    not null references public.worker_profiles (id) on delete cascade,
  area_id     integer not null references public.areas (id) on delete cascade,
  service_id  integer not null references public.services (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (worker_id, area_id, service_id)
);
create index if not exists service_areas_area_service_idx
  on public.service_areas (area_id, service_id);

-- Weekly availability windows. day: 0 = Sunday ... 6 = Saturday.
create table if not exists public.availability (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null references public.worker_profiles (id) on delete cascade,
  day         smallint not null check (day between 0 and 6),
  start_time  time not null,
  end_time    time not null,
  created_at  timestamptz not null default now(),
  constraint availability_window_valid check (end_time > start_time),
  constraint availability_unique_window unique (worker_id, day, start_time)
);

-- Employer's saved workers, used for one-tap rehire.
create table if not exists public.favourites (
  employer_id  uuid not null references public.profiles (id) on delete cascade,
  worker_id    uuid not null references public.worker_profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (employer_id, worker_id),
  constraint favourites_not_self check (employer_id <> worker_id)
);
create index if not exists favourites_worker_idx on public.favourites (worker_id);

create table if not exists public.complaints (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references public.profiles (id) on delete cascade,
  booking_id   uuid references public.bookings (id) on delete set null,
  subject      text not null check (char_length(subject) between 3 and 120),
  message      text not null check (char_length(message) between 10 and 2000),
  status       text not null default 'open' check (status in ('open', 'resolved')),
  admin_note   text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index if not exists complaints_status_idx   on public.complaints (status, created_at desc);
create index if not exists complaints_reporter_idx on public.complaints (reporter_id);

-- Timestamps of rate-limited actions (OTP, bookings, complaints, reviews).
-- Only security-definer functions touch this table.
create table if not exists public.rate_limit_events (
  id          bigint generated always as identity primary key,
  bucket_key  text not null check (char_length(bucket_key) between 1 and 320),
  action      text not null check (action in ('otp', 'booking', 'complaint', 'review')),
  created_at  timestamptz not null default now()
);
create index if not exists rate_limit_events_lookup_idx
  on public.rate_limit_events (action, bucket_key, created_at desc);

------------------------------------------------------------------------------
-- Triggers
------------------------------------------------------------------------------

-- Keep bookings.updated_at current.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists bookings_touch_updated_at on public.bookings;
create trigger bookings_touch_updated_at
  before update on public.bookings
  for each row execute function public.touch_updated_at();

-- Recalculate a worker's rating whenever reviews about them change.
create or replace function public.refresh_worker_rating(p_worker uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.worker_profiles wp
  set rating_avg   = coalesce((select round(avg(r.rating)::numeric, 2)
                               from public.reviews r where r.reviewee_id = p_worker), 0),
      rating_count = (select count(*) from public.reviews r where r.reviewee_id = p_worker)
  where wp.id = p_worker;
$$;

create or replace function public.reviews_refresh_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_worker_rating(new.reviewee_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.refresh_worker_rating(old.reviewee_id);
  end if;
  return null;
end;
$$;

drop trigger if exists reviews_refresh_rating on public.reviews;
create trigger reviews_refresh_rating
  after insert or update or delete on public.reviews
  for each row execute function public.reviews_refresh_rating();

-- Create a profile for every new auth user. Role comes from sign-up metadata
-- but can only be employer or worker: admin is never self-assigned.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := coalesce(new.raw_user_meta_data ->> 'role', 'employer');
  v_name text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
begin
  if v_role not in ('employer', 'worker') then
    v_role := 'employer';
  end if;
  if v_name is not null and char_length(v_name) > 80 then
    v_name := left(v_name, 80);
  elsif v_name is not null and char_length(v_name) < 2 then
    v_name := null;  -- would fail profiles_full_name_len and block sign-up
  end if;

  insert into public.profiles (id, full_name, role)
  values (new.id, v_name, v_role)
  on conflict (id) do nothing;

  if v_role = 'worker' then
    insert into public.worker_profiles (id) values (new.id)
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists hah_on_auth_user_created on auth.users;
create trigger hah_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
