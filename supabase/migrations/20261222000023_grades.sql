-- PROPERTY GRADES FOR TELEGRAM SEARCH
--   * An ad is compared with completed sales and with other asking prices. The two are never mixed
--   * Kept: the facts of an ad, its link, its price history and the result. Never its wording, photos or phone number
--   * Where the figures come from decides the grade; the app never fills a gap with a guess

-- One set of matching rules, for the radar (as before) and for grades (tighter)
create function public.comparables_within(l public.master_listings, p_source text, p_days int, p_tol numeric, p_area_tol numeric, p_most int, p_area_most int)
returns table (id uuid, scheme text, road text, area text, category text, tenure text, land_sqft numeric, built_up_sqft numeric, floor_level text, price numeric, dated date, source_name text, source_url text, adjusted numeric, scope text, basis text, project text)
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
  since := public.kl_today() - p_days;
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
        and (b = 'None' or s.v between size * (1 - p_tol) and size * (1 + p_tol)) and (l.source_url is null or r.source_url is distinct from l.source_url)
      limit 3) x;
  end if;
  if found_n >= 3 or (found_n > 0 and (strata or b = 'None' or ak is null)) then
    return query select r.id, r.scheme, r.road, r.area, r.category, r.tenure, r.land_sqft, r.built_up_sqft, r.floor_level, r.price, r.dated, r.source_name, r.source_url,
        case when b = 'None' then r.price else round(r.price * size / s.v, 0) end, 'Project'::text, b, pk
      from public.market_records r cross join lateral (select case b when 'Land' then r.land_sqft when 'Built-up' then r.built_up_sqft end as v) s
      where r.user_id = any (who) and r.source = p_source and r.grp = any (grps) and r.names @> array[pk] and r.dated >= since and r.state = l.state and (l.tenure is null or r.tenure is null or r.tenure = l.tenure)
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
create or replace function public.comparables_of(l public.master_listings, p_source text)
returns table (id uuid, scheme text, road text, area text, category text, tenure text, land_sqft numeric, built_up_sqft numeric, floor_level text, price numeric, dated date, source_name text, source_url text, adjusted numeric, scope text, basis text)
language sql stable set search_path = '' as $$
  select c.id, c.scheme, c.road, c.area, c.category, c.tenure, c.land_sqft, c.built_up_sqft, c.floor_level, c.price, c.dated, c.source_name, c.source_url, c.adjusted, c.scope, c.basis
  from public.comparables_within(l, p_source, case when p_source = 'Asking' then 365 else 1095 end, 0.25, 0.2, 12, 25) c
$$;

-- What similar homes sold for, and what portals ask for them, for ads that are being looked at
create function public.deal_market(p_rows jsonb, p_ads_days int, p_tol numeric) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 25 or p_tol not between 0.01 and 0.5 or p_ads_days not between 1 and 365 then raise exception 'Bad request' using errcode = '22023'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'sales', (select coalesce(jsonb_agg(to_jsonb(c) - 'id' - 'area' order by c.dated desc), '[]') from public.comparables_within(m, 'Transaction', 731, p_tol, p_tol, 60, 30) c),
      'asks', (select coalesce(jsonb_agg(to_jsonb(c) - 'area' order by c.dated desc), '[]') from public.comparables_within(m, 'Asking', p_ads_days, p_tol, p_tol, 60, 30) c)) order by x.o), '[]')
    from jsonb_array_elements(p_rows) with ordinality x(v, o) cross join lateral jsonb_populate_record(null::public.master_listings, x.v) m);
end $$;

alter table public.users add column grade_rules jsonb check (jsonb_typeof(grade_rules) = 'object' and length(grade_rules::text) <= 2000);
grant update (grade_rules) on public.users to authenticated;

create table public.deal_grades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  unit_key text not null check (length(unit_key) between 3 and 80), -- the same home when it is advertised again
  project_key text not null default '' check (length(project_key) <= 200),
  url text check (url ~* '^https://t\.me/' and length(url) <= 300),
  title text not null check (length(title) between 1 and 300),
  facts jsonb not null check (jsonb_typeof(facts) = 'object' and length(facts::text) <= 3000),
  state text check (length(state) <= 60),
  market_type text check (length(market_type) <= 60),
  price numeric(14,2) not null check (price > 0),
  posted_at timestamptz not null,
  grade text not null check (grade in ('A','B','C','U')),
  confidence text not null check (confidence in ('High','Medium','Low')),
  own_grade text check (own_grade in ('A','B','C')), -- chosen by the person, never used by the radar or alerts
  last_grade text check (last_grade in ('A','B','C')),
  prev_grade text check (prev_grade in ('A','B','C')),
  sale_value numeric(14,2), ask_median numeric(14,2), sale_discount numeric, ask_discount numeric,
  cheapest boolean not null default false,
  first_price numeric(14,2) not null, last_price numeric(14,2), drops int not null default 0, first_posted date not null,
  analysis jsonb not null check (jsonb_typeof(analysis) = 'object' and length(analysis::text) <= 120000),
  saved boolean not null default false,
  gone_at timestamptz,
  analysed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, unit_key), unique (id, user_id)
);
create index deal_grades_rank on public.deal_grades (user_id, grade, sale_discount desc);
create index deal_grades_project on public.deal_grades (user_id, project_key);
create index deal_grades_url on public.deal_grades (user_id, url);

create table public.deal_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  deal_id uuid not null,
  dated date not null,
  price numeric(14,2) not null check (price > 0),
  grade text check (grade in ('A','B','C','U')), confidence text, sale_value numeric(14,2), ask_median numeric(14,2),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (deal_id, user_id) references public.deal_grades (id, user_id) on delete cascade
);
create index deal_history_deal on public.deal_history (deal_id, dated, created_at);

create table public.deal_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  deal_id uuid not null,
  kind text not null check (kind in ('grade_a','upgraded','drop','cheapest')),
  price numeric(14,2) not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (deal_id, kind, price),
  foreign key (deal_id, user_id) references public.deal_grades (id, user_id) on delete cascade
);
create index deal_alerts_new on public.deal_alerts (user_id, created_at desc) where read_at is null;

alter table public.deal_grades enable row level security;
alter table public.deal_history enable row level security;
alter table public.deal_alerts enable row level security;
create policy "owner only" on public.deal_grades for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.deal_history for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.deal_alerts for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.deal_grades, public.deal_history, public.deal_alerts from anon, authenticated;
grant select, insert, update, delete on public.deal_grades, public.deal_history, public.deal_alerts to authenticated;

-- One notice for each home and price, also when several agents advertise it
create function public.note_deal(p_deal uuid, p_kind text, p_price numeric) returns void
language sql set search_path = '' as $$
  insert into public.deal_alerts (deal_id, kind, price)
  select d.id, p_kind, p_price from public.deal_grades d where d.id = p_deal and not exists (
    select 1 from public.deal_alerts a join public.deal_grades o on o.id = a.deal_id
    where a.kind = p_kind and a.price = p_price and a.user_id = d.user_id and (o.id = d.id or (o.project_key <> '' and o.project_key = d.project_key and a.created_at > now() - interval '30 days')))
  on conflict do nothing
$$;

-- Keeps results, follows prices, and notes what deserves attention once. Safe to repeat.
create function public.save_deals(p_rows jsonb, p_drop numeric, p_max numeric) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb; r public.deal_grades; d public.deal_grades; h jsonb; before numeric; day date; n int := 0; out jsonb := '[]'; known boolean;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 25 then raise exception 'Too many at once' using errcode = '22023'; end if;
  if public.demo_on() then return '[]'; end if; -- real ads are never mixed with practice records
  delete from public.deal_grades where not saved and own_grade is null and analysed_at < now() - interval '180 days';
  for v in select x from jsonb_array_elements(p_rows) x order by x ->> 'unit_key' loop
    r := jsonb_populate_record(null::public.deal_grades, v);
    select * into d from public.deal_grades g where g.user_id = (select auth.uid()) and g.unit_key = r.unit_key for update;
    known := found;
    if known and r.posted_at < d.posted_at then continue; end if; -- an older advertisement of a home that was advertised again
    if not known then
      insert into public.deal_grades (unit_key, project_key, url, title, facts, state, market_type, price, posted_at, grade, confidence, sale_value, ask_median, sale_discount, ask_discount, cheapest, first_price, first_posted, analysis)
        values (r.unit_key, coalesce(r.project_key, ''), r.url, r.title, r.facts, r.state, r.market_type, r.price, r.posted_at, r.grade, r.confidence, r.sale_value, r.ask_median, r.sale_discount, r.ask_discount, coalesce(r.cheapest, false), r.price, (r.posted_at at time zone 'Asia/Kuala_Lumpur')::date, r.analysis)
        returning * into d;
      -- Older advertisements of the same home, found in the same search
      for h in select x from jsonb_array_elements(coalesce(v -> 'earlier', '[]')) x order by x ->> 'dated' limit 20 loop
        select e.price into before from public.deal_history e where e.deal_id = d.id order by e.dated desc, e.created_at desc limit 1;
        if (h ->> 'price')::numeric is distinct from before then insert into public.deal_history (deal_id, dated, price) values (d.id, (h ->> 'dated')::date, (h ->> 'price')::numeric); end if;
      end loop;
    end if;
    select e.price into before from public.deal_history e where e.deal_id = d.id order by e.dated desc, e.created_at desc limit 1;
    if not found then before := null; end if;
    day := (r.posted_at at time zone 'Asia/Kuala_Lumpur')::date;
    if known and (r.posted_at = d.posted_at or r.price = d.price) then day := public.kl_today(); end if; -- the post was edited, or only the market moved
    if before is distinct from r.price or not known or d.grade <> r.grade or d.sale_value is distinct from r.sale_value or d.ask_median is distinct from r.ask_median then
      insert into public.deal_history (deal_id, dated, price, grade, confidence, sale_value, ask_median) values (d.id, day, r.price, r.grade, r.confidence, r.sale_value, r.ask_median);
    end if;
    if (r.price <= p_max and r.state in ('Kuala Lumpur','Selangor','Negeri Sembilan')) or d.saved then
      if r.grade = 'A' and r.price <= p_max and d.last_grade in ('B','C') then perform public.note_deal(d.id, 'upgraded', r.price);
      elsif r.grade = 'A' and r.price <= p_max and not exists (select 1 from public.deal_alerts a where a.deal_id = d.id and a.kind in ('grade_a','upgraded')) then perform public.note_deal(d.id, 'grade_a', r.price); end if;
      if before > r.price and (before - r.price) / before * 100 >= p_drop then perform public.note_deal(d.id, 'drop', r.price); end if;
      if coalesce(r.cheapest, false) and r.grade in ('A','B') and not (known and d.cheapest) then perform public.note_deal(d.id, 'cheapest', r.price); end if;
    end if;
    update public.deal_grades g set url = coalesce(r.url, g.url), title = r.title, facts = r.facts, state = r.state, market_type = r.market_type, project_key = coalesce(r.project_key, ''), price = r.price, posted_at = r.posted_at, grade = r.grade, confidence = r.confidence,
      prev_grade = case when r.grade <> 'U' and g.last_grade <> r.grade then g.last_grade else g.prev_grade end, last_grade = case when r.grade <> 'U' then r.grade else g.last_grade end,
      sale_value = r.sale_value, ask_median = r.ask_median, sale_discount = r.sale_discount, ask_discount = r.ask_discount, cheapest = coalesce(r.cheapest, false), analysis = r.analysis,
      last_price = case when before is distinct from r.price then before else g.last_price end, gone_at = null, analysed_at = now(),
      first_price = (select e.price from public.deal_history e where e.deal_id = g.id order by e.dated, e.created_at limit 1), first_posted = (select min(e.dated) from public.deal_history e where e.deal_id = g.id),
      drops = (select count(*) from (select e.price, lag(e.price) over (order by e.dated, e.created_at) as was from public.deal_history e where e.deal_id = g.id) q where q.price < q.was)
      where g.id = d.id;
    out := out || to_jsonb(r.unit_key); n := n + 1;
  end loop;
  return out;
end $$;

create function public.deal_alert_count() returns bigint
language sql stable set search_path = '' as $$
  select count(distinct a.deal_id) from public.deal_alerts a join public.deal_grades g on g.id = a.deal_id where a.read_at is null and g.gone_at is null and not public.demo_on()
$$;

revoke execute on function public.comparables_within(public.master_listings, text, int, numeric, numeric, int, int), public.deal_market(jsonb, int, numeric), public.save_deals(jsonb, numeric, numeric), public.note_deal(uuid, text, numeric), public.deal_alert_count() from public, anon, authenticated;
grant execute on function public.comparables_within(public.master_listings, text, int, numeric, numeric, int, int), public.deal_market(jsonb, int, numeric), public.save_deals(jsonb, numeric, numeric), public.note_deal(uuid, text, numeric), public.deal_alert_count() to authenticated;
