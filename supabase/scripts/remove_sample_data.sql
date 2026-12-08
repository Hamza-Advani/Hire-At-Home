-- supabase/scripts/remove_sample_data.sql
--
-- Run ONCE before real users join (Supabase SQL editor). Deletes every row
-- created by scripts/seed.ts: sample workers (is_sample = true), the sample
-- employer accounts, their bookings and reviews. Reference data (areas,
-- services) and real accounts are not touched.

begin;

-- Sample accounts are tagged in auth metadata by the seed script.
create temporary table sample_users on commit drop as
  select id from auth.users where raw_user_meta_data ->> 'is_sample' = 'true';

delete from public.reviews  where is_sample or reviewer_id in (select id from sample_users);
delete from public.bookings where is_sample or employer_id in (select id from sample_users)
                                           or worker_id in (select id from sample_users);
delete from auth.users where id in (select id from sample_users);  -- cascades to profiles

select count(*) as remaining_sample_workers from public.worker_profiles where is_sample;

commit;
