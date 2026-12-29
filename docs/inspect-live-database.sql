-- READ ONLY: one SELECT. Returns the structure of your database and a few counts.
-- It reads no customer names, phone numbers, passwords, notes or service text.
-- Anything that looks like an email address in a rule or default is hidden.
-- Supabase -> SQL Editor -> paste all -> Run -> copy the single result cell.
select regexp_replace(jsonb_pretty(jsonb_build_object(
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
  'views', (select jsonb_agg(viewname order by viewname) from pg_views where schemaname = 'public'),
  'extensions', (select jsonb_agg(extname || ' ' || extversion order by extname) from pg_extension),
  'table_grants', (select jsonb_agg(g order by g) from (select table_name || ' | ' || grantee || ' | ' || string_agg(privilege_type, ',' order by privilege_type) as g
     from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated') group by table_name, grantee) x),
  -- Only projects that used the Supabase CLI have this history. SQL run by hand in the editor is not recorded.
  'migrations', case when to_regclass('supabase_migrations.schema_migrations') is null then to_jsonb('no migration history table'::text)
     else to_jsonb(query_to_xml('select version from supabase_migrations.schema_migrations order by version', false, false, '')::text) end,
  'booking_statuses', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.bookings group by status) s),
  'slots_with_more_than_one_live_booking', (select count(*) from (select 1 from public.bookings
     where status not in ('Rejected', 'Cancelled') group by appointment_date, appointment_time having count(*) > 1) d),
  'admins', (select jsonb_agg(x) from (select role, active, count(*) from public.admin_members group by 1, 2) x)
)), '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}', '[email hidden]', 'g') as database_structure;
