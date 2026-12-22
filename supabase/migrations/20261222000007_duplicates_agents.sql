-- DUPLICATES, AGENTS AND AVAILABILITY
--   * listings that look like the same property are paired for review; nothing is ever merged or removed
--   * two units in one condominium stay separate until the owner says they are the same
--   * agents are recognised by phone number, whatever format it was typed in

alter table public.master_listings
  add column agent_key text generated always as (nullif(public.normalize_phone(agent_phone), '')) stored,
  add column asked_at timestamptz,
  add column match_keys text[] not null default '{}';
create index master_agent on public.master_listings (user_id, agent_key) where agent_key is not null;
create index master_match on public.master_listings using gin (match_keys);

-- What the owner writes about an agent
create table public.agents (
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  phone_key text not null check (phone_key ~ '^[0-9]{6,15}$'),
  note text not null check (length(btrim(note)) between 1 and 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, phone_key)
);

-- listing_id is always the later one of the two, so a pair is stored once
create table public.master_pairs (
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  other_id uuid not null,
  status text not null default 'Suspected' check (status in ('Suspected','Same','Different')),
  score int not null default 0,
  reasons text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (listing_id, other_id),
  check (listing_id <> other_id),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade,
  foreign key (other_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index master_pairs_other on public.master_pairs (other_id);
create index master_pairs_open on public.master_pairs (user_id, listing_id) where status = 'Suspected';

alter table public.agents enable row level security;
alter table public.master_pairs enable row level security;
create policy "owner only" on public.agents for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.master_pairs for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.agents, public.master_pairs from anon, authenticated;
grant select, insert, update, delete on public.agents, public.master_pairs to authenticated;

-- ---------------------------------------------------------------- finding duplicates
-- Listings are compared only when they share a key. Sizes fall in two overlapping steps of 20 sqft, so 1,050 still meets 1,055.
create function public.set_match_keys() returns trigger
language plpgsql set search_path = '' as $$
declare
  project text := public.normalize_text(new.project_name); title text := public.normalize_text(new.title); area text := public.normalize_text(new.area);
  street text := public.normalize_text(new.street); address text := public.normalize_text(new.full_address);
  wording text := public.normalize_text(regexp_replace(coalesce(new.description, ''), '(\+?6?0\d[\d -]{7,11}\d)|(https?://\S+)', '', 'g'));
  price text := case when new.transaction_type = 'For Rent' then 'r' || new.rental_price else 's' || new.asking_price end;
  size numeric := coalesce(new.built_up_sqft, new.land_sqft); step text; numbered text; k text[] := '{}';
begin
  if length(wording) >= 80 then k := k || ('d:' || md5(wording)); end if;
  -- An address identifies one property only when it has the house or unit number
  numbered := case when coalesce(new.category, '') in ('Condominium','Apartment','Serviced Residence','Flat','Studio','Office','')
    then '[a-z0-9]+-[a-z0-9]*\d+-\d+|\m\d+-\d+' else '^\s*(no\.?\s*|lot\s*|unit\s*)?[a-z]?-?\d' end;
  if length(address) >= 12 and new.full_address ~* numbered then k := k || ('a:' || address); end if;
  if size is not null then
    foreach step in array array['0' || floor(size / 20), '1' || floor((size + 10) / 20)] loop
      if length(project) >= 4 then k := k || ('p:' || project || step); end if;
      if length(title) >= 8 then k := k || ('t:' || title || step); end if;
      if length(street) >= 6 then k := k || ('s:' || street || step); end if;
      if length(area) >= 3 and price is not null then k := k || ('y:' || area || price || ':' || step); end if;
    end loop;
    if length(area) >= 3 and new.built_up_sqft is not null and new.land_sqft is not null then k := k || ('x:' || area || round(new.built_up_sqft) || ':' || round(new.land_sqft)); end if;
  end if;
  if length(project) >= 4 and price is not null then k := k || ('q:' || project || price); end if;
  new.match_keys := k;
  return new;
end $$;
create trigger c_keys before insert or update on public.master_listings for each row execute function public.set_match_keys();

-- Runs once per statement, so an import of hundreds of rows is matched together
-- (Postgres overestimates array overlaps, and would read the whole table instead of the index on match_keys.)
create function public.pair_listings() returns trigger
language plpgsql security definer set search_path = '' set enable_seqscan = off as $$
declare ids uuid[];
begin
  if tg_op = 'INSERT' then select array_agg(id) into ids from fresh where match_keys <> '{}';
  else
    select array_agg(n.id) into ids from fresh n join stale o using (id)
      where (n.match_keys, n.transaction_type, n.asking_price, n.rental_price, n.bedrooms, n.built_up_sqft, n.land_sqft, n.floor_level, n.lot_position, n.agent_key, n.archived)
        is distinct from (o.match_keys, o.transaction_type, o.asking_price, o.rental_price, o.bedrooms, o.built_up_sqft, o.land_sqft, o.floor_level, o.lot_position, o.agent_key, o.archived);
    delete from public.master_pairs where status = 'Suspected' and (listing_id = any (ids) or other_id = any (ids));
  end if;
  if ids is null then return null; end if;
  insert into public.master_pairs (user_id, listing_id, other_id, score, reasons)
  select n.user_id, case when (n.created_at, n.id) > (x.created_at, x.id) then n.id else x.id end, case when (n.created_at, n.id) > (x.created_at, x.id) then x.id else n.id end, x.score, x.reasons
  from public.master_listings n
  cross join lateral (
    select c.id, c.created_at, c.score, c.reasons from (
      select m.id, m.created_at, s.strong or p.close as ok,
        (case when s.wording then 40 else 0 end) + (case when s.address then 50 else 0 end) + (case when p.same then 20 else 0 end) + (case when z.size then 15 else 0 end)
          + (case when z.project then 10 else 0 end) + (case when m.agent_key = n.agent_key then 15 else 0 end) + (case when m.bedrooms = n.bedrooms then 5 else 0 end) as score,
        array_remove(array[case when s.address then 'Same address' end, case when s.wording then 'Same wording' end, case when z.project then 'Same project' end,
          case when not z.project and lower(m.area) = lower(n.area) then 'Same area' end, case when z.size then 'Same size' end,
          case when p.same then 'Same price' end, case when m.bedrooms = n.bedrooms then 'Same bedrooms' end, case when m.agent_key = n.agent_key then 'Same agent' end], null) as reasons
      from public.master_listings m
      cross join lateral (select exists (select 1 from unnest(m.match_keys) k where k like 'd:%' and k = any (n.match_keys)) as wording,
        exists (select 1 from unnest(m.match_keys) k where k like 'a:%' and k = any (n.match_keys)) as address) s0
      cross join lateral (select s0.wording, s0.address, s0.wording or s0.address as strong) s
      cross join lateral (select coalesce(case when m.transaction_type <> 'For Rent' and n.transaction_type <> 'For Rent' then abs(m.asking_price - n.asking_price) <= 0.15 * greatest(m.asking_price, n.asking_price)
          else abs(m.rental_price - n.rental_price) <= 0.15 * greatest(m.rental_price, n.rental_price) end, true) as close,
        coalesce(case when m.transaction_type <> 'For Rent' and n.transaction_type <> 'For Rent' then m.asking_price = n.asking_price else m.rental_price = n.rental_price end, false) as same) p
      cross join lateral (select coalesce(abs(m.built_up_sqft - n.built_up_sqft) <= 10, abs(m.land_sqft - n.land_sqft) <= 10, false) as size,
        coalesce(lower(m.project_name) = lower(n.project_name), false) as project) z
      where m.user_id = n.user_id and m.id <> n.id and not m.archived and m.match_keys && n.match_keys
        -- a fact that both state and that differs means two different units
        and (m.transaction_type = n.transaction_type or 'For Sale / Rent' in (m.transaction_type, n.transaction_type))
        and coalesce(m.bedrooms = n.bedrooms, true) and coalesce(lower(m.floor_level) = lower(n.floor_level), true) and coalesce(m.lot_position = n.lot_position, true)
        and coalesce(abs(m.built_up_sqft - n.built_up_sqft) <= 0.03 * greatest(m.built_up_sqft, n.built_up_sqft), true)
        and coalesce(abs(m.land_sqft - n.land_sqft) <= 0.03 * greatest(m.land_sqft, n.land_sqft), true)
    ) c where c.ok order by c.score desc, c.created_at desc, c.id limit 10
  ) x
  where n.id = any (ids) and not n.archived
  on conflict (listing_id, other_id) do nothing;  -- the owner's earlier decisions stay
  return null;
end $$;
create trigger f_pair_new after insert on public.master_listings referencing new table as fresh for each statement execute function public.pair_listings();
create trigger f_pair_changed after update on public.master_listings referencing new table as fresh old table as stale for each statement execute function public.pair_listings();

-- The owner's decision. "Same" joins the whole group; "different" separates it. Works for listings that were never suspected, too.
create function public.decide_match(p_listing uuid, p_others uuid[], p_same boolean) returns void
language plpgsql set search_path = '' as $$
declare mine uuid[]; theirs uuid[];
begin
  if (select count(*) from public.master_listings where id = p_listing or id = any (p_others)) <> cardinality(p_others) + 1 or p_listing = any (p_others) or cardinality(p_others) not between 1 and 50 then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
  select array_agg(distinct x) || p_listing into mine from public.master_pairs p, unnest(array[p.listing_id, p.other_id]) x where p.status = 'Same' and p_listing in (p.listing_id, p.other_id) and x <> p_listing;
  mine := coalesce(mine, array[p_listing]);
  select array_agg(distinct x) into theirs from (select unnest(p_others) as x union
    select unnest(array[p.listing_id, p.other_id]) from public.master_pairs p where p.status = 'Same' and (p.listing_id = any (p_others) or p.other_id = any (p_others))) t;
  if p_same then
    mine := array(select distinct unnest(mine || theirs)); theirs := mine;
  else
    mine := array(select unnest(mine) except select unnest(p_others));
    if theirs && mine then theirs := p_others; end if;  -- taking listings out of a group they were in
  end if;
  insert into public.master_pairs (user_id, listing_id, other_id, status)
  select distinct a.user_id, case when (a.created_at, a.id) > (b.created_at, b.id) then a.id else b.id end, case when (a.created_at, a.id) > (b.created_at, b.id) then b.id else a.id end,
    case when p_same then 'Same' else 'Different' end
  from public.master_listings a join public.master_listings b on b.id = any (theirs) and b.id <> a.id where a.id = any (mine)
  on conflict (listing_id, other_id) do update set status = excluded.status;
end $$;

-- One page of listings that still need a decision, strongest first
create function public.duplicate_queue(p_limit int, p_offset int) returns jsonb
language sql stable set search_path = '' as $$
  with open as (
    select p.listing_id, p.other_id, p.score, p.reasons from public.master_pairs p
    join public.master_listings a on a.id = p.listing_id join public.master_listings b on b.id = p.other_id
    where p.status = 'Suspected' and not a.archived and not b.archived
  ), groups as (select listing_id, max(score) as score from open group by listing_id),
  page as (select * from groups order by score desc, listing_id limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0))
  select jsonb_build_object('total', (select count(*) from groups), 'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.listing_id, 'score', g.score, 'matches',
    (select jsonb_agg(jsonb_build_object('id', o.other_id, 'reasons', o.reasons) order by o.score desc, o.other_id) from open o where o.listing_id = g.listing_id)) order by g.score desc, g.listing_id) from page g), '[]'))
$$;

-- ---------------------------------------------------------------- agents
create function public.agent_list(p_query text, p_due boolean, p_limit int, p_offset int) returns jsonb
language sql stable set search_path = '' as $$
  with a as (
    select m.agent_key as key,
      (array_agg(m.agent_name order by m.listed_on desc, m.id) filter (where m.agent_name is not null))[1] as name,
      (array_agg(m.agency_name order by m.listed_on desc, m.id) filter (where m.agency_name is not null))[1] as agency,
      (array_agg(m.agent_ren order by m.listed_on desc, m.id) filter (where m.agent_ren is not null))[1] as ren,
      (array_agg(m.agent_phone order by m.listed_on desc, m.id))[1] as phone,
      count(*) as listings, max(m.asked_at) as asked_at, max(m.listed_on) as latest,
      count(*) filter (where m.property_id is null and (m.availability in ('Unverified','Recheck Required') or (m.availability in ('Available','Reserved') and m.verified_at < now() - interval '14 days'))) as due,
      count(*) filter (where m.property_id is null and m.asked_at > coalesce(m.verified_at, '-infinity') and m.availability not in ('Sold','Rented','Withdrawn')) as waiting
    from public.master_listings m where m.agent_key is not null and m.property_id is null and not m.archived group by m.agent_key
  ), hit as (
    select * from a where (not p_due or due > 0) and (coalesce(p_query, '') = '' or strpos(lower(concat_ws(' ', name, agency, ren)), lower(p_query)) > 0
      or (length(regexp_replace(p_query, '\D', '', 'g')) >= 4 and strpos(key, regexp_replace(regexp_replace(p_query, '\D', '', 'g'), '^0', '')) > 0))
  )
  select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((select jsonb_agg(to_jsonb(h) order by h.due desc, h.listings desc, h.key)
    from (select * from hit order by due desc, listings desc, key limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) h), '[]'))
$$;

revoke execute on function public.set_match_keys(), public.pair_listings(), public.decide_match(uuid, uuid[], boolean), public.duplicate_queue(int, int),
  public.agent_list(text, boolean, int, int) from public, anon, authenticated;
grant execute on function public.decide_match(uuid, uuid[], boolean), public.duplicate_queue(int, int), public.agent_list(text, boolean, int, int) to authenticated;

-- Confirming that a unit is still available is part of its history, even when the status stays the same
create or replace function public.log_master_listing() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.asking_price is not null and (tg_op = 'INSERT' or new.asking_price is distinct from old.asking_price) then
    insert into public.master_price_history (user_id, listing_id, price_type, price) values (new.user_id, new.id, 'Sale', new.asking_price);
  end if;
  if new.rental_price is not null and (tg_op = 'INSERT' or new.rental_price is distinct from old.rental_price) then
    insert into public.master_price_history (user_id, listing_id, price_type, price) values (new.user_id, new.id, 'Rent', new.rental_price);
  end if;
  if tg_op = 'INSERT' or new.availability <> old.availability or new.verified_at is distinct from old.verified_at then
    insert into public.master_availability_history (user_id, listing_id, availability) values (new.user_id, new.id, new.availability);
  end if;
  return null;
end $$;

-- Listings saved before this file get their keys and pairs
update public.master_listings set title = title;

-- Same search as before, plus: needs checking, waiting for a reply, one agent, and how many confirmed duplicates
create or replace function public.search_master(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  base text; w text; place text; ord text; k text; t jsonb; total bigint; rows jsonb;
  price text := case when p ->> 'txn' = 'For Rent' then 'm.rental_price' else 'm.asking_price' end;
  main_price text := 'case when m.transaction_type = ''For Rent'' then m.rental_price else m.asking_price end';
  fuzzy boolean := false; terms jsonb := coalesce(p -> 'terms', '[]');
  lim int := least(greatest(coalesce((p ->> 'limit')::int, 24), 1), 100);
  off int := least(greatest(coalesce((p ->> 'offset')::int, 0), 0), 1000000);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  base := format('m.user_id = %L and m.archived = %L', uid, coalesce((p ->> 'archived')::boolean, false));

  foreach k in array array['category','state','district','area','project_name','tenure','title_type','bumi_status','furnishing','renovation',
    'lot_position','coa_status','ad_permission','availability','kind','source_channel'] loop
    if jsonb_typeof(p -> k) = 'array' and jsonb_array_length(p -> k) > 0 then
      base := base || format(' and m.%I = any (array(select jsonb_array_elements_text(%L::jsonb)))', k, p -> k);
    end if;
  end loop;
  if p ->> 'txn' in ('For Sale','For Rent') then
    base := base || format(' and m.transaction_type in (%L, ''For Sale / Rent'')', p ->> 'txn');
  end if;
  foreach k in array array['built_up_sqft','land_sqft','bedrooms','bathrooms','storeys'] loop
    if p ? (k || '_min') then base := base || format(' and m.%I >= %s', k, (p ->> (k || '_min'))::numeric); end if;
    if p ? (k || '_max') then base := base || format(' and m.%I <= %s', k, (p ->> (k || '_max'))::numeric); end if;
  end loop;
  if p ? 'price_min' then base := base || format(' and %s >= %s', price, (p ->> 'price_min')::numeric); end if;
  if p ? 'price_max' then base := base || format(' and %s <= %s', price, (p ->> 'price_max')::numeric); end if;
  if p ? 'size_min' or p ? 'size_max' then  -- built-up or land, when the search does not say which
    base := base || format(' and (m.built_up_sqft between %1$s and %2$s or m.land_sqft between %1$s and %2$s)',
      coalesce((p ->> 'size_min')::numeric, 0), coalesce((p ->> 'size_max')::numeric, 99999999999));
  end if;
  if p ? 'days' then base := base || format(' and m.listed_on > %L::date', public.kl_today() - (p ->> 'days')::int); end if;
  if (p ->> 'owner_direct')::boolean then base := base || ' and m.owner_direct'; end if;
  if (p ->> 'favourite')::boolean then base := base || ' and m.is_favourite'; end if;
  if (p ->> 'review')::boolean then base := base || ' and m.review_note is not null'; end if;
  if p ? 'import_id' then base := base || format(' and m.import_id = %L::uuid', p ->> 'import_id'); end if;
  if (p ->> 'due')::boolean then base := base || ' and m.property_id is null and (m.availability in (''Unverified'',''Recheck Required'') or (m.availability in (''Available'',''Reserved'') and m.verified_at < now() - interval ''14 days''))'; end if;
  if (p ->> 'waiting')::boolean then base := base || ' and m.property_id is null and m.asked_at > coalesce(m.verified_at, ''-infinity'') and m.availability not in (''Sold'',''Rented'',''Withdrawn'')'; end if;
  if p ? 'agent' then base := base || format(' and m.agent_key = %L', p ->> 'agent'); end if;
  if (p ->> 'dropped')::boolean then base := base || format(' and m.previous_price > %s', main_price); end if;

  loop
    w := base; place := '';
    for t in select value from jsonb_array_elements(coalesce(p -> 'places', '[]')) loop  -- must be the location itself
      w := w || ' and ' || public.master_term(t, 'place_text');
    end loop;
    for t in select value from jsonb_array_elements(terms) loop
      w := w || ' and ' || public.master_term(t, 'search_text');
      place := place || case when place = '' then '' else ' and ' end || public.master_term(t, 'place_text');
    end loop;
    execute 'select count(*) from public.master_listings m where ' || w into total;
    exit when total > 0 or fuzzy or place = '';
    t := public.correct_terms(uid, terms);  -- nothing matched as typed: try close spellings
    exit when t is null;
    terms := t;
    fuzzy := true;
  end loop;

  ord := case p ->> 'sort'
    when 'price_asc' then case when p ->> 'txn' = 'For Rent' then price else main_price end || ' asc nulls last'
    when 'price_desc' then case when p ->> 'txn' = 'For Rent' then price else main_price end || ' desc nulls last'
    when 'size_asc' then 'coalesce(m.built_up_sqft, m.land_sqft) asc nulls last'
    when 'size_desc' then 'coalesce(m.built_up_sqft, m.land_sqft) desc nulls last'
    when 'psf_asc' then 'm.price_per_sqft asc nulls last'
    when 'oldest' then 'm.listed_on asc'
    when 'newest' then 'm.listed_on desc'
    -- best match: the place itself before listings that only mention it
    else case when place = '' then '' else '(' || place || ') desc, ' end || 'm.listed_on desc' end;
  execute format('select coalesce(jsonb_agg(to_jsonb(r)), ''[]'') from (
      select m.id, m.code, m.property_id, m.kind, m.title, m.project_name, m.category, m.transaction_type, m.area, m.city, m.state,
        m.built_up_sqft, m.land_sqft, m.land_dimensions, m.bedrooms, m.bathrooms, m.parking, m.tenure, m.furnishing, m.lot_position,
        m.asking_price, m.rental_price, m.previous_price, m.price_per_sqft, m.agent_name, m.agent_phone, m.owner_direct, m.coa_status,
        m.ad_permission, m.availability, m.source_channel, m.source_url, m.listed_on, m.is_favourite, m.archived,
        (select count(*) from public.master_pairs d where d.status = ''Same'' and (d.listing_id = m.id or d.other_id = m.id)) as same_count,
        (select i.storage_path from public.property_images i where i.property_id = m.property_id
          order by i.is_main desc, i.sort_order limit 1) as main_image_path
      from public.master_listings m where %s order by %s, m.id limit %s offset %s) r', w, ord, lim, off) into rows;
  return jsonb_build_object('total', total, 'fuzzy', fuzzy, 'rows', rows);
end $$;

create or replace function public.master_stats() returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'total', count(*),
    'today', count(*) filter (where listed_on = d.today),
    'week', count(*) filter (where listed_on > d.today - 7),
    'available', count(*) filter (where availability = 'Available'),
    'due', count(*) filter (where m.property_id is null and (m.availability in ('Unverified','Recheck Required') or (m.availability in ('Available','Reserved') and m.verified_at < now() - interval '14 days'))),
    'waiting', count(*) filter (where m.property_id is null and m.asked_at > coalesce(m.verified_at, '-infinity') and m.availability not in ('Sold','Rented','Withdrawn')),
    'duplicates', (select count(distinct p.listing_id) from public.master_pairs p join public.master_listings a on a.id = p.listing_id
      join public.master_listings b on b.id = p.other_id where p.status = 'Suspected' and not a.archived and not b.archived),
    'coa', count(*) filter (where coa_status = 'COA Allowed'),
    'ad_allowed', count(*) filter (where ad_permission = 'Allowed' and availability = 'Available'),
    'review', count(*) filter (where review_note is not null),
    'dropped', count(*) filter (where previous_price > case when transaction_type = 'For Rent' then rental_price else asking_price end))
  from public.master_listings m, (select public.kl_today() as today offset 0) d where not archived
$$;
