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

-- Demo mode keeps fictional and real records apart, and matching never breaks a mandatory requirement
select pg_temp.act_as('00000000-0000-4000-8000-00000000000a');
create function pg_temp.want(extra text) returns jsonb language sql as $$ select ('{"txn":"For Sale","flex":0,"states":["Selangor"],"reqs":[{"key":"location","level":"must","value":[["setia alam"]]},{"key":"price_max","level":"must","value":650000},{"key":"tenure","level":"must","value":["Freehold"]},{"key":"bedrooms","level":"must","value":4}' || extra || ']}')::jsonb $$;
create function pg_temp.groups(p jsonb) returns text language sql as $$ select coalesce(string_agg((x ->> 'title') || '=' || (x ->> 'group'), ',' order by x ->> 'title'), '') from jsonb_array_elements(match_buyer(p) -> 'rows') x $$;
create temp table real_count as select (select count(*) from master_listings) l, (select count(*) from leads) b, (select count(*) from lead_activities) a;
update users set demo_mode = true where id = auth.uid();
select pg_temp.must_be('demo mode hides real records', 'select (select count(*) from master_listings) + (select count(*) from leads) + (select count(*) from properties) + (select count(*) from lead_activities) + (select count(*) from lead_notes) + (select count(*) from follow_up_tasks)', '0');
select pg_temp.must_be('demo mode search hides real records', $$select search_master('{}') ->> 'total'$$, '0');
select pg_temp.must_fail('a real record cannot be added in demo mode', $$insert into master_listings (title, transaction_type, demo) values ('x', 'For Sale', false)$$);
insert into master_listings (title, transaction_type, area, state, category, tenure, bedrooms, asking_price, availability) values
  ('fits', 'For Sale', 'Setia Alam', 'Selangor', 'Double Storey Terrace', 'Freehold', 4, 650000, 'Available'), ('over', 'For Sale', 'Setia Alam', 'Selangor', 'Double Storey Terrace', 'Freehold', 4, 670000, 'Available'),
  ('lease', 'For Sale', 'Setia Alam', 'Selangor', 'Double Storey Terrace', 'Leasehold', 4, 600000, 'Available'), ('silent', 'For Sale', 'Setia Alam', 'Selangor', 'Double Storey Terrace', null, 4, 600000, 'Available'),
  ('two wrong', 'For Sale', 'Setia Alam', 'Selangor', 'Double Storey Terrace', 'Leasehold', 3, 600000, 'Available'), ('sold', 'For Sale', 'Setia Alam', 'Selangor', 'Double Storey Terrace', 'Freehold', 4, 600000, 'Sold'),
  ('rental', 'For Rent', 'Setia Alam', 'Selangor', 'Double Storey Terrace', 'Freehold', 4, null, 'Available'), ('elsewhere', 'For Sale', 'Puchong', 'Selangor', 'Double Storey Terrace', 'Freehold', 4, 600000, 'Available'), ('far', 'For Sale', 'Seremban', 'Negeri Sembilan', 'Double Storey Terrace', 'Freehold', 4, 600000, 'Available');
select pg_temp.must_be('matching is strict and says what it relaxed', $$select pg_temp.groups(pg_temp.want(''))$$, 'elsewhere=near,fits=pass,lease=near,over=near,silent=check');
select pg_temp.must_be('budget flexibility', $$select pg_temp.groups(jsonb_set(pg_temp.want(''), '{flex}', '5'))$$, 'elsewhere=near,fits=pass,lease=near,over=pass,silent=check');
select pg_temp.must_be('a preference removes nothing', $$select pg_temp.groups(pg_temp.want(',{"key":"renovation","level":"prefer","value":["Renovated"]}'))$$, 'elsewhere=near,fits=pass,lease=near,over=near,silent=check');
select pg_temp.must_be('an ignored requirement counts for nothing', $$select pg_temp.groups(pg_temp.want(',{"key":"storeys","level":"ignore","value":9}'))$$, 'elsewhere=near,fits=pass,lease=near,over=near,silent=check');
select pg_temp.must_fail('unknown requirement', $$select match_buyer(pg_temp.want(',{"key":"user_id","level":"must","value":1}'))$$);
select pg_temp.must_be('requirement text is only text', $$select pg_temp.groups(pg_temp.want(',{"key":"tenure","level":"must","value":["x'') or true or ('''']"]}')) $$, 'fits=near,silent=check');
insert into leads (id, full_name, phone, category) values ('20000000-0000-4000-8000-000000000009', 'Demo buyer', '010-000 0009', 'Buyer');
insert into buyer_searches (lead_id, criteria, seen_at) values ('20000000-0000-4000-8000-000000000009', pg_temp.want(''), now() - interval '1 day');
insert into buyer_shortlist (lead_id, listing_id) select '20000000-0000-4000-8000-000000000009', id from master_listings where title = 'fits';
select pg_temp.must_be('buyer alert', $$select (buyer_alerts() -> 0 ->> 'name') || (buyer_alerts() -> 0 ->> 'count')$$, 'Demo buyer1');
update users set demo_mode = false where id = auth.uid();
select pg_temp.must_be('live mode is exactly as it was', 'select ((select count(*) from master_listings) = l and (select count(*) from leads) = b and (select count(*) from lead_activities) = a)::text from real_count', 'true');
select pg_temp.must_be('no alert from a demo buyer in live mode', $$select jsonb_array_length(buyer_alerts())$$, '0');
select pg_temp.must_fail('clearing demo records needs demo mode', 'select clear_demo()');
select pg_temp.act_as('00000000-0000-4000-8000-00000000000b');
select pg_temp.must_be('B sees no buyer search or shortlist', 'select (select count(*) from buyer_searches) + (select count(*) from buyer_shortlist)', '0');
select pg_temp.must_fail('B shortlists for A''s buyer', $$insert into buyer_shortlist (lead_id, listing_id) values ('20000000-0000-4000-8000-000000000009', gen_random_uuid())$$);
update users set demo_mode = true where id = '00000000-0000-4000-8000-00000000000a';
select pg_temp.act_as('00000000-0000-4000-8000-00000000000a');
select pg_temp.must_be('B cannot switch A''s mode', 'select demo_on()::text', 'false');
update users set demo_mode = true where id = auth.uid();
select clear_demo();
select pg_temp.must_be('demo records cleared', 'select (select count(*) from master_listings) + (select count(*) from leads) + (select count(*) from buyer_searches) + (select count(*) from buyer_shortlist)', '0');
update users set demo_mode = false where id = auth.uid();
select pg_temp.must_be('real records survive clearing', 'select ((select count(*) from master_listings) = l and (select count(*) from leads) = b)::text from real_count', 'true');

-- Telegram export: reposts become sources of one listing, WTB posts stay apart from leads, deals are kept in step
insert into import_jobs (id, file_name, kind, source_channel) values ('40000000-0000-4000-8000-000000000011', 'Ch A', 'Telegram Export', 'Ch A'), ('40000000-0000-4000-8000-000000000012', 'Ch B', 'Telegram Export', 'Ch B');
create function pg_temp.ad(key text, price int, day text, ch text) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('source_key', key, 'title', 'Export terrace', 'transaction_type', 'For Sale', 'category', 'Double Storey Terrace',
  'area', 'Glenmarie', 'state', 'Selangor', 'tenure', 'Freehold', 'bedrooms', 4, 'asking_price', price, 'agent_phone', '019-1112222', 'posted_on', day, 'source_channel', ch, 'source_url', 'https://t.me/c/1/' || right(key, 1), 'offer', 'Auction',
  'description', 'Export terrace Glenmarie freehold four rooms, price RM' || price)) $$;
create function pg_temp.wtb(key text, phone text) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('source_key', key, 'message', 'WTB terrace Glenmarie budget 650k freehold please, cash buyer', 'agent_phone', phone, 'source_channel', 'Ch A',
  'posted_on', '2026-12-01', 'criteria', '{"txn":"For Sale","flex":0,"states":["Selangor"],"reqs":[{"key":"location","level":"must","value":[["glenmarie"]]},{"key":"price_max","level":"must","value":650000},{"key":"tenure","level":"must","value":["Freehold"]}]}'::jsonb)) $$;
create function pg_temp.sums(j jsonb) returns text language sql as $$ select concat_ws('/', j ->> 'added', j ->> 'updated', j ->> 'repeated', j ->> 'wanted') $$;
select pg_temp.must_be('export import adds a listing and a WTB post', $$select pg_temp.sums(import_telegram('40000000-0000-4000-8000-000000000011', pg_temp.ad('x1', 600000, '2026-12-01', 'Ch A'), pg_temp.wtb('w1', '018-3334444'), 0))$$, '1/0/0/1');
select pg_temp.must_be('the same file adds nothing', $$select pg_temp.sums(import_telegram('40000000-0000-4000-8000-000000000011', pg_temp.ad('x1', 600000, '2026-12-01', 'Ch A'), pg_temp.wtb('w1', '018-3334444'), 0))$$, '0/0/2/0');
select pg_temp.must_be('a repost elsewhere adds only a source', $$select pg_temp.sums(import_telegram('40000000-0000-4000-8000-000000000012', pg_temp.ad('x2', 600000, '2026-12-05', 'Ch B'), pg_temp.wtb('w2', '018-3334444'), 0))$$, '0/0/2/0');
select pg_temp.must_be('one listing, both sources, latest day', $$select count(*) || '/' || max(m.posted_on) || '/' || max(m.offer) || '/' || (select string_agg(source_channel, ',') from listing_sources) from master_listings m where title = 'Export terrace'$$, '1/2026-12-05/Auction/Ch B');
select pg_temp.must_be('one WTB post, and no lead made from it', $$select (select count(*) from wanted_posts) || '/' || (select count(*) from leads where phone like '%3334444')$$, '1/0');
select pg_temp.must_be('the queue offers the pair', $$select jsonb_path_query_first(deal_queue(), '$.items[*] ? (@.kind == "wanted").rows[*].title') #>> '{}'$$, 'Export terrace');
select save_deals((select max(facts_at) from master_listings), jsonb_build_array(jsonb_build_object('kind', 'wanted', 'id', w.id)), jsonb_build_array(jsonb_build_object('wanted_id', w.id, 'listing_id', m.id, 'score', 95, 'grp', 'excellent')))
  from wanted_posts w, master_listings m where m.title = 'Export terrace';
select pg_temp.must_be('a checked requirement leaves the queue', $$select count(*)::text from jsonb_array_elements(deal_queue() -> 'items') i where i ->> 'kind' = 'wanted'$$, '0');
select pg_temp.must_be('deal counted in its tabs', $$select concat_ws('/', c ->> 'all', c ->> 'excellent', c ->> 'mine', c ->> 'coagency', c ->> 'saved') from (select deal_page('excellent', 20, 0) -> 'counts' as c) x$$, '1/1/0/1/0');
select pg_temp.must_be('price change drops the untouched match and checks again', $$with u as (update master_listings set asking_price = 700000 where title = 'Export terrace' returning 1) select count(*)::text from u$$, '1');
select pg_temp.must_be('dropped', 'select count(*)::text from deals', '0');
select pg_temp.must_be('over budget is no longer offered', $$select count(*)::text from jsonb_path_query(deal_queue(), '$.items[*] ? (@.kind == "wanted").rows[*]')$$, '0');
update master_listings set asking_price = 600000, agent_phone = '018-333 4444' where title = 'Export terrace';
select pg_temp.must_be('an agent is not matched with the same agent', $$select count(*)::text from jsonb_path_query(deal_queue(), '$.items[*] ? (@.kind == "wanted").rows[*]')$$, '0');
insert into deals (wanted_id, listing_id, score, grp, status) select w.id, m.id, 90, 'good', 'Saved' from wanted_posts w, master_listings m where m.title = 'Export terrace';
select pg_temp.must_fail('a deal needs one side only', $$insert into deals (listing_id, score, grp) select id, 1, 'good' from master_listings where title = 'Export terrace'$$);
select pg_temp.act_as('00000000-0000-4000-8000-00000000000b');
select pg_temp.must_be('B sees no WTB post, deal or source', 'select (select count(*) from wanted_posts) + (select count(*) from deals) + (select count(*) from listing_sources) + (select count(*) from deals_open)', '0');
select pg_temp.must_fail('B imports into A''s export', $$select import_telegram('40000000-0000-4000-8000-000000000011', '[]', '[]', 0)$$);
select pg_temp.must_be('B''s page is empty', $$select jsonb_array_length(deal_page('all', 20, 0) -> 'rows')::text || (source_stats() ->> 'wanted')$$, '00');
select pg_temp.act_as('00000000-0000-4000-8000-00000000000a');
update users set demo_mode = true where id = auth.uid();
select pg_temp.must_be('demo mode hides real WTB posts and deals', 'select (select count(*) from wanted_posts) + (select count(*) from deals)', '0');
update users set demo_mode = false where id = auth.uid();
select pg_temp.must_be('removing the first channel', $$select undo_import('40000000-0000-4000-8000-000000000011')::text$$, '0');
select pg_temp.must_be('its listing stays under the second', $$select (select source_channel || '/' || source_key from master_listings where title = 'Export terrace') || '/' || (select count(*) from listing_sources) || '/' || (select count(*) from wanted_posts)$$, 'Ch B/x2/0/0');
select pg_temp.must_be('removing the second', $$select undo_import('40000000-0000-4000-8000-000000000012')::text$$, '1');
select pg_temp.must_be('takes the listing', $$select (select count(*) from master_listings where title = 'Export terrace') || '/' || (select count(*) from deals)$$, '0/0');

-- BMV radar and agent submissions
insert into import_jobs (id, file_name, kind, source_channel) values ('40000000-0000-4000-8000-000000000021', 'napic.csv', 'Market Data', 'NAPIC');
create function pg_temp.sale(key text, price numeric, src text default 'Transaction', d int default 60, x jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('source', src, 'source_name', 'Test', 'source_key', key, 'category', 'Double Storey Terrace', 'scheme', 'Taman Radar Uji', 'area', 'Rawang', 'state', 'Selangor', 'tenure', 'Freehold', 'land_sqft', 1400, 'price', price, 'dated', current_date - d) || x $$;
insert into master_listings (id, title, transaction_type, category, project_name, area, state, tenure, land_sqft, asking_price, source_url) values
  ('70000000-0000-4000-8000-000000000001', 'Radar cheap', 'For Sale', 'Terrace House', 'Tmn Radar Uji', 'Rawang', 'Selangor', 'Freehold', 1400, 400000, 'https://x.test/own'),
  ('70000000-0000-4000-8000-000000000002', 'Radar farm', 'For Sale', 'Agricultural Land', 'Taman Radar Uji', 'Rawang', 'Selangor', 'Freehold', 1400, 100000, null),
  ('70000000-0000-4000-8000-000000000003', 'Radar Johor', 'For Sale', 'Double Storey Terrace', 'Taman Radar Uji', 'Rawang', 'Johor', 'Freehold', 1400, 100000, null),
  ('70000000-0000-4000-8000-000000000004', 'Radar rent', 'For Rent', 'Double Storey Terrace', 'Taman Radar Uji', 'Rawang', 'Selangor', 'Freehold', 1400, null, null);
update master_listings set storeys = 2 where title = 'Radar cheap';
select pg_temp.must_be('market data is imported once', $$select import_market('40000000-0000-4000-8000-000000000021', (select jsonb_agg(pg_temp.sale('t' || n, 498000 + n * 1000)) from generate_series(1, 5) n), 0) || '/' || import_market('40000000-0000-4000-8000-000000000021', (select jsonb_agg(pg_temp.sale('t' || n, 498000 + n * 1000)) from generate_series(1, 5) n), 0)$$, '5/0');
select import_market('40000000-0000-4000-8000-000000000021', jsonb_build_array(pg_temp.sale('a1', 900000, 'Asking'), pg_temp.sale('a2', 900000, 'Asking'), pg_temp.sale('a3', 900000, 'Asking'), pg_temp.sale('a4', 1, 'Asking') || '{"price":10000,"source_url":"https://x.test/own"}',
  pg_temp.sale('old', 100000, 'Transaction', 1200), pg_temp.sale('lh', 100000, 'Transaction', 60, '{"tenure":"Leasehold"}'), pg_temp.sale('big', 100000, 'Transaction', 60, '{"land_sqft":4000}'), pg_temp.sale('sst', 100000, 'Transaction', 60, '{"category":"Single Storey Terrace"}'), pg_temp.sale('kl', 100000, 'Transaction', 60, '{"state":"Kuala Lumpur"}')), 0);
do $$ declare r jsonb; begin loop r := value_listings(); exit when (r ->> 'left')::int = 0 or (r ->> 'checked')::int = 0; end loop; end $$;
select pg_temp.must_be('completed sales and asking prices are estimated apart; other types, sizes, tenures and old sales are left out', $$select string_agg(source || ':' || n || ':' || value || ':' || discount || ':' || confidence, ' ' order by source) from valuations where listing_id = '70000000-0000-4000-8000-000000000001'$$, 'Asking:3:900000.00:55.6:Medium Transaction:5:501000.00:20.2:High');
select pg_temp.must_be('farm land, other states and rentals are not valued', $$select count(*)::text from valuations v join master_listings m on m.id = v.listing_id where m.title like 'Radar%' and m.title <> 'Radar cheap'$$, '0');
create function pg_temp.short(d numeric, p numeric, s text[], g text) returns text language sql as $$ select (radar_page('shortlist', d, p, s, g) -> 'counts' ->> 'shortlist') $$;
select pg_temp.must_be('the shortlist keeps to the percentage, price, state and type', $$select pg_temp.short(15, 1450000, '{}', '') || pg_temp.short(21, 1450000, '{}', '') || pg_temp.short(15, 399999, '{}', '') || pg_temp.short(15, 1450000, '{Kuala Lumpur}', '') || pg_temp.short(15, 1450000, '{}', 'Flat') || pg_temp.short(15, 1450000, '{Selangor}', 'Double storey terrace')$$, '100001');
select pg_temp.must_be('search and buyer matching use the same estimate', $$select (search_master('{"bmv_min":20}') ->> 'total') || (search_master('{"bmv_min":21}') ->> 'total') || (search_master('{"bmv_min":20}') #>> '{rows,0,bmv}') || ' ' || pg_temp.groups('{"txn":"For Sale","flex":0,"reqs":[{"key":"bmv","level":"must","value":20},{"key":"location","level":"must","value":[["rawang"]]}]}') || ' ' || bmv_count()$$, '1020.2 Imported=check,Radar cheap=pass,Radar farm=check,Radar Johor=check 1');
select pg_temp.must_be('a listing with no estimate is one to check, and a smaller gap is only close', $$select pg_temp.groups('{"txn":"For Sale","flex":0,"reqs":[{"key":"bmv","level":"must","value":24},{"key":"keyword","level":"prefer","value":["x"]},{"key":"location","level":"must","value":[["rawang"]]}]}')$$, 'Imported=check,Radar cheap=near,Radar farm=check,Radar Johor=check');
update master_listings set asking_price = 450000 where title = 'Radar cheap';
select pg_temp.must_be('a new price throws the estimate away', $$select count(*)::text from valuations where listing_id = '70000000-0000-4000-8000-000000000001'$$, '0');
select value_listings();
select pg_temp.must_be('and works it out again', $$select discount::text from valuations where listing_id = '70000000-0000-4000-8000-000000000001' and source = 'Transaction'$$, '10.2');
insert into submission_links (token) values ('tokentokentokentokentoken1');
select pg_temp.act_as('00000000-0000-4000-8000-00000000000b');
select pg_temp.must_be('B sees no market data, estimates, link or submissions', $$select (select count(*) from market_records) || '/' || (select count(*) from valuations) || '/' || (select count(*) from submission_links) || '/' || (select count(*) from comparables('70000000-0000-4000-8000-000000000001', 'Transaction')) || '/' || jsonb_array_length(radar_page('shortlist', 0, 1e9, '{}', '') -> 'rows') || '/' || bmv_count() || '/' || (search_master('{"bmv_min":0}') ->> 'total')$$, '0/0/0/0/0/0/0');
select pg_temp.must_fail('B imports into A''s market file', $$select import_market('40000000-0000-4000-8000-000000000021', '[]', 0)$$);
select pg_temp.must_fail('B values A''s listing', $$insert into valuations (listing_id, source) values ('70000000-0000-4000-8000-000000000001', 'Asking')$$);
select pg_temp.act_as('00000000-0000-4000-8000-00000000000a');
update users set demo_mode = true where id = auth.uid();
select pg_temp.must_be('demo mode hides real market data', 'select count(*)::text from market_records', '0');
update users set demo_mode = false where id = auth.uid();
delete from import_jobs where id = '40000000-0000-4000-8000-000000000021';
select pg_temp.must_be('deleting a file removes its prices and every estimate', 'select (select count(*) from market_records) + (select count(*) from valuations)', '0');
delete from master_listings where title like 'Radar%';

-- Signed-out visitors
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.must_fail('anon reads leads', 'select * from leads');
select pg_temp.must_fail('anon reads properties_view', 'select * from properties_view');
select pg_temp.must_fail('anon searches', $$select search_master('{}')$$);
select pg_temp.must_fail('anon imports', $$select import_master('40000000-0000-4000-8000-000000000001', '[]', 0)$$);
select pg_temp.must_fail('anon matches buyers', $$select match_buyer('{"reqs":[]}')$$);
select pg_temp.must_fail('anon reads buyer searches', 'select * from buyer_searches');
select pg_temp.must_fail('anon reads master listings', 'select * from master_listings');
select pg_temp.must_fail('anon reads ads', 'select 1 from advertising_view');
select pg_temp.must_fail('anon reads the agent list', $$select agent_list('', false, 50, 0)$$);
select pg_temp.must_fail('anon reads WTB posts', 'select * from wanted_posts');
select pg_temp.must_fail('anon reads deals', 'select * from deals_open');
select pg_temp.must_fail('anon reads deal pages', $$select deal_page('all', 20, 0)$$);
select pg_temp.must_fail('anon imports an export', $$select import_telegram('40000000-0000-4000-8000-000000000011', '[]', '[]', 0)$$);
select pg_temp.must_fail('anon reads market data', 'select * from market_records');
select pg_temp.must_fail('anon reads estimates', 'select * from valuations');
select pg_temp.must_fail('anon opens the radar', $$select radar_page('shortlist', 15, 1, '{}', '')$$);
select pg_temp.must_fail('anon reads submissions', 'select * from submissions');
select pg_temp.must_fail('anon reads submission links', 'select * from submission_links');
select pg_temp.must_fail('anon writes a submission directly', $$insert into submissions (user_id, agent_name, agent_phone, message) values ('00000000-0000-4000-8000-00000000000a', 'xx', '0123456789', 'long enough text')$$);
select pg_temp.must_be('a wrong link shows nothing', $$select coalesce(submission_open('wrongwrongwrongwrongwrong'), 'none')$$, 'none');
create function pg_temp.sub(t text, m text) returns text language sql as $$ select submit_listing(t, jsonb_build_object('agent_name', 'Agent X', 'agent_phone', '012-345 6789', 'message', m, 'ads_ok', true, 'status', 'Accepted', 'user_id', '00000000-0000-4000-8000-00000000000b')) $$;
select pg_temp.must_fail('sending through a wrong link', $$select pg_temp.sub('wrongwrongwrongwrongwrong', 'WTS condo Bangsar RM500k')$$);
select set_config('test.folder', pg_temp.sub('tokentokentokentokentoken1', 'WTS condo Bangsar RM500k'), true);
select pg_temp.must_fail('sending the same listing twice', $$select pg_temp.sub('tokentokentokentokentoken1', 'WTS condo Bangsar RM500k')$$);
create function pg_temp.up(n text) returns void language sql as $$ insert into storage.objects (bucket_id, name) values ('property-images', n) $$;
select pg_temp.up(current_setting('test.folder') || '/0.jpg');
select pg_temp.must_fail('a photo with another name', $$select pg_temp.up(current_setting('test.folder') || '/evil.html')$$);
select pg_temp.must_fail('a photo in the owner''s own folder', $$select pg_temp.up(split_part(current_setting('test.folder'), '/', 1) || '/70000000-0000-4000-8000-000000000001/0.jpg')$$);
select pg_temp.must_fail('a photo for an unknown submission', $$select pg_temp.up(split_part(current_setting('test.folder'), '/', 1) || '/submissions/70000000-0000-4000-8000-000000000001/0.jpg')$$);
select pg_temp.must_be('anon cannot list photos', $$select count(*)::text from storage.objects$$, '0');
reset role;
select pg_temp.must_be('the submission waits for the owner, whatever it claims', $$select status || user_id || ads_ok || photos_ok from submissions$$, 'New00000000-0000-4000-8000-00000000000atruefalse');
update submissions set status = 'Accepted'; set local role anon;
select pg_temp.must_fail('photos after the owner decided', $$select pg_temp.up(current_setting('test.folder') || '/1.jpg')$$);
reset role; update submission_links set active = false; set local role anon;
select pg_temp.must_fail('sending through a closed link', $$select pg_temp.sub('tokentokentokentokentoken1', 'WTS condo KLCC RM900k')$$);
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
