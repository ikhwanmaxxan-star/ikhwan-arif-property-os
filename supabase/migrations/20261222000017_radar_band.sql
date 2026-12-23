-- BMV radar: NAPIC's open sales data for the whole team, a band (20% to 30% below), with anything cheaper or weakly supported listed apart, and fresh estimates every day

-- ---------------------------------------------------------------- completed sales NAPIC publishes, kept once and read by every member
alter table public.market_records add column shared boolean not null default false, add constraint shared_is_official check (not shared or (source = 'Transaction' and not demo));
create policy "official sales: team reads" on public.market_records for select to authenticated using (shared and not (select public.demo_on()));
create policy "official sales: never by hand" on public.market_records as restrictive for insert to authenticated with check (not shared);
create policy "official sales: never changed by hand" on public.market_records as restrictive for update to authenticated using (true) with check (not shared);
create table public.market_official (
  user_id uuid primary key references public.users (id) on delete cascade,
  version bigint not null, -- when NAPIC last published, as its page reports it
  records int not null,
  synced_at timestamptz not null default now(),
  checked_at timestamptz not null default now()
);
alter table public.market_official enable row level security;
create policy "team reads" on public.market_official for select to authenticated using (true);
revoke all on public.market_official from anon, authenticated;
grant select on public.market_official to authenticated;

create function public.team_owner() returns uuid
language sql stable security definer set search_path = '' as $$ select id from public.users where is_owner $$;

create function public.checked_official() returns void
language sql security definer set search_path = '' as $$ update public.market_official set checked_at = now() where user_id = (select auth.uid()) $$;

create function public.import_official(p_job uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; me uuid := (select auth.uid());
begin
  if not public.is_owner() or public.demo_on() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'Too many rows in one batch' using errcode = '22023'; end if;
  perform 1 from public.import_jobs where id = p_job and user_id = me and kind = 'Market Data' for update;
  if not found then raise exception 'Import not found' using errcode = 'P0002'; end if;
  insert into public.market_records (user_id, demo, shared, import_id, source, source_name, source_key, category, storeys, scheme, road, area, district, state, tenure, land_sqft, built_up_sqft, floor_level, price, dated)
    select distinct on (r.source_key) me, false, true, p_job, 'Transaction', 'NAPIC Open Sales Data', r.source_key, r.category, r.storeys, r.scheme, r.road, r.area, r.district, r.state, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated
    from jsonb_populate_recordset(null::public.market_records, p_rows) r
    on conflict (user_id, demo, source, source_key) do update set import_id = excluded.import_id, shared = true, source_name = excluded.source_name;
  get diagnostics n = row_count;
  update public.import_jobs set added = added + n where id = p_job;
  return n;
end $$;

-- Only a complete copy replaces the one before it
create function public.finish_official(p_job uuid, p_version bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; before int; me uuid := (select auth.uid());
begin
  if not public.is_owner() or public.demo_on() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  select count(*) into n from public.market_records where import_id = p_job and user_id = me and shared;
  select records into before from public.market_official where user_id = me;
  if n = 0 or n < coalesce(before, 0) / 2 then raise exception 'NAPIC sent less than expected. The sales you already have were kept.' using errcode = 'P0001'; end if;
  delete from public.market_records where user_id = me and shared and import_id is distinct from p_job;
  delete from public.import_jobs j where j.user_id = me and j.kind = 'Market Data' and j.source_channel = 'NAPIC Open Sales Data' and j.id <> p_job;
  insert into public.market_official values (me, p_version, n) on conflict (user_id) do update set version = excluded.version, records = excluded.records, synced_at = now(), checked_at = now();
  delete from public.valuations where true; -- every member's estimates are worked out again
  return n;
end $$;
revoke execute on function public.team_owner(), public.checked_official(), public.import_official(uuid, jsonb), public.finish_official(uuid, bigint) from public, anon, authenticated;
grant execute on function public.team_owner(), public.checked_official(), public.import_official(uuid, jsonb), public.finish_official(uuid, bigint) to authenticated;

-- The names one record goes by: the whole name first, then its parts. "VISTA MILLENNIUM-PUCHONG PERDANA" is also "Vista Millennium".
-- Doubled letters and a leading "Taman" are ignored, because ads spell and shorten freely.
create function public.place_names(p text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(k order by o), '{}') from (
    select k, min(o) as o from (
      select o, regexp_replace(regexp_replace(public.place_key(x), '([a-z])\1+', '\1', 'g'), '^taman(?=.{4})', '') as k
      from (select 0::bigint as o, p as x union all select t.o, t.x from regexp_split_to_table(p, '[-@(),/\[\]]') with ordinality t(x, o)) s
    ) n where length(k) >= case when o = 0 then 4 else 6 end group by k
  ) d
$$;
alter table public.market_records add column names text[] generated always as (public.place_names(scheme)) stored;
create index market_names on public.market_records using gin (names);
drop index public.market_scheme;
-- Every run of words in a title that could be a project name, written the same way
create function public.title_names(p text) returns text[]
language sql immutable set search_path = '' as $$
  with w as (select row_number() over (order by o) as i, k from (select o, public.place_key(x) as k from regexp_split_to_table(lower(p), '[^a-z0-9]+') with ordinality t(x, o)) q where k is not null)
  select coalesce(array_agg(distinct k), '{}') from (
    select regexp_replace(regexp_replace(string_agg(b.k, '' order by b.i), '([a-z])\1+', '\1', 'g'), '^taman(?=.{4})', '') as k
    from w a join generate_series(0, 6) n on true join w b on b.i between a.i and a.i + n group by a.i, n
  ) c where length(k) >= 6
$$;
create function public.place_near(a text, b text) returns boolean
language sql immutable set search_path = '' as $$ select a is null or b is null or position(a in b) > 0 or position(b in a) > 0 $$;

-- Sales or asking prices that resemble one listing: same project first, otherwise same area. Never wider than that.
create function public.comparables_of(l public.master_listings, p_source text)
returns table (id uuid, scheme text, road text, area text, category text, tenure text, land_sqft numeric, built_up_sqft numeric, floor_level text, price numeric, dated date, source_name text, source_url text, adjusted numeric, scope text, basis text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
declare g text; pk text; ak text; tk text; b text; size numeric; since date; found_n int := 0; who uuid[]; strata boolean; grps text[]; from_title boolean := false; v_names text[];
begin
  g := public.market_group(l.category, l.storeys); ak := public.place_key(coalesce(l.area, l.city));
  who := array[(select auth.uid()), public.team_owner()];
  -- A home with a floor area, no land and no stated type may still be found by its project
  if g is null and l.category is null and l.built_up_sqft is not null and l.land_sqft is null and l.storeys is null then g := 'Condo / apartment'; end if;
  if g is null then return; end if;
  strata := g in ('Condo / apartment','Flat'); -- ads and NAPIC do not agree on which is which
  grps := case when strata then array['Condo / apartment','Flat'] else array[g] end;
  if g in ('Condo / apartment','Flat','Office','Townhouse') then b := 'Built-up'; size := l.built_up_sqft;
  elsif l.land_sqft >= 200 then b := 'Land'; size := l.land_sqft; -- a smaller figure is acres or a side of the plot
  elsif g not like '% Land' then b := 'Built-up'; size := l.built_up_sqft; end if;
  if size is null then b := 'None'; end if;
  since := public.kl_today() - case when p_source = 'Asking' then 365 else 1095 end;
  pk := (public.place_names(l.project_name))[1];
  if pk is null then
    -- Most ads name the project only in the title: first name mentioned for a flat, longest for a house
    from_title := true; v_names := public.title_names(l.title); tk := regexp_replace(public.place_key(l.title), '([a-z])\1+', '\1', 'g');
    select n.k into pk from (
      select x.k, count(*) as c from public.market_records r cross join lateral unnest(case when strata then r.names[1:2] else r.names end) with ordinality x(k, o)
      where r.names && v_names and x.k = any (v_names) and r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.state = l.state and r.dated >= since
        and ((x.o = 1 and length(x.k) >= 10) or public.place_near(r.area_key, ak)) group by x.k
    ) n where n.k is distinct from regexp_replace(ak, '([a-z])\1+', '\1', 'g') and not (strata and n.k like 'bandar%')
    order by n.c < 3, case when strata then position(n.k in tk) end, length(n.k) desc, n.k limit 1;
  end if;
  if pk is not null then
    select count(*) into found_n from (select 1
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.names @> array[pk] and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and (not from_title or (r.names[1] = pk and length(pk) >= 10) or public.place_near(r.area_key, ak)) and (not strata or r.names[1:2] @> array[pk])
        and (b = 'None' or s.v between size * 0.75 and size * 1.25) and (l.source_url is null or r.source_url is distinct from l.source_url)
      limit 3) x;
  end if;
  if found_n >= 3 or (found_n > 0 and (strata or b = 'None' or ak is null)) then
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        case when b = 'None' then r.price else round(r.price * size / s.v, 0) end, 'Project'::text, b
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.names @> array[pk] and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and (not from_title or (r.names[1] = pk and length(pk) >= 10) or public.place_near(r.area_key, ak)) and (not strata or r.names[1:2] @> array[pk])
        and (b = 'None' or s.v between size * 0.75 and size * 1.25) and (l.source_url is null or r.source_url is distinct from l.source_url)
      order by r.dated desc, r.id limit 12;
  elsif length(ak) >= 3 and b <> 'None' and not strata then -- flats and condos in one area differ too much to stand in for each other
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        round(r.price * size / s.v, 0), 'Area'::text, b
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = g and r.area_key = ak and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and s.v between size * 0.8 and size * 1.2 and (l.source_url is null or r.source_url is distinct from l.source_url)
      order by r.dated desc, r.id limit 25;
  end if;
end $$;

create or replace function public.comparables(p_listing uuid, p_source text)
returns table (id uuid, scheme text, road text, area text, category text, tenure text, land_sqft numeric, built_up_sqft numeric, floor_level text, price numeric, dated date, source_name text, source_url text, adjusted numeric, scope text, basis text)
language sql stable set search_path = '' as $$ select c.* from public.master_listings m cross join lateral public.comparables_of(m, p_source) c where m.id = p_listing $$;

create function public.estimate_of(l public.master_listings, p_source text)
returns table (value numeric, low numeric, high numeric, n int, scope text, basis text, spread numeric, latest date, discount numeric, confidence text, reason text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
declare v record; w numeric;
begin
  select count(*)::int as n, percentile_cont(0.5) within group (order by c.adjusted) as mid, percentile_cont(0.25) within group (order by c.adjusted) as lo, percentile_cont(0.75) within group (order by c.adjusted) as hi,
    max(c.dated) as latest, max(c.scope) as scope, max(c.basis) as basis into v from public.comparables_of(l, p_source) c;
  if v.n < 3 then
    return query select null::numeric, null::numeric, null::numeric, v.n, null::text, null::text, null::numeric, null::date, null::numeric, null::text,
      case when public.market_group(l.category, l.storeys) is null then 'Type' when l.built_up_sqft is null and l.land_sqft is null then 'Size' else 'Records' end;
    return;
  end if;
  w := round(((v.hi - v.lo) / v.mid)::numeric, 3);
  return query select round(v.mid::numeric, -3), round(v.lo::numeric, -3), round(v.hi::numeric, -3), v.n, v.scope, v.basis, w, v.latest, round(((1 - l.asking_price / v.mid) * 100)::numeric, 1),
    case when v.scope = 'Project' and v.basis <> 'None' and v.n >= 5 and w <= 0.2 and v.latest >= public.kl_today() - 540 then 'High'
      when v.basis <> 'None' and ((v.scope = 'Project' and w <= 0.35) or (v.scope = 'Area' and v.n >= 10 and w <= 0.2)) then 'Medium' else 'Low' end, null::text;
end $$;

-- Estimates for advertisements that are only being looked at. Nothing is stored.
create function public.estimate_ads(p_rows jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 25 then raise exception 'Too many at once' using errcode = '22023'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(e) order by x.o), '[]') from jsonb_array_elements(p_rows) with ordinality x(v, o)
    cross join lateral public.estimate_of(jsonb_populate_record(null::public.master_listings, x.v), 'Transaction') e);
end $$;
revoke execute on function public.comparables_of(public.master_listings, text), public.estimate_of(public.master_listings, text), public.estimate_ads(jsonb) from public, anon, authenticated;
grant execute on function public.comparables_of(public.master_listings, text), public.estimate_of(public.master_listings, text), public.estimate_ads(jsonb) to authenticated;

create or replace function public.value_listings() returns jsonb
language plpgsql set search_path = '' as $$
declare l record; s text; total int; done int := 0; started timestamptz := clock_timestamp();
begin
  delete from public.valuations where created_at < (public.kl_today()::timestamp at time zone 'Asia/Kuala_Lumpur'); -- worked out afresh each day
  if not exists (select 1 from public.market_records) then return '{"left":0,"checked":0}'; end if;
  for l in
    select m.id, count(*) over () as left_n from public.radar_listings m
    where not exists (select 1 from public.valuations x where x.listing_id = m.id) order by m.asking_price limit 1500
  loop
    total := l.left_n;
    exit when done > 0 and clock_timestamp() - started > interval '3 seconds';
    foreach s in array array['Transaction','Asking'] loop
      insert into public.valuations (listing_id, source, value, low, high, n, scope, basis, spread, latest, discount, confidence, reason)
        select m.id, s, e.* from public.master_listings m cross join lateral public.estimate_of(m, s) e where m.id = l.id on conflict do nothing;
    end loop;
    done := done + 1;
  end loop;
  return jsonb_build_object('left', coalesce(total, 0) - done, 'checked', done);
end $$;

drop function public.radar_page(text, numeric, numeric, text[], text);
create function public.radar_page(p_tab text, p_discount numeric, p_price numeric, p_states text[], p_group text, p_most numeric default null) returns jsonb
language plpgsql stable set search_path = '' set enable_nestloop = off as $$ -- the planner expects one row here and would compare every listing with every estimate
declare res jsonb; v_most numeric := coalesce(p_most, 100);
begin
  with b as materialized (
    select m.id, m.asking_price, m.listed_on, t.value as tv, t.discount as td, t.confidence as tc, t.reason, a.value as av, a.discount as ad from public.radar_listings m
      left join public.valuations t on t.listing_id = m.id and t.source = 'Transaction' left join public.valuations a on a.listing_id = m.id and a.source = 'Asking'
    where m.asking_price <= p_price and (cardinality(p_states) = 0 or m.state = any (p_states)) and (p_group = '' or public.market_group(m.category, m.storeys) = p_group)
  ), k as (
    select b.*, case when tv is null then ad else td end as rank_by from b
    where case p_tab when 'asking' then tv is null and ad between p_discount and v_most when 'deeper' then coalesce(td, ad) > v_most or (td between p_discount and v_most and tc = 'Low') when 'none' then tv is null and av is null else td between p_discount and v_most and tc <> 'Low' end
    order by 9 desc nulls last, id limit 100
  )
  select jsonb_build_object(
    'records', jsonb_build_object('transactions', (select count(*) from public.market_records where source = 'Transaction'), 'asking', (select count(*) from public.market_records where source = 'Asking')),
    'counts', (select jsonb_build_object('checked', count(*), 'valued', count(tv), 'shortlist', count(*) filter (where td between p_discount and v_most and tc <> 'Low'), 'asking', count(*) filter (where tv is null and ad between p_discount and v_most), 'deeper', count(*) filter (where coalesce(td, ad) > v_most or (td between p_discount and v_most and tc = 'Low')),
      'none', count(*) filter (where tv is null and av is null), 'no_type', count(*) filter (where tv is null and reason = 'Type'), 'no_size', count(*) filter (where tv is null and reason = 'Size')) from b),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'property_id', m.property_id, 'title', m.title, 'project_name', m.project_name, 'area', m.area, 'city', m.city, 'state', m.state, 'category', m.category, 'storeys', m.storeys,
        'asking_price', m.asking_price, 'built_up_sqft', m.built_up_sqft, 'land_sqft', m.land_sqft, 'tenure', m.tenure, 'offer', m.offer, 'availability', m.availability, 'listed_on', m.listed_on, 'source_channel', m.source_channel,
        'sale', (select to_jsonb(v) from public.valuations v where v.listing_id = m.id and v.source = 'Transaction'), 'ask', (select to_jsonb(v) from public.valuations v where v.listing_id = m.id and v.source = 'Asking')) order by k.rank_by desc nulls last, k.id)
      from k join public.master_listings m on m.id = k.id), '[]')) into res;
  return res;
end $$;

-- Same limits as the radar opens with
create or replace function public.bmv_count() returns bigint
language sql stable set search_path = '' as $$
  select count(*) from public.valuations v where v.source = 'Transaction' and v.discount between 20 and 30 and v.confidence <> 'Low'
    and exists (select 1 from public.radar_listings m where m.id = v.listing_id and m.asking_price <= 1450000 offset 0)
$$;
revoke execute on function public.radar_page(text, numeric, numeric, text[], text, numeric) from public, anon, authenticated;
grant execute on function public.radar_page(text, numeric, numeric, text[], text, numeric) to authenticated;
revoke execute on function public.title_names(text), public.place_names(text), public.place_near(text, text) from public, anon, authenticated;
grant execute on function public.title_names(text), public.place_names(text), public.place_near(text, text) to authenticated;
