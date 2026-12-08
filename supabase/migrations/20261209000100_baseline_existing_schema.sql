-- 20261209000100_baseline_existing_schema.sql
--
-- Baseline for the schema that already exists in the live project
-- (profiles, worker_profiles, bookings, reviews, RLS on all four, and
-- booking_contact_phone). The live schema was not readable from this machine
-- (Supabase CLI not logged in), so this file reconstructs it defensively:
-- every statement is IF NOT EXISTS, so running it against the live database
-- leaves existing objects untouched. Owner: run `supabase db pull` and compare
-- (see REPORT.md, manual steps).

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  role        text not null default 'employer'
              check (role in ('employer', 'worker', 'admin')),
  phone       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.worker_profiles (
  id            uuid primary key references public.profiles (id) on delete cascade,
  headline      text,
  service       text,
  hourly_rate   integer,
  city          text not null default 'Karachi',
  zone          text,
  area          text,
  is_available  boolean not null default true,
  rating_avg    numeric(3, 2) not null default 0,
  rating_count  integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.bookings (
  id             uuid primary key default gen_random_uuid(),
  employer_id    uuid not null references public.profiles (id) on delete cascade,
  worker_id      uuid not null references public.worker_profiles (id) on delete cascade,
  status         text not null default 'requested'
                 check (status in ('requested', 'accepted', 'declined', 'completed', 'cancelled')),
  scheduled_for  timestamptz,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references public.bookings (id) on delete cascade,
  reviewer_id  uuid not null references public.profiles (id) on delete cascade,
  reviewee_id  uuid not null references public.profiles (id) on delete cascade,
  rating       smallint not null check (rating between 1 and 5),
  comment      text,
  created_at   timestamptz not null default now()
);

alter table public.profiles        enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.bookings        enable row level security;
alter table public.reviews         enable row level security;

-- booking_contact_phone(p_booking): the worker's phone, returned only to the
-- employer of that booking and only once the booking is accepted. Created
-- only when missing so the live definition is never overwritten.
do $baseline$
begin
  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'booking_contact_phone'
  ) then
    execute $fn$
      create function public.booking_contact_phone(p_booking uuid)
      returns text
      language sql
      stable
      security definer
      set search_path = public
      as $body$
        select pr.phone
        from public.bookings b
        join public.profiles pr on pr.id = b.worker_id
        where b.id = p_booking
          and b.employer_id = auth.uid()
          and b.status = 'accepted'
      $body$
    $fn$;
  end if;
end
$baseline$;

revoke all on function public.booking_contact_phone(uuid) from public, anon;
grant execute on function public.booking_contact_phone(uuid) to authenticated;
