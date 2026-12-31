-- NAPIC gives the mukim, which reaches over several neighbourhoods. "Mukim Setapak" holds Setiawangsa and Wangsa Maju, and "Ulu Kelang" was read as Klang.
create or replace function public.place_near(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select a is null or b is null or position(a in b) > 0 or position(b in a) > 0
    or (a = 'setapak' and b in ('setiawangsa','wangsamaju','keramat','tamanmelawati','titiwangsa','gombak'))
    or (a = 'ampang' and b in ('keramat','setiawangsa','desapandan','klcc','uluklang','pandanindah','ukayperdana'))
    or (a = 'klang' and b in ('uluklang','keramat','tamanmelawati','ukayperdana','ampang'))
$$;
create or replace function public.comparables_within(l public.master_listings, p_source text, p_days int, p_tol numeric, p_area_tol numeric, p_most int, p_area_most int)
returns table (id uuid, scheme text, road text, area text, category text, tenure text, land_sqft numeric, built_up_sqft numeric, floor_level text, price numeric, dated date, source_name text, source_url text, adjusted numeric, scope text, basis text, project text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
declare g text; pk text; ak text; tk text; b text; size numeric; since date; found_n int := 0; who uuid[]; strata boolean; grps text[]; from_title boolean := false; v_names text[]; v_states text[];
begin
  g := public.market_group(l.category, l.storeys); ak := public.place_key(coalesce(l.area, l.city));
  who := array[(select auth.uid()), public.team_owner()];
  -- Agents write "Ampang, KL" and "Ampang, Selangor" for the same place
  v_states := case when ak in ('ampang','cheras','damansara') and l.state in ('Kuala Lumpur','Selangor') then array['Kuala Lumpur','Selangor'] else array[l.state] end;
  -- A home with a floor area, no land and no stated type may still be found by its project
  if g is null and l.category is null and l.built_up_sqft is not null and l.land_sqft is null and l.storeys is null then g := 'Condo / apartment'; end if;
  if g is null then return; end if;
  strata := g in ('Condo / apartment','Flat'); -- ads and NAPIC do not agree on which is which
  grps := case when strata then array['Condo / apartment','Flat'] else array[g] end;
  if g in ('Condo / apartment','Flat','Office','Townhouse') then b := 'Built-up'; size := l.built_up_sqft;
  elsif l.land_sqft >= 200 then b := 'Land'; size := l.land_sqft; -- a smaller figure is acres or a side of the plot
  elsif g not like '% Land' then b := 'Built-up'; size := l.built_up_sqft; end if;
  if size is null then b := 'None'; end if;
  since := public.kl_today() - p_days;
  pk := (public.place_names(l.project_name))[1];
  if pk is null then
    -- Most ads name the project only in the title: first name mentioned for a flat, longest for a house
    from_title := true; v_names := public.title_names(l.title); tk := regexp_replace(public.place_key(l.title), '([a-z])\1+', '\1', 'g');
    select n.k into pk from (
      select x.k, count(*) as c from public.market_records r cross join lateral unnest(case when strata then r.names[1:2] else r.names end) with ordinality x(k, o)
      where r.names && v_names and x.k = any (v_names) and r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.state = any (v_states) and r.dated >= since
        and ((x.o = 1 and length(x.k) >= 10) or public.place_near(r.area_key, ak)) group by x.k
    ) n where n.k is distinct from regexp_replace(ak, '([a-z])\1+', '\1', 'g') and not (strata and n.k like 'bandar%')
    order by n.c < 3, case when strata then position(n.k in tk) end, length(n.k) desc, n.k limit 1;
  end if;
  if pk is not null then
    select count(*) into found_n from (select 1
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.names @> array[pk] and r.dated >= since and r.state = any (v_states) and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and (not from_title or (r.names[1] = pk and length(pk) >= 10) or public.place_near(r.area_key, ak)) and (not strata or r.names[1:2] @> array[pk])
        and (b = 'None' or s.v between size * (1 - p_tol) and size * (1 + p_tol)) and (l.source_url is null or r.source_url is distinct from l.source_url)
      limit 3) x;
  end if;
  if found_n >= 3 or (found_n > 0 and (strata or b = 'None' or ak is null)) then
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        case when b = 'None' then r.price else round(r.price * size / s.v, 0) end, 'Project'::text, b, pk
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.names @> array[pk] and r.dated >= since and r.state = any (v_states) and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and (not from_title or (r.names[1] = pk and length(pk) >= 10) or public.place_near(r.area_key, ak)) and (not strata or r.names[1:2] @> array[pk])
        and (b = 'None' or s.v between size * (1 - p_tol) and size * (1 + p_tol)) and (l.source_url is null or r.source_url is distinct from l.source_url)
      order by r.dated desc, r.id limit p_most;
  elsif length(ak) >= 3 and b <> 'None' and not strata then -- flats and condos in one area differ too much to stand in for each other
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        round(r.price * size / s.v, 0), 'Area'::text, b, null::text
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = g and r.area_key = ak and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
        and s.v between size * (1 - p_area_tol) and size * (1 + p_area_tol) and (l.source_url is null or r.source_url is distinct from l.source_url)
      order by r.dated desc, r.id limit p_area_most;
  end if;
end $$;
