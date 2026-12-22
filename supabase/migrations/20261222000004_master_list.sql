-- PROPERTY MASTER LIST: every listing worth searching, from any authorised source.
--   * co-agent listings are entered here; missing facts stay NULL or 'Unknown'
--   * the owner's own listings (public.properties) are mirrored in by trigger, so
--     one search covers both. They are edited only in Property Listings.
--   * one row = one advertisement, so every agent and source is kept

create sequence public.master_code_seq;
create table public.master_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  code text not null unique default public.make_code('ML', nextval('public.master_code_seq')),
  property_id uuid unique,
  kind text not null generated always as (case when property_id is null then 'Co-Agent' else 'Own' end) stored,

  title text not null check (length(btrim(title)) between 3 and 200),
  project_name text check (length(project_name) <= 200),
  category text check (category in ('Condominium','Apartment','Serviced Residence','Flat','Studio',
    'Terrace House','Single Storey Terrace','Double Storey Terrace','Triple Storey Terrace','Townhouse','Semi-Detached','Bungalow',
    'Shoplot','Office','Commercial Property','Factory','Warehouse','Industrial Property',
    'Land','Residential Land','Commercial Land','Industrial Land','Agricultural Land','Other')),
  subtype text check (length(subtype) <= 100),
  transaction_type text not null check (transaction_type in ('For Sale','For Rent','For Sale / Rent')),

  full_address text check (length(full_address) <= 500),
  street text check (length(street) <= 200),
  area text check (length(area) <= 120),
  district text check (length(district) <= 120),
  city text check (length(city) <= 120),
  state text check (state in ('Kuala Lumpur','Selangor','Negeri Sembilan','Putrajaya','Johor',
    'Kedah','Kelantan','Labuan','Melaka','Pahang','Perak','Perlis','Pulau Pinang','Sabah','Sarawak','Terengganu')),
  postcode text check (postcode ~ '^[0-9]{5}$'),
  maps_url text check (maps_url ~* '^https?://'),

  built_up_sqft numeric(12,2) check (built_up_sqft > 0),
  land_sqft numeric(14,2) check (land_sqft > 0),
  land_dimensions text check (length(land_dimensions) <= 40),
  bedrooms int check (bedrooms between 0 and 50),
  bathrooms int check (bathrooms between 0 and 50),
  parking int check (parking between 0 and 100),
  floor_level text check (length(floor_level) <= 30),
  storeys numeric(3,1) check (storeys between 1 and 99),
  furnishing text check (furnishing in ('Unfurnished','Partially Furnished','Fully Furnished')),
  renovation text check (renovation in ('Original','Partially Renovated','Renovated')),
  condition text check (condition in ('New','Excellent','Good','Fair','Needs Renovation')),
  facing text check (length(facing) <= 60),
  lot_position text check (lot_position in ('Intermediate','End Lot','Corner Lot')),

  tenure text check (tenure in ('Freehold','Leasehold')),
  lease_expiry int check (lease_expiry between 1950 and 2200),
  bumi_status text check (bumi_status in ('Bumi Lot','Non-Bumi Lot','Malay Reserve')),
  title_type text check (title_type in ('Strata Title','Individual Title','Master Title')),

  asking_price numeric(14,2) check (asking_price > 0),
  rental_price numeric(12,2) check (rental_price > 0),
  original_price numeric(14,2),
  previous_price numeric(14,2),
  maintenance_fee numeric(12,2) check (maintenance_fee >= 0),
  advertised_market_value numeric(14,2) check (advertised_market_value > 0),
  estimated_market_value numeric(14,2) check (estimated_market_value > 0),
  negotiable boolean,

  agent_name text check (length(agent_name) <= 160),
  agency_name text check (length(agency_name) <= 160),
  agent_ren text check (length(agent_ren) <= 40),
  agent_phone text check (length(agent_phone) <= 30),
  owner_direct boolean,
  coa_status text not null default 'Unknown' check (coa_status in ('COA Allowed','No COA','Subject to Discussion','Unknown')),
  commission text check (length(commission) <= 200),
  ad_permission text not null default 'Unknown' check (ad_permission in ('Allowed','Not Allowed','Pending Approval','Unknown')),
  availability text not null default 'Unverified'
    check (availability in ('Unverified','Available','Reserved','Sold','Rented','Withdrawn','Recheck Required')),
  verified_at timestamptz,

  source_channel text check (length(source_channel) <= 160),
  source_url text check (source_url ~* '^https?://'),
  posted_on date,
  listed_on date not null default public.kl_today(),  -- posted_on, or the day it was added
  description text check (length(description) <= 8000),
  video_url text check (video_url ~* '^https?://'),

  is_favourite boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  price_per_sqft numeric generated always as
    (case when transaction_type <> 'For Rent' and built_up_sqft > 0 then round(asking_price / built_up_sqft, 2) end) stored,
  place_text text generated always as (lower(
    code || ' ' || title || ' ' || coalesce(project_name,'') || ' ' || coalesce(full_address,'') || ' ' || coalesce(street,'') || ' ' ||
    coalesce(area,'') || ' ' || coalesce(district,'') || ' ' || coalesce(city,'') || ' ' || coalesce(state,'') || ' ' || coalesce(postcode,''))) stored,
  search_text text generated always as (lower(
    code || ' ' || title || ' ' || coalesce(project_name,'') || ' ' || coalesce(full_address,'') || ' ' || coalesce(street,'') || ' ' ||
    coalesce(area,'') || ' ' || coalesce(district,'') || ' ' || coalesce(city,'') || ' ' || coalesce(state,'') || ' ' || coalesce(postcode,'') || ' ' ||
    coalesce(category,'') || ' ' || coalesce(subtype,'') || ' ' || coalesce(facing,'') || ' ' ||
    coalesce(agent_name,'') || ' ' || coalesce(agency_name,'') || ' ' || coalesce(public.normalize_phone(agent_phone),'') || ' ' ||
    coalesce(source_channel,'') || ' ' || coalesce(description,''))) stored,

  unique (id, user_id),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete cascade
);
create index master_recent on public.master_listings (user_id, listed_on desc, id);
create index master_area on public.master_listings (user_id, area);
create index master_category on public.master_listings (user_id, category);
create index master_asking on public.master_listings (user_id, asking_price);
create index master_rental on public.master_listings (user_id, rental_price) where rental_price is not null;
create index master_source on public.master_listings (user_id, source_channel) where source_channel is not null;
create index master_place_trgm on public.master_listings using gin (place_text extensions.gin_trgm_ops);
create index master_search_trgm on public.master_listings using gin (search_text extensions.gin_trgm_ops);

create table public.master_price_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  price_type text not null check (price_type in ('Sale','Rent')),
  price numeric(14,2) not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index master_price_history_listing on public.master_price_history (listing_id, created_at desc);

create table public.master_availability_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  availability text not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index master_availability_history_listing on public.master_availability_history (listing_id, created_at desc);

create table public.master_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index master_notes_listing on public.master_notes (listing_id, created_at desc);

-- name is null for recent searches
create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  name text check (length(btrim(name)) between 1 and 80),
  query text not null check (length(query) between 1 and 2000),
  used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index saved_searches_recent on public.saved_searches (user_id, query) where name is null;
create unique index saved_searches_name on public.saved_searches (user_id, lower(name)) where name is not null;

-- The owner's own shorthand for places and projects, on top of the built-in dictionary
create table public.search_aliases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  alias text not null check (alias = lower(btrim(alias)) and length(alias) between 2 and 60),
  meaning text not null check (length(btrim(meaning)) between 2 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, alias)
);

-- ---------------------------------------------------------------- triggers
create function public.prepare_master_listing() returns trigger
language plpgsql set search_path = '' as $$
declare
  now_price numeric := case when new.transaction_type = 'For Rent' then new.rental_price else new.asking_price end;
  old_price numeric;
begin
  new.listed_on := coalesce(new.posted_on, (new.created_at at time zone 'Asia/Kuala_Lumpur')::date);
  new.storeys := case new.category when 'Single Storey Terrace' then 1 when 'Double Storey Terrace' then coalesce(new.storeys, 2)
    when 'Triple Storey Terrace' then coalesce(new.storeys, 3) else new.storeys end;
  if tg_op = 'INSERT' then
    new.original_price := now_price;
    new.previous_price := null;
    new.verified_at := case when new.availability in ('Unverified','Recheck Required') then null else now() end;
    return new;
  end if;
  old_price := case when old.transaction_type = 'For Rent' then old.rental_price else old.asking_price end;
  if (new.transaction_type = 'For Rent') <> (old.transaction_type = 'For Rent') then
    new.original_price := now_price;  -- a rent is never compared with a sale price
    new.previous_price := null;
  else
    new.original_price := coalesce(old.original_price, now_price);
    new.previous_price := case when now_price is distinct from old_price and old_price is not null then old_price else old.previous_price end;
  end if;
  if new.availability <> old.availability then
    new.verified_at := case when new.availability in ('Unverified','Recheck Required') then old.verified_at else now() end;
  end if;
  return new;
end $$;

create function public.log_master_listing() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.asking_price is not null and (tg_op = 'INSERT' or new.asking_price is distinct from old.asking_price) then
    insert into public.master_price_history (user_id, listing_id, price_type, price) values (new.user_id, new.id, 'Sale', new.asking_price);
  end if;
  if new.rental_price is not null and (tg_op = 'INSERT' or new.rental_price is distinct from old.rental_price) then
    insert into public.master_price_history (user_id, listing_id, price_type, price) values (new.user_id, new.id, 'Rent', new.rental_price);
  end if;
  if tg_op = 'INSERT' or new.availability <> old.availability then
    insert into public.master_availability_history (user_id, listing_id, availability) values (new.user_id, new.id, new.availability);
  end if;
  return null;
end $$;

-- Triggers fire in name order: identity is restored before anything else is worked out.
create trigger a_identity before update on public.master_listings for each row execute function public.protect_identity();
create trigger b_code before update on public.master_listings for each row execute function public.protect_code();
create trigger c_prepare before insert or update on public.master_listings for each row execute function public.prepare_master_listing();
create trigger d_updated before update on public.master_listings for each row execute function public.set_updated_at();
create trigger e_log after insert or update on public.master_listings for each row execute function public.log_master_listing();

-- Mirror the owner's own listings
create function public.mirror_property() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.master_listings as m (user_id, property_id, title, project_name, category, transaction_type, full_address, street,
    area, city, state, postcode, maps_url, built_up_sqft, land_sqft, bedrooms, bathrooms, parking, floor_level, furnishing, condition,
    tenure, title_type, asking_price, rental_price, maintenance_fee, estimated_market_value, ad_permission, availability,
    posted_on, description, video_url, is_favourite, archived)
  values (new.user_id, new.id, new.title, coalesce(new.project_name, new.building_name),
    case new.category when 'Serviced Apartment' then 'Serviced Residence' when 'Semi-D' then 'Semi-Detached'
      when 'Shop House' then 'Shoplot' else new.category end,
    new.transaction_type, new.full_address, new.street, new.area, new.city, new.state, new.postcode, new.maps_url,
    new.built_up_sqft, new.land_sqft, new.bedrooms, new.bathrooms, new.parking, new.floor_level, new.furnishing, new.condition,
    new.tenure, new.title_type, new.asking_price, new.rental_price, new.maintenance_fee, new.market_value, 'Allowed',
    case new.property_status when 'Pending' then 'Reserved' when 'Expired' then 'Recheck Required' else new.property_status end,
    new.date_added, new.description, new.video_url, new.is_favourite, new.listing_status <> 'Active')
  on conflict (property_id) do update set title = excluded.title, project_name = excluded.project_name, category = excluded.category,
    transaction_type = excluded.transaction_type, full_address = excluded.full_address, street = excluded.street, area = excluded.area,
    city = excluded.city, state = excluded.state, postcode = excluded.postcode, maps_url = excluded.maps_url,
    built_up_sqft = excluded.built_up_sqft, land_sqft = excluded.land_sqft, bedrooms = excluded.bedrooms, bathrooms = excluded.bathrooms,
    parking = excluded.parking, floor_level = excluded.floor_level, furnishing = excluded.furnishing, condition = excluded.condition,
    tenure = excluded.tenure, title_type = excluded.title_type, asking_price = excluded.asking_price, rental_price = excluded.rental_price,
    maintenance_fee = excluded.maintenance_fee, estimated_market_value = excluded.estimated_market_value,
    availability = excluded.availability, posted_on = excluded.posted_on, description = excluded.description,
    video_url = excluded.video_url, is_favourite = excluded.is_favourite, archived = excluded.archived;
  return null;
end $$;
create trigger properties_mirror after insert or update on public.properties
  for each row execute function public.mirror_property();
update public.properties set title = title;  -- bring in listings that already exist

-- ---------------------------------------------------------------- search
-- One search term: any of its spellings may match. Two-letter shorthand must match a whole word.
create function public.master_term(alts jsonb, col text) returns text
language sql immutable set search_path = '' as $$
  select '(' || coalesce(string_agg(case
      when length(a) < 3 then format('m.%I ~ %L', col, '\m' || regexp_replace(a, '[^a-z0-9]', '', 'g') || '\M')
      else format('m.%I like %L', col, '%' || regexp_replace(a, '([\\%_])', '\\\1', 'g') || '%') end, ' or '), 'true') || ')'
  from (select lower(value) as a from jsonb_array_elements_text(alts)) s
  where a ~ '[a-z0-9]'
$$;

-- Replaces words that appear nowhere in the caller's listings with the closest place or
-- project words that do. Returns null when there is nothing to correct.
create function public.correct_terms(uid uuid, terms jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare t jsonb; w text; words text[]; near jsonb; found boolean; changed boolean := false; result jsonb := '[]';
begin
  for t in select value from jsonb_array_elements(terms) loop
    execute 'select exists (select 1 from public.master_listings m where m.user_id = $1 and ' || public.master_term(t, 'search_text') || ')' into found using uid;
    if found then result := result || jsonb_build_array(t); continue; end if;
    if words is null then
      select coalesce(array_agg(distinct x), '{}') into words
      from (select distinct lower(concat_ws(' ', project_name, area, district, city, state, street)) as place
              from public.master_listings where user_id = uid
            union select lower(title) from (select title from public.master_listings where user_id = uid order by created_at desc limit 5000) recent) p,
        regexp_split_to_table(p.place, '[^a-z0-9]+') x
      where length(x) > 2 and x !~ '[0-9]';
    end if;
    foreach w in array regexp_split_to_array(t ->> 0, '\s+') loop
      if w = any (words) then result := result || jsonb_build_array(jsonb_build_array(w)); continue; end if;
      select jsonb_agg(x order by score desc) into near from (
        select x, extensions.word_similarity(w, x) + extensions.similarity(w, x) as score from unnest(words) x
        where extensions.word_similarity(w, x) >= 0.42 and abs(length(x) - length(w)) <= 3 order by 2 desc limit 3) c;
      if near is null then return null; end if;
      result := result || jsonb_build_array(near);
      changed := true;
    end loop;
  end loop;
  return case when changed then result end;
end $$;

-- Runs with definer rights because row level security would stop Postgres using the
-- text indexes. The first condition below therefore limits every query to the caller.
create function public.search_master(p jsonb) returns jsonb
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
        (select i.storage_path from public.property_images i where i.property_id = m.property_id
          order by i.is_main desc, i.sort_order limit 1) as main_image_path
      from public.master_listings m where %s order by %s, m.id limit %s offset %s) r', w, ord, lim, off) into rows;
  return jsonb_build_object('total', total, 'fuzzy', fuzzy, 'rows', rows);
end $$;

create function public.master_stats() returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'total', count(*),
    'today', count(*) filter (where listed_on = d.today),
    'week', count(*) filter (where listed_on > d.today - 7),
    'available', count(*) filter (where availability = 'Available'),
    'unverified', count(*) filter (where availability in ('Unverified','Recheck Required')),
    'coa', count(*) filter (where coa_status = 'COA Allowed'),
    'ad_allowed', count(*) filter (where ad_permission = 'Allowed' and availability = 'Available'),
    'dropped', count(*) filter (where previous_price > case when transaction_type = 'For Rent' then rental_price else asking_price end))
  from public.master_listings, (select public.kl_today() as today offset 0) d where not archived
$$;

create function public.master_filter_options() returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'areas', (select coalesce(json_agg(area order by area), '[]') from (select distinct area from public.master_listings where area is not null) s),
    'districts', (select coalesce(json_agg(district order by district), '[]') from (select distinct district from public.master_listings where district is not null) s),
    'projects', (select coalesce(json_agg(project_name order by project_name), '[]') from (select project_name from public.master_listings where project_name is not null group by 1 order by count(*) desc limit 500) s),
    'sources', (select coalesce(json_agg(source_channel order by source_channel), '[]') from (select distinct source_channel from public.master_listings where source_channel is not null) s))
$$;

-- Remembers a search and keeps only the latest ten
create function public.remember_search(p_query text) returns void
language plpgsql set search_path = '' as $$
begin
  insert into public.saved_searches (query) values (p_query)
    on conflict (user_id, query) where name is null do update set used_at = now();
  delete from public.saved_searches where name is null and id not in
    (select id from public.saved_searches where name is null order by used_at desc limit 10);
end $$;

-- ---------------------------------------------------------------- access
do $$
declare t text;
begin
  foreach t in array array['master_listings','master_price_history','master_availability_history','master_notes','saved_searches','search_aliases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner only" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
revoke all on sequence public.master_code_seq from anon, authenticated;
grant usage on sequence public.master_code_seq to authenticated;
revoke execute on function public.prepare_master_listing(), public.log_master_listing(), public.mirror_property(),
  public.master_term(jsonb, text), public.correct_terms(uuid, jsonb), public.search_master(jsonb), public.master_stats(), public.master_filter_options(),
  public.remember_search(text) from public, anon, authenticated;
grant execute on function public.search_master(jsonb), public.master_stats(), public.master_filter_options(), public.remember_search(text) to authenticated;
