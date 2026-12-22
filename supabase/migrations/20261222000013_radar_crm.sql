-- BMV RADAR MEETS THE CRM: "at least n% below completed sales" as a search filter and as a buyer requirement
-- Looking up one listing's estimate must use the primary key. With this index the planner could read every estimate for each listing.
drop index public.valuations_rank;

CREATE OR REPLACE FUNCTION public.search_master(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  base := format('m.user_id = %L and m.demo = %L and m.archived = %L', uid, public.demo_on(), coalesce((p ->> 'archived')::boolean, false));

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
  if p ? 'bmv_min' then base := base || format(' and exists (select 1 from public.valuations v where v.listing_id = m.id and v.user_id = %L and v.source = ''Transaction'' and v.discount >= %s)', uid, (p ->> 'bmv_min')::numeric); end if;
  if (p ->> 'favourite')::boolean then base := base || ' and m.is_favourite'; end if;
  if (p ->> 'review')::boolean then base := base || ' and m.review_note is not null'; end if;
  if p ? 'import_id' then base := base || format(' and m.import_id = %L::uuid', p ->> 'import_id'); end if;
  if (p ->> 'due')::boolean then base := base || ' and m.property_id is null and (m.availability in (''Unverified'',''Recheck Required'') or (m.availability in (''Available'',''Reserved'') and m.verified_at < now() - interval ''14 days''))'; end if;
  if (p ->> 'waiting')::boolean then base := base || ' and m.property_id is null and m.asked_at > coalesce(m.verified_at, ''-infinity'') and m.availability not in (''Sold'',''Rented'',''Withdrawn'')'; end if;
  if p ? 'agent' then base := base || format(' and m.agent_key = %L', p ->> 'agent'); end if;
  if (p ->> 'ready')::boolean then base := base || ' and m.ad_permission = ''Allowed'' and m.availability = ''Available'' and public.ad_ready(m)'; end if;
  if (p ->> 'advertised')::boolean then base := base || ' and exists (select 1 from public.advertising_records a where a.listing_id = m.id and a.status = ''Published'' and coalesce(a.expires_on >= public.kl_today(), true))'; end if;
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
    when 'bmv' then '(select v.discount from public.valuations v where v.listing_id = m.id and v.source = ''Transaction'') desc nulls last'
    when 'oldest' then 'm.listed_on asc'
    when 'newest' then 'm.listed_on desc'
    -- best match: the place itself before listings that only mention it
    else case when place = '' then '' else '(' || place || ') desc, ' end || 'm.listed_on desc' end;
  execute format('select coalesce(jsonb_agg(to_jsonb(r)), ''[]'') from (
      select m.id, m.code, m.property_id, m.kind, m.title, m.project_name, m.category, m.transaction_type, m.area, m.city, m.state,
        m.built_up_sqft, m.land_sqft, m.land_dimensions, m.bedrooms, m.bathrooms, m.parking, m.tenure, m.furnishing, m.lot_position,
        m.asking_price, m.rental_price, m.previous_price, m.price_per_sqft, m.agent_name, m.agent_phone, m.owner_direct, m.coa_status,
        m.ad_permission, m.availability, m.source_channel, m.source_url, m.listed_on, m.is_favourite, m.archived, bv.discount as bmv, bv.confidence as bmv_confidence,
        (select count(*) from public.master_pairs d where d.status = ''Same'' and (d.listing_id = m.id or d.other_id = m.id)) as same_count,
        coalesce((select i.storage_path from public.property_images i where i.property_id = m.property_id
          order by i.is_main desc, i.sort_order limit 1), (select f.storage_path from public.master_photos f where f.listing_id = m.id order by f.created_at limit 1)) as main_image_path,
        (select array_agg(a.platform order by a.platform) from public.advertising_records a where a.listing_id = m.id and a.status = ''Published''
          and coalesce(a.expires_on >= public.kl_today(), true)) as ads
      from public.master_listings m left join public.valuations bv on bv.listing_id = m.id and bv.source = ''Transaction'' where %s order by %s, m.id limit %s offset %s) r', w, ord, lim, off) into rows;
  return jsonb_build_object('total', total, 'fuzzy', fuzzy, 'rows', rows);
end $function$;

CREATE OR REPLACE FUNCTION public.buyer_test(k text, v jsonb, rent boolean)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- Percent below completed sales, from the radar. No estimate, or a rental: not known.
    when 'bmv' then return case when rent then 'null::boolean' else format('(select v.discount from public.valuations v where v.listing_id = m.id and v.source = ''Transaction'') >= %s', n) end;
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
end $function$;

CREATE OR REPLACE FUNCTION public.match_buyer(p jsonb, p_since timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
      when 'bmv' then public.buyer_test('bmv', to_jsonb((r.v #>> '{}')::numeric - 5), rent)
      when 'location' then case when jsonb_typeof(p -> 'states') = 'array' then format('m.state = any (array(select jsonb_array_elements_text(%L::jsonb)))', p -> 'states') end
      when 'tenure' then 'true' when 'renovation' then 'true' when 'furnishing' then 'true' when 'lot_position' then 'true' when 'title_type' then 'true' end;
    if slack is not null then near := near || format(' or (s.miss[1] = %L and (%s))', r.k, slack); end if;
  end loop;
  execute format($q$
    with s0 as materialized (
      select m.id, array_remove(array[%1$s]::text[], null) as miss, array_remove(array[%2$s]::text[], null) as unk, (%3$s) as pref, m.listed_on, m.verified_at is not null and m.availability = 'Available' as sure
      from public.master_listings m
      where not m.archived and m.availability not in ('Sold','Rented','Withdrawn') and m.transaction_type in (%4$L, 'For Sale / Rent') and ($1 is null or m.facts_at > $1)
    ), s1 as (
      select s.*, case when cardinality(s.miss) = 0 and cardinality(s.unk) = 0 then 'pass' when cardinality(s.miss) = 0 then 'check'
        when cardinality(s.miss) = 1 and cardinality(s.unk) = 0 and $1 is null and exists (select 1 from public.master_listings m where m.id = s.id and (%5$s)) then 'near' end as grp
      from s0 s
    ), s2 as (select *, row_number() over (partition by grp order by cardinality(unk), pref desc, sure desc, listed_on desc, id) as n, count(*) over (partition by grp) as total from s1 where grp is not null)
    select jsonb_build_object('totals', coalesce((select jsonb_object_agg(grp, total) from (select distinct grp, total from s2) t), '{}'),
      'rows', coalesce(jsonb_agg(jsonb_build_object('group', s2.grp, 'miss', s2.miss, 'unknown', s2.unk) || (to_jsonb(m) - 'match_keys' - 'search_text' - 'place_text' - 'user_id' - 'source_key')
        || jsonb_build_object('bmv', (select v.discount from public.valuations v where v.listing_id = m.id and v.source = 'Transaction'), 'main_image_path', coalesce((select i.storage_path from public.property_images i where i.property_id = m.property_id order by i.is_main desc, i.sort_order limit 1),
          (select f.storage_path from public.master_photos f where f.listing_id = m.id order by f.created_at limit 1))) order by s2.n), '[]'))
    from s2 join public.master_listings m on m.id = s2.id where s2.n <= $2 $q$, miss, unk, pref, case when rent then 'For Rent' else 'For Sale' end, near) into result using p_since, lim;
  return result;
end $function$;

-- Same limits as the radar opens with
create function public.bmv_count() returns bigint
language sql stable set search_path = '' as $$
  select count(*) from public.valuations v where v.source = 'Transaction' and v.discount >= 15
    and exists (select 1 from public.radar_listings m where m.id = v.listing_id and m.asking_price <= 1450000 offset 0)
$$;
revoke execute on function public.bmv_count() from public, anon, authenticated;
grant execute on function public.bmv_count() to authenticated;
