-- Proves one account can never reach another's data. Runs in a transaction and rolls back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f tests/security.sql
begin;
set local client_min_messages = notice;
-- Relax the single-owner rule inside this transaction only, so the test can have two accounts
create temp table original as select pg_get_functiondef('public.enforce_single_owner()'::regprocedure) as def;
create or replace function public.enforce_single_owner() returns trigger language plpgsql as 'begin return new; end';
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local', 'authenticated', 'authenticated');
do $$ begin execute (select def from original); end $$;

create function pg_temp.act_as(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true) $$;
create function pg_temp.must_fail(label text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok   % (%)', label, sqlerrm; return; end;
  raise exception 'FAILED: % was allowed', label;
end $$;
create function pg_temp.must_be(label text, stmt text, expected text) returns void language plpgsql as $$
declare got text;
begin
  execute stmt into got;
  if got is distinct from expected then raise exception 'FAILED: % expected %, got %', label, expected, got; end if;
  raise notice 'ok   %', label;
end $$;

-- Account A creates one of everything
select pg_temp.act_as('00000000-0000-4000-8000-00000000000a');
set local role authenticated;
insert into properties (id, title, category, transaction_type, area, state, asking_price, full_address) values
  ('10000000-0000-4000-8000-000000000001', 'A condo', 'Condominium', 'For Sale', 'Cheras', 'Kuala Lumpur', 500000, '1 Jalan Test Satu Cheras');
insert into leads (id, full_name, phone, category) values ('20000000-0000-4000-8000-000000000001', 'A lead', '012-345 6789', 'Buyer');
insert into lead_notes (lead_id, body) values ('20000000-0000-4000-8000-000000000001', 'private');
insert into follow_up_tasks (lead_id, title, due_at) values ('20000000-0000-4000-8000-000000000001', 'call', now() - interval '2 days');
insert into calendar_events (title, event_type, starts_at, ends_at) values ('viewing', 'Buyer Viewing', now(), now() + interval '1 hour');
insert into property_lead_relationships (property_id, lead_id) values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001');
insert into property_images (property_id, storage_path) values ('10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-000000000001/x.jpg');

-- Business rules
select pg_temp.must_be('overdue is derived', 'select effective_status from follow_up_tasks_view limit 1', 'Overdue');
select pg_temp.must_be('lead flagged for follow-up', 'select needs_follow_up::text from leads_view limit 1', 'true');
select pg_temp.must_be('timeline has 4 automatic entries', 'select count(*)::text from lead_activities', '4');
select pg_temp.must_fail('same phone in another format', $$insert into leads (full_name, phone, category) values ('Twin', '+60 12 345 6789', 'Buyer')$$);
select pg_temp.must_fail('sale without price', $$insert into properties (title, category, transaction_type, area, state) values ('No price', 'Flat', 'For Sale', 'x', 'Selangor')$$);
select pg_temp.must_be('duplicate address found', $$select reason from find_duplicate_properties('other', 'Flat', 'x', '1, JALAN TEST SATU, Cheras')$$, 'Same address');
update properties set expiry_date = date_added, date_added = date_added;
update properties set date_added = date_added - 10, expiry_date = expiry_date - 5;
select pg_temp.must_be('expiry is derived', 'select effective_status || effective_listing_status from properties_view', 'ExpiredExpired');
update properties set code = 'HACK', user_id = '00000000-0000-4000-8000-00000000000b';
select pg_temp.must_be('code and owner cannot be changed', $$select (code <> 'HACK')::text from properties$$, 'true');

-- Master List
insert into master_listings (id, title, category, transaction_type, area, state, asking_price, agent_phone, coa_status, description)
  values ('30000000-0000-4000-8000-000000000001', 'Condo Wangsa Maju', 'Condominium', 'For Sale', 'Wangsa Maju', 'Kuala Lumpur', 500000, '0123456789', 'COA Allowed', 'near lrt');
insert into master_notes (listing_id, body) values ('30000000-0000-4000-8000-000000000001', 'private');
insert into saved_searches (name, query) values ('mine', 'q=cheras');
insert into search_aliases (alias, meaning) values ('rh', 'Residensi Harmoni');
select pg_temp.must_be('own property is mirrored', $$select count(*)::text from master_listings where property_id = '10000000-0000-4000-8000-000000000001' and kind = 'Own'$$, '1');
select pg_temp.must_be('co-agency does not grant advertising', $$select ad_permission from master_listings where coa_status = 'COA Allowed'$$, 'Unknown');
update master_listings set asking_price = 450000, availability = 'Available' where id = '30000000-0000-4000-8000-000000000001';
select pg_temp.must_be('price history kept', $$select original_price::int || '>' || previous_price::int || '>' || asking_price::int || ' ' || (select count(*) from master_price_history where listing_id = m.id) from master_listings m where id = '30000000-0000-4000-8000-000000000001'$$, '500000>500000>450000 2');
select pg_temp.must_be('verification is dated', $$select (verified_at is not null)::text from master_listings where id = '30000000-0000-4000-8000-000000000001'$$, 'true');
select pg_temp.must_be('search finds by place and price', $$select search_master('{"terms":[["wangsa maju","wm"]],"price_max":460000,"txn":"For Sale"}') ->> 'total'$$, '1');
select pg_temp.must_be('search ignores what does not fit', $$select search_master('{"terms":[["wangsa maju"]],"price_max":400000,"txn":"For Sale"}') ->> 'total'$$, '0');
select pg_temp.must_be('close spelling', $$select (search_master('{"terms":[["wangsa majoo"]]}') ->> 'total') || (search_master('{"terms":[["wangsa majoo"]]}') ->> 'fuzzy')$$, '1true');
select pg_temp.must_be('search text is never run as SQL', $$select search_master('{"terms":[["'' or 1=1 --"]],"sort":"id; drop table leads"}') ->> 'total'$$, '0');

-- Account B sees and changes nothing
select pg_temp.act_as('00000000-0000-4000-8000-00000000000b');
do $$
declare t text; n int;
begin
  foreach t in array array['properties','property_images','leads','lead_notes','lead_activities','follow_up_tasks',
    'calendar_events','property_lead_relationships',
    'master_listings','master_price_history','master_availability_history','master_notes','saved_searches','search_aliases','properties_view','leads_view','follow_up_tasks_view'] loop
    execute format('select count(*) from %I', t) into n;
    if n <> 0 then raise exception 'FAILED: B reads % rows of %', n, t; end if;
    if t not like '%_view' then
      execute format('delete from %I', t); get diagnostics n = row_count;
      if n <> 0 then raise exception 'FAILED: B deleted from %', t; end if;
    end if;
    raise notice 'ok   B cannot read or delete %', t;
  end loop;
end $$;
select pg_temp.must_be('B sees only own profile', 'select count(*)::text from users', '1');
select pg_temp.must_be('B dashboard is empty', $$select dashboard_stats() -> 'properties' ->> 'total'$$, '0');
select pg_temp.must_be('B search finds nothing of A', $$select search_master('{}') ->> 'total'$$, '0');
select pg_temp.must_be('B close-spelling search finds nothing of A', $$select search_master('{"terms":[["wangsa majoo"]]}') ->> 'total'$$, '0');
select pg_temp.must_be('B master figures are empty', $$select master_stats() ->> 'total'$$, '0');
select pg_temp.must_be('B filter lists are empty', $$select (master_filter_options()::text like '%Wangsa%')::text$$, 'false');
select pg_temp.must_fail('B adds a note to A''s listing', $$insert into master_notes (listing_id, body) values ('30000000-0000-4000-8000-000000000001', 'x')$$);
select pg_temp.must_fail('B adds a listing as A', $$insert into master_listings (user_id, title, transaction_type) values ('00000000-0000-4000-8000-00000000000a', 'xxx', 'For Sale')$$);
select pg_temp.must_fail('B calls the spelling helper directly', $$select correct_terms('00000000-0000-4000-8000-00000000000a', '[["x"]]')$$);
select pg_temp.must_fail('B inserts as A', $$insert into leads (user_id, full_name, phone, category) values ('00000000-0000-4000-8000-00000000000a', 'x y', '0111111111', 'Buyer')$$);
select pg_temp.must_fail('B attaches a note to A''s lead', $$insert into lead_notes (lead_id, body) values ('20000000-0000-4000-8000-000000000001', 'x')$$);
select pg_temp.must_fail('B links A''s property', $$insert into follow_up_tasks (title, due_at, property_id) values ('xx', now(), '10000000-0000-4000-8000-000000000001')$$);
select pg_temp.must_fail('B uploads into A''s folder', $$insert into storage.objects (bucket_id, name) values ('property-images', '00000000-0000-4000-8000-00000000000a/p/x.jpg')$$);
select pg_temp.must_fail('B edits profile id', $$update users set id = gen_random_uuid()$$);

-- Signed-out visitors
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.must_fail('anon reads leads', 'select * from leads');
select pg_temp.must_fail('anon reads properties_view', 'select * from properties_view');
select pg_temp.must_fail('anon searches', $$select search_master('{}')$$);
select pg_temp.must_fail('anon reads master listings', 'select * from master_listings');
select pg_temp.must_fail('anon runs reports', 'select report_data()');
reset role;
select pg_temp.must_fail('second account registration', $$insert into auth.users (id, email) values (gen_random_uuid(), 'c@test.local')$$);
rollback;
