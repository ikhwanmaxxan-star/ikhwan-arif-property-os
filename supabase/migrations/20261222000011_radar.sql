-- BMV RADAR
--   * market_records holds completed sales (NAPIC) and portal asking prices. The two are never mixed in one estimate.
--   * valuations is worked out from them, one row per listing and source, and thrown away whenever either side changes
alter table public.users add column flip_costs jsonb check (jsonb_typeof(flip_costs) = 'object' and length(flip_costs::text) <= 2000);
grant update (flip_costs) on public.users to authenticated;
alter table public.import_jobs drop constraint import_jobs_kind_check,
  add constraint import_jobs_kind_check check (kind in ('CSV','Excel','JSON','Text','Telegram','Telegram Export','Submission','Market Data'));

-- What can be compared with what. Null means the type is too general to compare.
create function public.market_group(p_category text, p_storeys numeric) returns text
language sql immutable set search_path = '' as $$
  select case when p_category in ('Condominium','Apartment','Serviced Residence','Studio') then 'Condo / apartment' when p_category = 'Flat' then 'Flat'
    when p_category = 'Single Storey Terrace' or (p_category = 'Terrace House' and p_storeys < 2) then 'Single storey terrace'
    when p_category = 'Double Storey Terrace' or (p_category = 'Terrace House' and p_storeys < 3) then 'Double storey terrace'
    when p_category = 'Triple Storey Terrace' or (p_category = 'Terrace House' and p_storeys >= 3) then 'Triple storey terrace'
    when p_category in ('Townhouse','Semi-Detached','Bungalow','Office','Residential Land','Commercial Land','Industrial Land') then p_category
    when p_category = 'Shoplot' then 'Shop' when p_category in ('Factory','Warehouse','Industrial Property') then 'Factory / warehouse' end
$$;
-- The same place written in different ways: "Tmn Sri Muda", "TAMAN SERI MUDA"
create function public.place_key(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(p, '')), '\mtmn\M', 'taman', 'g'), '\msri\M', 'seri', 'g'), '\mbdr\M', 'bandar', 'g'),
    '\m(seksyen|section|seksen|sek)\M', 'seksyen', 'g'), '\m(bkt)\M', 'bukit', 'g'), '\m(kondominium|condominium|condo|apartments?|pangsapuri|apt|residences?|residensi|residency|serviced|servis|perdana servis)\M', '', 'g'), '[^a-z0-9]', '', 'g'), '')
$$;

create table public.market_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  demo boolean not null default public.demo_on(),
  source text not null check (source in ('Transaction','Asking')),
  source_name text not null check (length(btrim(source_name)) between 2 and 160),
  source_url text check (source_url ~* '^https?://' and length(source_url) <= 600),
  source_key text not null check (length(source_key) <= 100),
  import_id uuid,
  category text not null check (length(category) <= 60),
  storeys numeric(3,1) check (storeys between 1 and 9),
  scheme text check (length(scheme) <= 200),
  road text check (length(road) <= 200),
  area text check (length(area) <= 120),
  district text check (length(district) <= 120),
  state text not null check (state in ('Kuala Lumpur','Selangor','Negeri Sembilan')),
  tenure text check (tenure in ('Freehold','Leasehold')),
  land_sqft numeric(14,2) check (land_sqft > 0),
  built_up_sqft numeric(14,2) check (built_up_sqft > 0),
  floor_level text check (length(floor_level) <= 30),
  price numeric(14,2) not null check (price between 10000 and 1000000000),
  dated date not null,
  created_at timestamptz not null default now(),
  grp text generated always as (public.market_group(category, storeys)) stored,
  scheme_key text generated always as (public.place_key(scheme)) stored,
  area_key text generated always as (public.place_key(area)) stored,
  unique (user_id, demo, source, source_key),
  foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete cascade
);
create index market_scheme on public.market_records (user_id, source, grp, scheme_key, dated desc) where scheme_key is not null;
create index market_area on public.market_records (user_id, source, grp, area_key, dated desc) where area_key is not null;
create index market_import on public.market_records (import_id);

create table public.valuations (
  listing_id uuid not null,
  source text not null check (source in ('Transaction','Asking')),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  value numeric(14,2), low numeric(14,2), high numeric(14,2),
  n int not null default 0,
  scope text check (scope in ('Project','Area')),
  basis text check (basis in ('Built-up','Land','None')),
  spread numeric, latest date,
  confidence text check (confidence in ('High','Medium','Low')),
  discount numeric,  -- percent below the estimate; negative means above it
  reason text check (reason in ('Type','Size','Records')),
  created_at timestamptz not null default now(),
  primary key (listing_id, source),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index valuations_rank on public.valuations (user_id, source, discount desc);

alter table public.market_records enable row level security;
alter table public.valuations enable row level security;
create policy "owner only" on public.market_records for all to authenticated using (user_id = (select auth.uid()) and demo = (select public.demo_on())) with check (user_id = (select auth.uid()) and demo = (select public.demo_on()));
create policy "owner only" on public.valuations for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.market_records, public.valuations from anon, authenticated;
grant select, insert, update, delete on public.market_records, public.valuations to authenticated;

create function public.drop_valuations() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_level = 'ROW' then delete from public.valuations where listing_id = new.id; else delete from public.valuations where user_id = (select auth.uid()); end if;
  return null;
end $$;
create trigger a_drop_valuations after insert or update or delete on public.market_records for each statement execute function public.drop_valuations();
create trigger h_drop_valuations after update on public.master_listings for each row when (old.facts_at is distinct from new.facts_at) execute function public.drop_valuations();

-- Sales or asking prices that resemble one listing: same project first, otherwise same area. Never wider than that.
create function public.comparables(p_listing uuid, p_source text)
returns table (id uuid, scheme text, road text, area text, category text, tenure text, land_sqft numeric, built_up_sqft numeric, floor_level text, price numeric, dated date, source_name text, source_url text, adjusted numeric, scope text, basis text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
declare l public.master_listings; g text; pk text; ak text; b text; size numeric; since date; found_n int := 0;
begin
  select * into l from public.master_listings m where m.id = p_listing;
  g := public.market_group(l.category, l.storeys); pk := public.place_key(l.project_name); ak := public.place_key(coalesce(l.area, l.city));
  if g is null then return; end if;
  if g in ('Condo / apartment','Flat','Office','Townhouse') then b := 'Built-up'; size := l.built_up_sqft;
  elsif l.land_sqft > 0 then b := 'Land'; size := l.land_sqft;
  elsif g not like '% Land' then b := 'Built-up'; size := l.built_up_sqft; end if;
  if size is null then b := 'None'; end if;
  since := public.kl_today() - case when p_source = 'Asking' then 365 else 1095 end;
  if length(pk) >= 4 then
    select count(*) into found_n from (select 1 from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = (select auth.uid()) and r.source = p_source and r.grp = g and r.scheme_key = pk and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and (b = 'None' or s.v between size * 0.75 and size * 1.25) and (l.source_url is null or r.source_url is distinct from l.source_url) limit 3) x;
  end if;
  if found_n >= 3 or (found_n > 0 and (b = 'None' or ak is null)) then
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        case when b = 'None' then r.price else round(r.price * size / s.v, 0) end, 'Project'::text, b
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = (select auth.uid()) and r.source = p_source and r.grp = g and r.scheme_key = pk and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and (b = 'None' or s.v between size * 0.75 and size * 1.25) and (l.source_url is null or r.source_url is distinct from l.source_url)
      order by r.dated desc, r.id limit 12;
  elsif length(ak) >= 3 and b <> 'None' then
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        round(r.price * size / s.v, 0), 'Area'::text, b
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = (select auth.uid()) and r.source = p_source and r.grp = g and r.area_key = ak and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and s.v between size * 0.8 and size * 1.2 and (l.source_url is null or r.source_url is distinct from l.source_url)
      order by r.dated desc, r.id limit 25;
  end if;
end $$;

-- Listings the radar can look at: for sale, priced, still on offer, in the three states, not farm land
create view public.radar_listings with (security_invoker = true) as
  select * from public.master_listings m
  where m.transaction_type <> 'For Rent' and m.asking_price > 0 and not m.archived and m.availability not in ('Sold','Rented','Withdrawn')
    and m.state in ('Kuala Lumpur','Selangor','Negeri Sembilan') and coalesce(m.category, '') <> 'Agricultural Land';
revoke all on public.radar_listings from anon, authenticated;
grant select on public.radar_listings to authenticated;

-- Values listings that have no estimate yet, for about three seconds at a time
create function public.value_listings() returns jsonb
language plpgsql set search_path = '' as $$
declare l record; s text; v record; total int; done int := 0; started timestamptz := clock_timestamp();
begin
  delete from public.valuations where created_at < now() - interval '7 days'; -- comparables grow old
  if not exists (select 1 from public.market_records) then return '{"left":0,"checked":0}'; end if;
  for l in
    select m.id, m.asking_price, m.category, m.storeys, m.built_up_sqft, m.land_sqft, count(*) over () as left_n from public.radar_listings m
    where not exists (select 1 from public.valuations x where x.listing_id = m.id) order by m.asking_price limit 1500
  loop
    total := l.left_n;
    exit when done > 0 and clock_timestamp() - started > interval '3 seconds';
    foreach s in array array['Transaction','Asking'] loop
      select count(*)::int as n, percentile_cont(0.5) within group (order by c.adjusted) as mid, percentile_cont(0.25) within group (order by c.adjusted) as lo, percentile_cont(0.75) within group (order by c.adjusted) as hi,
        max(c.dated) as latest, max(c.scope) as scope, max(c.basis) as basis into v from public.comparables(l.id, s) c;
      if v.n < 3 then
        insert into public.valuations (listing_id, source, n, reason) values (l.id, s, v.n, case when public.market_group(l.category, l.storeys) is null then 'Type' when l.built_up_sqft is null and l.land_sqft is null then 'Size' else 'Records' end)
          on conflict do nothing;
      else
        insert into public.valuations (listing_id, source, value, low, high, n, scope, basis, spread, latest, discount, confidence)
          select l.id, s, round(v.mid::numeric, -3), round(v.lo::numeric, -3), round(v.hi::numeric, -3), v.n, v.scope, v.basis, x.spread, v.latest, round(((1 - l.asking_price / v.mid) * 100)::numeric, 1),
            case when v.scope = 'Project' and v.basis <> 'None' and v.n >= 5 and x.spread <= 0.2 and v.latest >= public.kl_today() - 540 then 'High'
              when v.basis <> 'None' and ((v.scope = 'Project' and x.spread <= 0.35) or (v.scope = 'Area' and v.n >= 10 and x.spread <= 0.2)) then 'Medium' else 'Low' end
          from (select round(((v.hi - v.lo) / v.mid)::numeric, 3) as spread) x
          on conflict do nothing;
      end if;
    end loop;
    done := done + 1;
  end loop;
  return jsonb_build_object('left', coalesce(total, 0) - done, 'checked', done);
end $$;

create function public.radar_page(p_tab text, p_discount numeric, p_price numeric, p_states text[], p_group text) returns jsonb
language plpgsql stable set search_path = '' set enable_nestloop = off as $$ -- the planner expects one row here and would compare every listing with every estimate
declare res jsonb;
begin
  with b as materialized (
    select m.id, m.asking_price, m.listed_on, t.value as tv, t.discount as td, t.reason, a.value as av, a.discount as ad from public.radar_listings m
      left join public.valuations t on t.listing_id = m.id and t.source = 'Transaction' left join public.valuations a on a.listing_id = m.id and a.source = 'Asking'
    where m.asking_price <= p_price and (cardinality(p_states) = 0 or m.state = any (p_states)) and (p_group = '' or public.market_group(m.category, m.storeys) = p_group)
  ), k as (
    select b.*, case when tv is null then ad else td end as rank_by from b
    where case p_tab when 'asking' then tv is null and ad >= p_discount when 'none' then tv is null and av is null else td >= p_discount end
    order by 9 desc nulls last, id limit 100
  )
  select jsonb_build_object(
    'records', jsonb_build_object('transactions', (select count(*) from public.market_records where source = 'Transaction'), 'asking', (select count(*) from public.market_records where source = 'Asking')),
    'counts', (select jsonb_build_object('checked', count(*), 'valued', count(tv), 'shortlist', count(*) filter (where td >= p_discount), 'asking', count(*) filter (where tv is null and ad >= p_discount),
      'none', count(*) filter (where tv is null and av is null), 'no_type', count(*) filter (where tv is null and reason = 'Type'), 'no_size', count(*) filter (where tv is null and reason = 'Size')) from b),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'property_id', m.property_id, 'title', m.title, 'project_name', m.project_name, 'area', m.area, 'city', m.city, 'state', m.state, 'category', m.category, 'storeys', m.storeys,
        'asking_price', m.asking_price, 'built_up_sqft', m.built_up_sqft, 'land_sqft', m.land_sqft, 'tenure', m.tenure, 'offer', m.offer, 'availability', m.availability, 'listed_on', m.listed_on, 'source_channel', m.source_channel,
        'sale', (select to_jsonb(v) from public.valuations v where v.listing_id = m.id and v.source = 'Transaction'), 'ask', (select to_jsonb(v) from public.valuations v where v.listing_id = m.id and v.source = 'Asking')) order by k.rank_by desc nulls last, k.id)
      from k join public.master_listings m on m.id = k.id), '[]')) into res;
  return res;
end $$;

create function public.import_market(p_job uuid, p_rows jsonb, p_failed int) returns int
language plpgsql set search_path = '' as $$
declare n int; total int := jsonb_array_length(p_rows);
begin
  if total > 1000 then raise exception 'Too many rows in one batch' using errcode = '22023'; end if;
  perform 1 from public.import_jobs where id = p_job and kind = 'Market Data' for update;
  if not found then raise exception 'Import not found' using errcode = 'P0002'; end if;
  insert into public.market_records (import_id, source, source_name, source_url, source_key, category, storeys, scheme, road, area, district, state, tenure, land_sqft, built_up_sqft, floor_level, price, dated)
    select p_job, r.source, r.source_name, r.source_url, r.source_key, r.category, r.storeys, r.scheme, r.road, r.area, r.district, r.state, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated
    from jsonb_populate_recordset(null::public.market_records, p_rows) r on conflict (user_id, demo, source, source_key) do nothing;
  get diagnostics n = row_count;
  update public.import_jobs set added = added + n, repeated = repeated + total - n, failed = failed + greatest(p_failed, 0) where id = p_job;
  return n;
end $$;

create or replace function public.clear_demo() returns void
language plpgsql set search_path = '' as $$
begin
  if not public.demo_on() then raise exception 'Demo mode is off' using errcode = '42501'; end if;
  delete from public.follow_up_tasks where demo; delete from public.calendar_events where demo; delete from public.wanted_posts where demo; delete from public.market_records where demo;
  delete from public.leads where demo; delete from public.properties where demo; delete from public.master_listings where demo;
end $$;

revoke execute on function public.market_group(text, numeric), public.place_key(text), public.drop_valuations(), public.comparables(uuid, text), public.value_listings(), public.radar_page(text, numeric, numeric, text[], text), public.import_market(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.market_group(text, numeric), public.place_key(text), public.comparables(uuid, text), public.value_listings(), public.radar_page(text, numeric, numeric, text[], text), public.import_market(uuid, jsonb, int) to authenticated;
