-- pgTAP baseline: proves the test runner and the extension work before any schema exists.
-- Every RLS policy gets its own per-role, per-sector tests from M2 (brief §16).
begin;

create extension if not exists pgtap with schema extensions;

select plan(3);

select has_extension('pgtap', 'pgTAP is installed');
select has_schema('public', 'public schema exists');
select is(current_setting('TimeZone'), 'UTC', 'database clock runs in UTC; Lisbon is applied in queries');

select * from finish();

rollback;
