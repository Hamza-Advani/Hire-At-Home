-- supabase/tests/rls_checks.sql
--
-- Assertion script for the LIVE database (same checks as tests/db/rls.test.ts,
-- which runs automatically in CI against PGlite). Paste into the Supabase SQL
-- editor or run with psql. Everything runs inside one transaction that is
-- rolled back, so no test data is left behind. Any failed check raises an
-- exception naming it; success prints "ALL RLS CHECKS PASSED".

begin;

-- Test users (rolled back at the end).
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e1', 'rls-emp1@example.test', 'authenticated', 'authenticated', '{"role":"employer","full_name":"RLS Emp One"}'),
  ('00000000-0000-4000-8000-0000000000e2', 'rls-emp2@example.test', 'authenticated', 'authenticated', '{"role":"employer","full_name":"RLS Emp Two"}'),
  ('00000000-0000-4000-8000-0000000000f1', 'rls-wrk1@example.test', 'authenticated', 'authenticated', '{"role":"worker","full_name":"RLS Worker One"}'),
  ('00000000-0000-4000-8000-0000000000f2', 'rls-wrk2@example.test', 'authenticated', 'authenticated', '{"role":"worker","full_name":"RLS Worker Two"}');

update public.profiles set phone = '0300-0000001' where id = '00000000-0000-4000-8000-0000000000f1';
update public.profiles set phone = '0300-0000002' where id = '00000000-0000-4000-8000-0000000000f2';

insert into public.bookings (id, employer_id, worker_id, scheduled_for) values
  ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f1', now() + interval '1 day'),
  ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000f2', now() + interval '1 day');

-- 1. An employer cannot read another employer's booking.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.bookings where id = '00000000-0000-4000-8000-00000000b002') then
    raise exception 'CHECK 1 FAILED: employer can read another employer''s booking';
  end if;
  if not exists (select 1 from public.bookings where id = '00000000-0000-4000-8000-00000000b001') then
    raise exception 'CHECK 1 FAILED: employer cannot read own booking';
  end if;
end $$;

-- 2. A worker cannot read another worker's phone.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
do $$
begin
  begin
    perform phone from public.profiles where id = '00000000-0000-4000-8000-0000000000f2';
    raise exception 'CHECK 2 FAILED: worker could select another worker''s phone';
  exception when insufficient_privilege then
    null; -- expected
  end;
  if public.booking_contact_phone('00000000-0000-4000-8000-00000000b002') is not null then
    raise exception 'CHECK 2 FAILED: booking_contact_phone leaked a phone to a worker';
  end if;
end $$;

-- 3. A non-admin cannot insert areas.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.areas (name, zone, lat, lng) values ('RLS Fake Area', 'Malir', 24.9, 67.1);
    raise exception 'CHECK 3 FAILED: non-admin inserted an area';
  exception when insufficient_privilege then
    null; -- expected (RLS violation is SQLSTATE 42501)
  end;
end $$;

do $$ begin raise notice 'ALL RLS CHECKS PASSED'; end $$;

rollback;
