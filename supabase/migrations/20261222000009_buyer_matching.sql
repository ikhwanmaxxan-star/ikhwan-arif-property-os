-- BUYER MATCHING AND DEMO MODE
--   * a listing that breaks a mandatory requirement is never returned as a match
--   * a mandatory fact the listing does not state is "unknown", kept apart for checking
--   * demo records live in the same tables but are only visible while demo mode is on, and real ones only while it is off

alter table public.users add column demo_mode boolean not null default false;
create function public.demo_on() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select demo_mode from public.users where id = (select auth.uid())), false)
$$;
grant update (demo_mode) on public.users to authenticated;
revoke execute on function public.demo_on() from public, anon;
grant execute on function public.demo_on() to authenticated, service_role;

do $do$
declare t text; d text;
begin
  foreach t in array array['master_listings','leads','properties','follow_up_tasks','calendar_events'] loop
    execute format('alter table public.%I add column demo boolean not null default false', t);
    execute format('alter table public.%I alter column demo set default public.demo_on()', t);
    execute format('drop policy "owner only" on public.%I', t);
    execute format('create policy "owner only" on public.%I for all to authenticated using (user_id = (select auth.uid()) and demo = (select public.demo_on())) with check (user_id = (select auth.uid()) and demo = (select public.demo_on()))', t);
  end loop;
  -- These two run with the function owner's rights, so they need the rule spelled out
  d := pg_get_functiondef('public.search_master(jsonb)'::regprocedure);
  if strpos(d, 'm.user_id = %L and m.archived = %L'', uid,') = 0 then raise exception 'search_master is not the expected version'; end if;
  execute replace(d, 'm.user_id = %L and m.archived = %L'', uid,', 'm.user_id = %L and m.demo = %L and m.archived = %L'', uid, public.demo_on(),');
  d := pg_get_functiondef('public.pair_listings()'::regprocedure);
  if strpos(d, 'where m.user_id = n.user_id and m.id <> n.id') = 0 then raise exception 'pair_listings is not the expected version'; end if;
  execute replace(d, 'where m.user_id = n.user_id and m.id <> n.id', 'where m.user_id = n.user_id and m.demo = n.demo and m.id <> n.id');
end $do$;
create index master_created on public.master_listings (user_id, created_at desc);

-- What a buyer asked for. criteria is the edited list of requirements from src/lib/buyer.ts
create table public.buyer_searches (
  lead_id uuid primary key,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  message text check (length(message) <= 4000),
  criteria jsonb not null check (jsonb_typeof(criteria) = 'object' and length(criteria::text) <= 20000),
  alerts boolean not null default true,
  seen_at timestamptz not null default now(),  -- listings added after this are "new" for the buyer
  updated_at timestamptz not null default now(),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade
);
create table public.buyer_shortlist (
  lead_id uuid not null,
  listing_id uuid not null,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (lead_id, listing_id),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade,
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index buyer_shortlist_listing on public.buyer_shortlist (listing_id);
alter table public.buyer_searches enable row level security;
alter table public.buyer_shortlist enable row level security;
create policy "owner only" on public.buyer_searches for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.buyer_shortlist for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.buyer_searches, public.buyer_shortlist from anon, authenticated;
grant select, insert, update, delete on public.buyer_searches, public.buyer_shortlist to authenticated;

-- One requirement as an SQL test on m: true, false, or null when the listing does not say.
-- It only writes text and reads no table; owner rights let it use master_term().
create function public.buyer_test(k text, v jsonb, rent boolean) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  price text := case when rent then 'm.rental_price' else 'm.asking_price' end;
  n numeric := case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end;
  hit text;
begin
  case k
    when 'price_max' then return format('%s <= %s', price, n);
    when 'price_min' then return format('%s >= %s', price, n);
    when 'bedrooms' then return format('m.bedrooms >= %s', n);
    when 'bathrooms' then return format('m.bathrooms >= %s', n);
    when 'parking' then return format('m.parking >= %s', n);
    when 'built_up' then return format('m.built_up_sqft >= %s', n);
    when 'land' then return format('m.land_sqft >= %s', n);
    when 'storeys' then return format('floor(m.storeys) = %s', n);
    when 'category' then return format('m.category = any (array(select jsonb_array_elements_text(%L::jsonb)))', v);
    when 'tenure', 'bumi_status', 'title_type', 'furnishing', 'renovation', 'lot_position' then
      return format('m.%I = any (array(select jsonb_array_elements_text(%L::jsonb)))', k, v);
    when 'location' then
      select string_agg(public.master_term(value, 'place_text'), ' or ') into hit from jsonb_array_elements(v);
      return format('case when %s then true when coalesce(m.area, m.city, m.district, m.project_name) is null then null else false end', hit);
    when 'exclude' then
      return format('not %s', public.master_term(v, 'search_text'));
    when 'lrt', 'mrt', 'school', 'hospital', 'gated', 'extended', 'vacant', 'keyword' then  -- an advertisement that is silent proves nothing
      return format('nullif(%s, false)', public.master_term(v, 'search_text'));
    else raise exception 'Unknown requirement' using errcode = '22023';
  end case;
end $$;

-- Candidates in three groups: "pass" meets every mandatory point, "check" breaks none but leaves some unstated,
-- "near" breaks exactly one, only slightly. Scores and explanations are worked out in the app from the same facts.
create function public.match_buyer(p jsonb, p_since timestamptz default null, p_limit int default 60) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  rent boolean := coalesce(p ->> 'txn' = 'For Rent', false);
  price text := case when rent then 'm.rental_price' else 'm.asking_price' end;
  r record; test text; miss text := ''; unk text := ''; pref text := '0'; near text := 'false'; result jsonb; slack text;
  lim int := least(greatest(coalesce(p_limit, 60), 1), 100);
begin
  if jsonb_typeof(p -> 'reqs') is distinct from 'array' or jsonb_array_length(p -> 'reqs') > 40 then raise exception 'Bad requirements' using errcode = '22023'; end if;
  for r in select x ->> 'key' as k, x ->> 'level' as lvl, x -> 'value' as v from jsonb_array_elements(p -> 'reqs') x where x ->> 'level' in ('must','prefer') loop
    if r.k = 'price_max' and coalesce((p ->> 'flex')::numeric, 0) > 0 then r.v := to_jsonb(round((r.v #>> '{}')::numeric * (1 + least((p ->> 'flex')::numeric, 50) / 100))); end if;
    test := public.buyer_test(r.k, r.v, rent);
    if test is null then raise exception 'Bad requirements' using errcode = '22023'; end if;
    if r.lvl = 'prefer' then pref := pref || format(' + coalesce((%s), false)::int', test); continue; end if;
    miss := miss || case when miss = '' then '' else ', ' end || format('case when not (%s) then %L end', test, r.k);
    unk := unk || case when unk = '' then '' else ', ' end || format('case when (%s) is null then %L end', test, r.k);
    slack := case r.k
      when 'price_max' then format('%s <= %s', price, (r.v #>> '{}')::numeric * 1.15)
      when 'bedrooms' then format('m.bedrooms = %s', (r.v #>> '{}')::numeric - 1)
      when 'bathrooms' then format('m.bathrooms = %s', (r.v #>> '{}')::numeric - 1)
      when 'built_up' then format('m.built_up_sqft >= %s', (r.v #>> '{}')::numeric * 0.85)
      when 'land' then format('m.land_sqft >= %s', (r.v #>> '{}')::numeric * 0.85)
      when 'location' then case when jsonb_typeof(p -> 'states') = 'array' then format('m.state = any (array(select jsonb_array_elements_text(%L::jsonb)))', p -> 'states') end
      when 'tenure' then 'true' when 'renovation' then 'true' when 'furnishing' then 'true' when 'lot_position' then 'true' when 'title_type' then 'true' end;
    if slack is not null then near := near || format(' or (s.miss[1] = %L and (%s))', r.k, slack); end if;
  end loop;
  execute format($q$
    with s0 as materialized (
      select m.id, array_remove(array[%1$s]::text[], null) as miss, array_remove(array[%2$s]::text[], null) as unk, (%3$s) as pref, m.listed_on, m.verified_at is not null and m.availability = 'Available' as sure
      from public.master_listings m
      where not m.archived and m.availability not in ('Sold','Rented','Withdrawn') and m.transaction_type in (%4$L, 'For Sale / Rent') and ($1 is null or m.created_at > $1)
    ), s1 as (
      select s.*, case when cardinality(s.miss) = 0 and cardinality(s.unk) = 0 then 'pass' when cardinality(s.miss) = 0 then 'check'
        when cardinality(s.miss) = 1 and cardinality(s.unk) = 0 and $1 is null and exists (select 1 from public.master_listings m where m.id = s.id and (%5$s)) then 'near' end as grp
      from s0 s
    ), s2 as (select *, row_number() over (partition by grp order by cardinality(unk), pref desc, sure desc, listed_on desc, id) as n, count(*) over (partition by grp) as total from s1 where grp is not null)
    select jsonb_build_object('totals', coalesce((select jsonb_object_agg(grp, total) from (select distinct grp, total from s2) t), '{}'),
      'rows', coalesce(jsonb_agg(jsonb_build_object('group', s2.grp, 'miss', s2.miss, 'unknown', s2.unk) || (to_jsonb(m) - 'match_keys' - 'search_text' - 'place_text' - 'user_id' - 'source_key')
        || jsonb_build_object('main_image_path', coalesce((select i.storage_path from public.property_images i where i.property_id = m.property_id order by i.is_main desc, i.sort_order limit 1),
          (select f.storage_path from public.master_photos f where f.listing_id = m.id order by f.created_at limit 1))) order by s2.n), '[]'))
    from s2 join public.master_listings m on m.id = s2.id where s2.n <= $2 $q$, miss, unk, pref, case when rent then 'For Rent' else 'For Sale' end, near) into result using p_since, lim;
  return result;
end $$;

-- New full matches for every active buyer with alerts on, newest listings first
create function public.buyer_alerts() returns jsonb
language plpgsql stable set search_path = '' as $$
declare r record; x jsonb; result jsonb := '[]';
begin
  for r in select b.lead_id, b.criteria, b.seen_at, l.full_name from public.buyer_searches b join public.leads l on l.id = b.lead_id
    where b.alerts and l.status not in ('Converted','Lost') order by l.updated_at desc limit 50 loop
    x := public.match_buyer(r.criteria, r.seen_at, 1);
    if coalesce((x -> 'totals' ->> 'pass')::int, 0) > 0 then
      result := result || jsonb_build_array(jsonb_build_object('lead_id', r.lead_id, 'name', r.full_name, 'count', (x -> 'totals' ->> 'pass')::int, 'top', x #> '{rows,0,title}'));
    end if;
  end loop;
  return result;
end $$;

-- Only fictional records are removed
create function public.clear_demo() returns void
language plpgsql set search_path = '' as $$
begin
  if not public.demo_on() then raise exception 'Demo mode is off' using errcode = '42501'; end if;
  delete from public.follow_up_tasks where demo; delete from public.calendar_events where demo;
  delete from public.leads where demo; delete from public.properties where demo; delete from public.master_listings where demo;
end $$;

revoke execute on function public.buyer_test(text, jsonb, boolean), public.match_buyer(jsonb, timestamptz, int), public.buyer_alerts(), public.clear_demo() from public, anon, authenticated;
grant execute on function public.buyer_test(text, jsonb, boolean), public.match_buyer(jsonb, timestamptz, int), public.buyer_alerts(), public.clear_demo() to authenticated;

-- Contact history and notes follow their lead, so fictional and real activity never appear together
do $do$
declare t text;
begin
  foreach t in array array['lead_activities','lead_notes'] loop
    execute format('drop policy "owner only" on public.%I', t);
    execute format('create policy "owner only" on public.%I for all to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.leads l where l.id = lead_id)) with check (user_id = (select auth.uid()) and exists (select 1 from public.leads l where l.id = lead_id))', t);
  end loop;
end $do$;
