-- READ ONLY. Changes nothing. Returns the structure of your database and a few counts.
-- No names, phone numbers or emails are included.
-- Supabase -> SQL Editor -> paste all -> Run -> copy the single result cell.
select jsonb_pretty(jsonb_build_object(
  'columns', (select jsonb_agg(concat_ws(' ', table_name || '.' || column_name, data_type,
       case when is_nullable = 'NO' then 'not null' end, 'default ' || column_default) order by table_name, ordinal_position)
     from information_schema.columns where table_schema = 'public'),
  'constraints', (select jsonb_agg(conrelid::regclass::text || ': ' || pg_get_constraintdef(oid) order by conrelid::regclass::text)
     from pg_constraint where connamespace = 'public'::regnamespace),
  'indexes', (select jsonb_agg(indexdef order by indexname) from pg_indexes where schemaname = 'public'),
  'rls', (select jsonb_agg(relname || ': ' || case when relrowsecurity then 'on' else 'OFF' end order by relname)
     from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'),
  'policies', (select jsonb_agg(concat_ws(' | ', tablename, policyname, cmd, roles::text, 'using ' || qual, 'check ' || with_check) order by tablename, policyname)
     from pg_policies where schemaname = 'public'),
  'functions', (select jsonb_agg(concat_ws(' ', p.oid::regprocedure::text, 'returns ' || pg_get_function_result(p.oid),
       case when prosecdef then 'security definer' end,
       case when has_function_privilege('anon', p.oid, 'execute') then 'anon-can-run' end) order by proname)
     from pg_proc p where pronamespace = 'public'::regnamespace
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),
  'triggers', (select jsonb_agg(pg_get_triggerdef(t.oid)) from pg_trigger t
     join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace)),
  'booking_statuses', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.bookings group by status) s),
  'booking_services', (select jsonb_object_agg(service, n) from (select service, count(*) n from public.bookings group by service) s),
  'slots_with_more_than_one_live_booking', (select count(*) from (select 1 from public.bookings
     where status not in ('Rejected', 'Cancelled') group by appointment_date, appointment_time having count(*) > 1) d),
  'admins', (select jsonb_agg(x) from (select role, active, count(*) from public.admin_members group by 1, 2) x)
)) as database_structure;
