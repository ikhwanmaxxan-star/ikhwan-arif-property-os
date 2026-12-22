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

-- Imports
insert into import_jobs (id, file_name, kind) values ('40000000-0000-4000-8000-000000000001', 'a.csv', 'CSV'), ('40000000-0000-4000-8000-000000000002', 'b.csv', 'CSV');
create function pg_temp.import(job text, price int) returns text language sql as $$
  select import_master(job::uuid, jsonb_build_array(jsonb_build_object('source_key', 'u:t.me/x/1', 'title', 'Imported', 'transaction_type', 'For Sale', 'asking_price', price,
    'property_id', '10000000-0000-4000-8000-000000000001', 'user_id', '00000000-0000-4000-8000-00000000000b')), 0)::text $$;
select pg_temp.must_be('import adds', $$select pg_temp.import('40000000-0000-4000-8000-000000000001', 500000)$$, '{"added" : 1, "updated" : 0, "repeated" : 0}');
select pg_temp.must_be('import cannot set owner or linked property', $$select (user_id = auth.uid() and property_id is null)::text from master_listings where title = 'Imported'$$, 'true');
select pg_temp.must_be('same import is not doubled', $$select pg_temp.import('40000000-0000-4000-8000-000000000001', 500000)$$, '{"added" : 0, "updated" : 0, "repeated" : 1}');
select pg_temp.must_be('new price updates', $$select pg_temp.import('40000000-0000-4000-8000-000000000002', 480000)$$, '{"added" : 0, "updated" : 1, "repeated" : 0}');
select pg_temp.must_be('imported price drop is recorded', $$select previous_price::int || '>' || asking_price::int from master_listings where title = 'Imported'$$, '500000>480000');
select pg_temp.must_be('undoing the second import keeps the first', $$select undo_import('40000000-0000-4000-8000-000000000002')::text || (select count(*) from master_listings where title = 'Imported')$$, '01');

-- Telegram
insert into telegram_bots (id, username, secret_hash, link_code) values ('50000000-0000-4000-8000-000000000001', 'test_bot', encode(sha256('sekret'), 'hex'), 'codecodecodecode');
select pg_temp.must_fail('signed-in account calls the webhook function', $$select telegram_receive('50000000-0000-4000-8000-000000000001', 'sekret', '{}')$$);
select pg_temp.must_fail('channel allowed without naming who agreed', $$insert into telegram_channels (chat_id, title, status) values (1, 'x', 'Allowed')$$);

-- Duplicates: suspected on shared facts, never on a fact that differs
insert into master_listings (id, title, project_name, category, transaction_type, area, built_up_sqft, bedrooms, asking_price, agent_phone, floor_level) values
  ('60000000-0000-4000-8000-000000000001', 'Dup one', 'Seri Dup', 'Condominium', 'For Sale', 'Ampang', 1050, 3, 500000, '012-999 8888', null),
  ('60000000-0000-4000-8000-000000000002', 'Dup two', 'SERI DUP', 'Condominium', 'For Sale', 'Ampang', 1055, 3, 510000, '60133333333', '5'),
  ('60000000-0000-4000-8000-000000000003', 'Dup other floor', 'Seri Dup', 'Condominium', 'For Sale', 'Ampang', 1050, 3, 500000, '+60 12-999 8888', '9'),
  ('60000000-0000-4000-8000-000000000004', 'Dup other rooms', 'Seri Dup', 'Condominium', 'For Sale', 'Ampang', 1050, 2, 500000, null, null),
  ('60000000-0000-4000-8000-000000000005', 'Dup far price', 'Seri Dup', 'Condominium', 'For Sale', 'Ampang', 1050, 3, 900000, null, null),
  ('60000000-0000-4000-8000-000000000006', 'Dup for rent', 'Seri Dup', 'Condominium', 'For Rent', 'Ampang', 1050, 3, null, null, null);
create function pg_temp.dup(n int) returns uuid language sql as $$ select ('60000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.pairs(st text) returns text language sql as $$ select coalesce(string_agg(x, ' ' order by x), '') from (select least(right(listing_id::text, 1), right(other_id::text, 1)) || greatest(right(listing_id::text, 1), right(other_id::text, 1)) as x
  from master_pairs where status = st and listing_id::text like '6%' and other_id::text like '6%') t $$;
select pg_temp.must_be('only compatible listings are suspected', $$select pg_temp.pairs('Suspected')$$, '12 13');
select pg_temp.must_be('one agent, two phone formats', $$select (r ->> 'listings') from jsonb_array_elements(agent_list('9998888', false, 50, 0) -> 'rows') r$$, '2');
select decide_match(pg_temp.dup(1), array[pg_temp.dup(2)], true), decide_match(pg_temp.dup(1), array[pg_temp.dup(3)], false);
select pg_temp.must_be('decision kept', $$select pg_temp.pairs('Same') || '|' || pg_temp.pairs('Different') || '|' || pg_temp.pairs('Suspected')$$, '12|13 23|');
update master_listings set asking_price = 495000 where id = pg_temp.dup(1);
select pg_temp.must_be('a price change does not undo decisions', $$select pg_temp.pairs('Same') || '|' || pg_temp.pairs('Suspected')$$, '12|');
select decide_match(pg_temp.dup(2), array[pg_temp.dup(4)], true);
select pg_temp.must_be('same property joins the whole group', $$select pg_temp.pairs('Same')$$, '12 14 24');
select decide_match(pg_temp.dup(1), array[pg_temp.dup(4)], false);
select pg_temp.must_be('separating removes it from the whole group', $$select pg_temp.pairs('Same') || '|' || pg_temp.pairs('Different')$$, '12|13 14 23 24');
select pg_temp.must_be('all listings still exist', $$select count(*)::text from master_listings where title like 'Dup %'$$, '6');
insert into agents (phone_key, note) values ('60129998888', 'private');

-- Advertising: only a confirmed, permitted listing, and changes are flagged
create function pg_temp.ad() returns text language sql as $$ select effective_status || ':' || array_to_string(attention, ',') from advertising_view where listing_id = pg_temp.dup(1) $$;
update master_listings set availability = 'Available', ad_permission = 'Allowed' where id = pg_temp.dup(1);
select pg_temp.must_fail('ad without photo permission', $$insert into advertising_records (listing_id, platform, status) values (pg_temp.dup(1), 'Facebook', 'Published')$$);
update master_listings set photo_permission = 'Allowed' where id = pg_temp.dup(1);
select pg_temp.must_be('ready filter', $$select search_master('{"ready":true,"terms":[["dup one"]]}') ->> 'total'$$, '1');
insert into advertising_records (listing_id, platform, status) values (pg_temp.dup(1), 'Facebook', 'Published');
select pg_temp.must_be('a new ad is dated and clean', $$select pg_temp.ad() || (select (published_on = kl_today())::text || ad_price::int from advertising_records)$$, 'Published:true495000');
select pg_temp.must_be('advertised filter and platform', $$select r ->> 'total' || (r -> 'rows' -> 0 ->> 'ads') from search_master('{"advertised":true}') r$$, '1["Facebook"]');
select pg_temp.must_be('an expired listing of my own is not ready', $$select ad_ready(m)::text from master_listings m where property_id is not null$$, 'false');
select pg_temp.must_be('stats agree', $$select (master_stats() ->> 'ready') || (master_stats() ->> 'advertised')$$, '11');
update master_listings set asking_price = 480000, availability = 'Sold' where id = pg_temp.dup(1);
select pg_temp.must_be('sold unit and new price are flagged', 'select pg_temp.ad()', 'Published:Unit is sold,Price changed');
update advertising_records set url = 'https://x.test/1', ad_price = null;
select pg_temp.must_be('a posted ad can still be corrected', 'select pg_temp.ad()', 'Published:Unit is sold');
update advertising_records set status = 'Removed';
select pg_temp.must_be('a removed ad needs nothing', 'select pg_temp.ad()', 'Removed:');
select pg_temp.must_fail('sold unit advertised again', $$update advertising_records set status = 'Published'$$);
update master_listings set availability = 'Available' where id = pg_temp.dup(1);
update advertising_records set status = 'Published', published_on = kl_today() - 9, expires_on = kl_today() - 1;
select pg_temp.must_be('expiry is derived', $$select pg_temp.ad() || (search_master('{"advertised":true}') ->> 'total')$$, 'Expired:Ad expired0');
select pg_temp.must_fail('unsafe ad link', $$update advertising_records set url = 'javascript:alert(1)'$$);
insert into ad_templates (platform, body) values ('Facebook', 'my template');
insert into master_photos (listing_id, storage_path) values (pg_temp.dup(1), '00000000-0000-4000-8000-00000000000a/60000000-0000-4000-8000-000000000001/x.jpg');
select pg_temp.must_fail('photo outside the listing folder', $$insert into master_photos (listing_id, storage_path) values (pg_temp.dup(1), '00000000-0000-4000-8000-00000000000b/x/x.jpg')$$);

-- Account B sees and changes nothing
select pg_temp.act_as('00000000-0000-4000-8000-00000000000b');
do $$
declare t text; n int;
begin
  foreach t in array array['properties','property_images','leads','lead_notes','lead_activities','follow_up_tasks',
    'calendar_events','property_lead_relationships',
    'master_listings','master_price_history','master_availability_history','master_notes','saved_searches','search_aliases','import_jobs','telegram_bots','telegram_channels','master_pairs','agents','master_photos','ad_templates','advertising_records','properties_view','leads_view','follow_up_tasks_view'] loop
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
select pg_temp.must_fail('B imports into A''s import', $$select pg_temp.import('40000000-0000-4000-8000-000000000001', 1)$$);
select pg_temp.must_be('B cannot undo A''s import', $$select undo_import('40000000-0000-4000-8000-000000000001')::text$$, '0');
select pg_temp.must_fail('B decides on A''s listings', $$select decide_match(pg_temp.dup(1), array[pg_temp.dup(2)], false)$$);
select pg_temp.must_be('B sees no duplicates or agents of A', $$select (duplicate_queue(20, 0) ->> 'total') || (agent_list('', false, 50, 0) ->> 'total')$$, '00');
select pg_temp.must_be('B sees no ads of A', 'select count(*)::text from advertising_view', '0');
select pg_temp.must_fail('B advertises a listing of A', $$insert into advertising_records (listing_id, platform, status) values (pg_temp.dup(1), 'Mudah', 'Removed')$$);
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
select pg_temp.must_fail('anon imports', $$select import_master('40000000-0000-4000-8000-000000000001', '[]', 0)$$);
select pg_temp.must_fail('anon reads master listings', 'select * from master_listings');
select pg_temp.must_fail('anon reads ads', 'select 1 from advertising_view');
select pg_temp.must_fail('anon reads the agent list', $$select agent_list('', false, 50, 0)$$);
select pg_temp.must_fail('anon reads bots', 'select * from telegram_bots');
select pg_temp.must_fail('anon reads channels', 'select * from telegram_channels');
create function pg_temp.tg(secret text, event text) returns text language sql as $$ select telegram_receive('50000000-0000-4000-8000-000000000001', secret, event::jsonb) ->> 'result' $$;
select pg_temp.must_fail('webhook with a wrong secret', $$select pg_temp.tg('wrong', '{"type":"start"}')$$);
select pg_temp.must_be('a stranger cannot link', $$select pg_temp.tg('sekret', '{"type":"start","chat_id":9,"code":"nope"}')$$, 'stranger');
select pg_temp.must_be('owner links with the code', $$select pg_temp.tg('sekret', '{"type":"start","chat_id":5,"code":"codecodecodecode"}')$$, 'linked');
select pg_temp.must_be('the code works once', $$select pg_temp.tg('sekret', '{"type":"start","chat_id":9,"code":"codecodecodecode"}')$$, 'stranger');
select pg_temp.must_be('a stranger cannot forward', $$select pg_temp.tg('sekret', '{"type":"forward","chat_id":9,"rows":[{"source_key":"tg:1","title":"Stranger","transaction_type":"For Sale"}]}')$$, 'stranger');
select pg_temp.must_be('an unapproved channel saves nothing', $$select pg_temp.tg('sekret', '{"type":"post","chat_id":-100,"title":"C","rows":[{"source_key":"tg:2","title":"Stranger","transaction_type":"For Sale"}]}')$$, 'waiting');
select pg_temp.must_be('the owner forwards', $$select pg_temp.tg('sekret', '{"type":"forward","chat_id":5,"rows":[{"source_key":"tg:3","title":"From owner","transaction_type":"For Sale"}]}')$$, 'saved');
reset role;
select pg_temp.must_be('only the owner''s listing was saved, under the owner', $$select string_agg(title || user_id, ',') from master_listings where source_key like 'tg:%'$$, 'From owner00000000-0000-4000-8000-00000000000a');
set local role anon;
select pg_temp.must_fail('anon runs reports', 'select report_data()');
reset role;
select pg_temp.must_fail('second account registration', $$insert into auth.users (id, email) values (gen_random_uuid(), 'c@test.local')$$);
rollback;
