-- Search speed with 100,000 synthetic listings. Runs in a transaction and rolls back.
begin;
create or replace function public.enforce_single_owner() returns trigger language plpgsql as 'begin return new; end';
insert into auth.users (id, email, aud, role) values ('00000000-0000-4000-8000-00000000000c', 'perf@test.local', 'authenticated', 'authenticated');
-- A small first batch gives the database real statistics to plan the large one with
insert into master_listings (user_id, title, project_name, category, transaction_type, area, state, built_up_sqft, bedrooms, bathrooms, tenure,
  asking_price, rental_price, coa_status, availability, source_channel, agent_phone, posted_on, description)
select '00000000-0000-4000-8000-00000000000c', 'Listing ' || p || ' unit ' || n, p,
  (array['Condominium','Apartment','Flat','Double Storey Terrace','Semi-Detached','Factory','Shoplot','Residential Land'])[1 + n % 8],
  case when n % 5 = 0 then 'For Rent' else 'For Sale' end, a[1], a[2], 500 + (n * 37) % 3000, 1 + n % 5, 1 + n % 3,
  case when n % 3 = 0 then 'Leasehold' else 'Freehold' end,
  case when n % 5 > 0 then 150000 + (n * 7919) % 2000000 end, case when n % 5 = 0 then 800 + (n * 31) % 5000 end,
  (array['Unknown','COA Allowed','No COA'])[1 + n % 3], (array['Unverified','Available','Sold'])[1 + n % 3], 'Channel ' || n % 40, '012' || 1000000 + n % 900, current_date - n % 400,
  'Unit ' || n || ' near LRT, school and shops. Move in condition. Contact agent for viewing at ' || md5(n::text)
from generate_series(1, 2000) n
cross join lateral (select 'Residensi ' || initcap(substr(md5((n % 3000)::text), 1, 7)) as p,
  (array[array['Cheras','Kuala Lumpur'],array['Wangsa Maju','Kuala Lumpur'],array['Kajang','Selangor'],array['Shah Alam','Selangor'],
   array['Semenyih','Selangor'],array['Puchong','Selangor'],array['Klang','Selangor'],array['Seremban','Negeri Sembilan']])[1 + (n / 8) % 8 : 1 + (n / 8) % 8][1:2] as s) x
cross join lateral (select array[x.s[1][1], x.s[1][2]] as a0) y0
cross join lateral (select array(select unnest(x.s)) as a) y;
analyze master_listings;
discard plans;
alter table master_listings disable trigger f_pair_new;  -- the app adds at most 200 at a time, which is timed below
insert into master_listings (user_id, title, project_name, category, transaction_type, area, state, built_up_sqft, bedrooms, bathrooms, tenure,
  asking_price, rental_price, coa_status, availability, source_channel, agent_phone, posted_on, description)
select '00000000-0000-4000-8000-00000000000c', 'Listing ' || p || ' unit ' || n, p,
  (array['Condominium','Apartment','Flat','Double Storey Terrace','Semi-Detached','Factory','Shoplot','Residential Land'])[1 + n % 8],
  case when n % 5 = 0 then 'For Rent' else 'For Sale' end, a[1], a[2], 500 + (n * 37) % 3000, 1 + n % 5, 1 + n % 3,
  case when n % 3 = 0 then 'Leasehold' else 'Freehold' end,
  case when n % 5 > 0 then 150000 + (n * 7919) % 2000000 end, case when n % 5 = 0 then 800 + (n * 31) % 5000 end,
  (array['Unknown','COA Allowed','No COA'])[1 + n % 3], (array['Unverified','Available','Sold'])[1 + n % 3], 'Channel ' || n % 40, '012' || 1000000 + n % 900, current_date - n % 400,
  'Unit ' || n || ' near LRT, school and shops. Move in condition. Contact agent for viewing at ' || md5(n::text)
from generate_series(2001, 100000) n
cross join lateral (select 'Residensi ' || initcap(substr(md5((n % 3000)::text), 1, 7)) as p,
  (array[array['Cheras','Kuala Lumpur'],array['Wangsa Maju','Kuala Lumpur'],array['Kajang','Selangor'],array['Shah Alam','Selangor'],
   array['Semenyih','Selangor'],array['Puchong','Selangor'],array['Klang','Selangor'],array['Seremban','Negeri Sembilan']])[1 + (n / 8) % 8 : 1 + (n / 8) % 8][1:2] as s) x
cross join lateral (select array[x.s[1][1], x.s[1][2]] as a0) y0
cross join lateral (select array(select unnest(x.s)) as a) y;
analyze master_listings;
alter table master_listings enable trigger f_pair_new;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', true);
set local role authenticated;
create function pg_temp.time_search(label text, p jsonb) returns text language plpgsql as $$
declare t timestamptz; r jsonb; ms numeric; best numeric := 1e9;
begin
  for i in 1..3 loop t := clock_timestamp(); r := search_master(p); ms := extract(epoch from clock_timestamp() - t) * 1000; best := least(best, ms); end loop;
  if best > 1000 then raise exception 'FAILED: % took % ms', label, round(best); end if;
  return format('%s ms  %s results%s  %s', round(best), r ->> 'total', case when (r ->> 'fuzzy')::boolean then ' (close spelling)' else '' end, label);
end $$;
do $$
declare t timestamptz := clock_timestamp(); ms numeric;
begin
  insert into master_listings (title, project_name, category, transaction_type, area, state, built_up_sqft, bedrooms, asking_price, rental_price, description)
    select title || ' again', project_name, category, transaction_type, area, state, built_up_sqft, bedrooms, asking_price, rental_price, description
    from master_listings where code like '%7' order by code limit 200;
  ms := extract(epoch from clock_timestamp() - t) * 1000;
  raise notice 'importing 200 listings and looking for duplicates: % ms, % pairs', round(ms), (select count(*) from master_pairs);
  if ms > 5000 or (select count(*) from master_pairs) < 200 then raise exception 'FAILED: duplicate search'; end if;
end $$;
select pg_temp.time_search('everything, newest first', '{}');
select pg_temp.time_search('cheras under 500k', '{"terms":[["cheras"]],"txn":"For Sale","price_max":500000}');
select pg_temp.time_search('wangsa maju (wm) condo 3 bedrooms', '{"terms":[["wangsa maju","wm"]],"category":["Condominium"],"bedrooms_min":3,"bedrooms_max":3}');
select pg_temp.time_search('kuala lumpur, cheapest first', '{"places":[["kuala lumpur"]],"sort":"price_asc"}');
select pg_temp.time_search('one project by name', (select jsonb_build_object('terms', jsonb_build_array(jsonb_build_array(lower(split_part(project_name, ' ', 2))))) from master_listings limit 1));
select pg_temp.time_search('misspelt: semeyih', '{"terms":[["semeyih"]]}');
select pg_temp.time_search('misspelt: puchung', '{"terms":[["puchung"]]}');
select pg_temp.time_search('no such place', '{"terms":[["zzyzx"]]}');
select pg_temp.time_search('ready to advertise', '{"ready":true}');
select pg_temp.time_search('advertised', '{"advertised":true}');
select pg_temp.time_search('last page', '{"offset":79000}');
do $$
declare t timestamptz; ms numeric; r jsonb; want jsonb := '{"txn":"For Sale","flex":0,"states":["Selangor"],"reqs":[{"key":"location","level":"must","value":[["shah alam"],["klang"]]},{"key":"price_max","level":"must","value":650000},{"key":"category","level":"must","value":["Double Storey Terrace"]},{"key":"tenure","level":"must","value":["Freehold"]},{"key":"bedrooms","level":"must","value":4},{"key":"lrt","level":"prefer","value":["lrt"]}]}';
begin
  t := clock_timestamp(); r := match_buyer(want); ms := extract(epoch from clock_timestamp() - t) * 1000;
  raise notice 'buyer matching: % ms, %', round(ms), r -> 'totals';
  if ms > 3000 then raise exception 'FAILED: buyer matching'; end if;
  for n in 1..20 loop
    insert into leads (id, full_name, phone, category) values (('60000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'Buyer ' || n, '012-70000' || lpad(n::text, 2, '0'), 'Buyer');
    insert into buyer_searches (lead_id, criteria, seen_at) values (('60000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, want, now() + interval '1 minute');
  end loop;
  t := clock_timestamp(); perform buyer_alerts(); ms := extract(epoch from clock_timestamp() - t) * 1000;
  raise notice 'alerts for 20 buyers: % ms', round(ms);
  if ms > 1000 then raise exception 'FAILED: buyer alerts'; end if;
end $$;
\timing on
select master_stats();
select length(duplicate_queue(20, 0)::text);
select length(agent_list('', false, 50, 0)::text);
select length(master_filter_options()::text);
rollback;
