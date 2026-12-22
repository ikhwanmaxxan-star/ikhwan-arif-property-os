-- BULK IMPORT into the Master List (CSV, Excel, JSON, pasted text).
--   * source_key recognises a row that was imported before, so repeating an import never doubles it
--   * the same message link or reference with a new price updates the price and keeps the history
--   * review_note says what the import could not read for certain

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  file_name text not null check (length(btrim(file_name)) between 1 and 200),
  kind text not null check (kind in ('CSV','Excel','JSON','Text')),
  source_channel text check (length(source_channel) <= 160),
  added int not null default 0,
  updated int not null default 0,
  repeated int not null default 0,
  failed int not null default 0 check (failed >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index import_jobs_recent on public.import_jobs (user_id, created_at desc);
alter table public.import_jobs enable row level security;
create policy "owner only" on public.import_jobs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.import_jobs from anon, authenticated;
grant select, insert, update, delete on public.import_jobs to authenticated;

alter table public.master_listings
  add column import_id uuid,
  add column source_key text check (length(source_key) <= 600),
  add column review_note text check (length(review_note) <= 2000),
  add foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete set null (import_id);
create unique index master_source_key on public.master_listings (user_id, source_key);
create index master_import on public.master_listings (import_id) where import_id is not null;

-- Adds one batch. Runs with the caller's own rights, so row level security applies.
create function public.import_master(p_job uuid, p_rows jsonb, p_failed int) returns json
language plpgsql set search_path = '' as $$
declare n_rows int := jsonb_array_length(p_rows); n_added int; n_updated int;
begin
  if n_rows > 1000 then raise exception 'Too many rows in one batch' using errcode = '22023'; end if;
  perform 1 from public.import_jobs where id = p_job for update;
  if not found then raise exception 'Import not found' using errcode = 'P0002'; end if;
  with src as (
    select distinct on (r.source_key) r.*
    from jsonb_populate_recordset(null::public.master_listings, p_rows) r where r.source_key is not null order by r.source_key
  ), done as (
    insert into public.master_listings as m (import_id, source_key, review_note, title, project_name, category, subtype, transaction_type,
      full_address, street, area, district, city, state, postcode, maps_url, built_up_sqft, land_sqft, land_dimensions, bedrooms, bathrooms,
      parking, floor_level, storeys, furnishing, renovation, condition, facing, lot_position, tenure, lease_expiry, bumi_status, title_type,
      asking_price, rental_price, maintenance_fee, advertised_market_value, estimated_market_value, negotiable, agent_name, agency_name,
      agent_ren, agent_phone, owner_direct, coa_status, commission, ad_permission, availability, source_channel, source_url, posted_on,
      description, video_url)
    select p_job, source_key, review_note, title, project_name, category, subtype, transaction_type,
      full_address, street, area, district, city, state, postcode, maps_url, built_up_sqft, land_sqft, land_dimensions, bedrooms, bathrooms,
      parking, floor_level, storeys, furnishing, renovation, condition, facing, lot_position, tenure, lease_expiry, bumi_status, title_type,
      asking_price, rental_price, maintenance_fee, advertised_market_value, estimated_market_value, negotiable, agent_name, agency_name,
      agent_ren, agent_phone, owner_direct, coalesce(coa_status, 'Unknown'), commission, coalesce(ad_permission, 'Unknown'),
      coalesce(availability, 'Unverified'), source_channel, source_url, posted_on, description, video_url
    from src
    on conflict (user_id, source_key) do update
      set asking_price = coalesce(excluded.asking_price, m.asking_price), rental_price = coalesce(excluded.rental_price, m.rental_price)
      where (coalesce(excluded.asking_price, m.asking_price), coalesce(excluded.rental_price, m.rental_price))
        is distinct from (m.asking_price, m.rental_price)
    returning (m.import_id = p_job and m.created_at = now()) as is_new
  )
  select count(*) filter (where is_new), count(*) filter (where not is_new) into n_added, n_updated from done;
  update public.import_jobs set added = added + n_added, updated = updated + n_updated,
    repeated = repeated + n_rows - n_added - n_updated, failed = failed + greatest(p_failed, 0) where id = p_job;
  return json_build_object('added', n_added, 'updated', n_updated, 'repeated', n_rows - n_added - n_updated);
end $$;
revoke execute on function public.import_master(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.import_master(uuid, jsonb, int) to authenticated;

-- Removes an import and the listings it added
create function public.undo_import(p_job uuid) returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  delete from public.master_listings where import_id = p_job;
  get diagnostics n = row_count;
  delete from public.import_jobs where id = p_job;
  return n;
end $$;
revoke execute on function public.undo_import(uuid) from public, anon, authenticated;
grant execute on function public.undo_import(uuid) to authenticated;

-- Same search as before, plus the review and import filters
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

create or replace function public.master_stats() returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'total', count(*),
    'today', count(*) filter (where listed_on = d.today),
    'week', count(*) filter (where listed_on > d.today - 7),
    'available', count(*) filter (where availability = 'Available'),
    'unverified', count(*) filter (where availability in ('Unverified','Recheck Required')),
    'coa', count(*) filter (where coa_status = 'COA Allowed'),
    'ad_allowed', count(*) filter (where ad_permission = 'Allowed' and availability = 'Available'),
    'review', count(*) filter (where review_note is not null),
    'dropped', count(*) filter (where previous_price > case when transaction_type = 'For Rent' then rental_price else asking_price end))
  from public.master_listings, (select public.kl_today() as today offset 0) d where not archived
$$;
