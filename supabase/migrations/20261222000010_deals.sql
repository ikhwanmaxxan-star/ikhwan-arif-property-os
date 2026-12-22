-- TELEGRAM EXPORT IMPORT, OTHER AGENTS' WTB POSTS, AND THE DEAL MATCHER
--   * the same advertisement posted again is kept as another source of one listing, not as another listing
--   * WTB posts by other agents live in wanted_posts, apart from the owner's own leads
--   * a deal is one listing that breaks no mandatory requirement of one WTB post or one of the owner's buyers

alter table public.users
  add column wa_listing text check (length(wa_listing) between 1 and 1000),
  add column wa_buyer text check (length(wa_buyer) between 1 and 1000);
grant update (wa_listing, wa_buyer) on public.users to authenticated;

alter table public.import_jobs drop constraint import_jobs_kind_check,
  add constraint import_jobs_kind_check check (kind in ('CSV','Excel','JSON','Text','Telegram','Telegram Export')),
  add column status text not null default 'Done' check (status in ('Running','Done','Cancelled')),
  add column messages int not null default 0 check (messages >= 0),
  add column wanted int not null default 0 check (wanted >= 0),
  add column irrelevant int not null default 0 check (irrelevant >= 0),
  add column forwarded int not null default 0 check (forwarded >= 0),
  add column report jsonb not null default '[]' check (jsonb_typeof(report) = 'array' and length(report::text) <= 400000);

-- One advertisement is the same wording from the same phone number
create function public.ad_key(p_text text, p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case when length(t) >= 30 then md5(t || '|' || coalesce(public.normalize_phone(p_phone), '')) end
  from (select public.normalize_text(regexp_replace(p_text, 'https?://\S+', '', 'g')) as t offset 0) x
$$;

alter table public.master_listings
  add column offer text check (offer in ('Auction','New Project')),
  add column ad_key text,
  add column facts_at timestamptz default now();  -- when something a buyer cares about last changed
create function public.set_listing_facts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.facts_at := new.created_at; new.ad_key := public.ad_key(new.description, new.agent_phone);
    return new;
  end if;
  if new.description is distinct from old.description or new.agent_phone is distinct from old.agent_phone or new.ad_key is null then new.ad_key := public.ad_key(new.description, new.agent_phone); end if;
  if (new.transaction_type, new.asking_price, new.rental_price, new.category, new.storeys, new.bedrooms, new.bathrooms, new.parking, new.built_up_sqft, new.land_sqft, new.area, new.city, new.district, new.state, new.project_name,
      new.tenure, new.bumi_status, new.title_type, new.renovation, new.furnishing, new.lot_position, new.agent_phone)
    is distinct from (old.transaction_type, old.asking_price, old.rental_price, old.category, old.storeys, old.bedrooms, old.bathrooms, old.parking, old.built_up_sqft, old.land_sqft, old.area, old.city, old.district, old.state, old.project_name,
      old.tenure, old.bumi_status, old.title_type, old.renovation, old.furnishing, old.lot_position, old.agent_phone) then new.facts_at := clock_timestamp(); end if;
  return new;
end $$;
create trigger d_facts before insert or update on public.master_listings for each row execute function public.set_listing_facts();
update public.master_listings set facts_at = created_at;
alter table public.master_listings alter column facts_at set not null;
create index master_facts on public.master_listings (user_id, facts_at desc);
create index master_ad on public.master_listings (user_id, ad_key) where ad_key is not null;

-- Every other place where the same advertisement was posted
create table public.listing_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  source_key text not null check (length(source_key) <= 600),
  source_channel text check (length(source_channel) <= 160),
  source_url text check (source_url ~* '^https?://'),
  posted_on date,
  import_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, source_key),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade,
  foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete cascade
);
create index listing_sources_listing on public.listing_sources (listing_id);
create index listing_sources_import on public.listing_sources (import_id);

create table public.wanted_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  demo boolean not null default public.demo_on(),
  source_key text not null check (length(source_key) <= 600),
  message text not null check (length(message) between 1 and 4000),
  criteria jsonb not null check (jsonb_typeof(criteria) = 'object' and jsonb_typeof(criteria -> 'reqs') = 'array' and length(criteria::text) <= 20000),
  txn text not null generated always as (case when criteria ->> 'txn' = 'For Rent' then 'For Rent' else 'For Sale' end) stored,
  agent_phone text check (length(agent_phone) <= 30),
  agent_key text generated always as (nullif(public.normalize_phone(agent_phone), '')) stored,
  source_channel text check (length(source_channel) <= 160),
  source_url text check (source_url ~* '^https?://'),
  posted_on date,
  import_id uuid,
  matched_at timestamptz,
  created_at timestamptz not null default now(),
  -- A place and a budget or type are the least that makes matching meaningful
  matchable boolean not null generated always as (jsonb_path_exists(criteria, '$.reqs[*] ? (@.key == "location")') and jsonb_path_exists(criteria, '$.reqs[*] ? (@.key == "price_max" || @.key == "category" || @.key == "storeys")')) stored,
  unique (user_id, source_key),
  unique (id, user_id),
  foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete set null (import_id)
);
create index wanted_recent on public.wanted_posts (user_id, demo, posted_on desc nulls last, id);
create index wanted_import on public.wanted_posts (import_id);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  demo boolean not null default public.demo_on(),
  listing_id uuid not null,
  wanted_id uuid,
  lead_id uuid,
  score int not null check (score between 0 and 100),
  grp text not null check (grp in ('excellent','good','fair','verify')),
  status text not null default 'New' check (status in ('New','Saved','Contacted','Closed','Hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(wanted_id, lead_id) = 1),
  unique (wanted_id, listing_id),
  unique (lead_id, listing_id),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade,
  foreign key (wanted_id, user_id) references public.wanted_posts (id, user_id) on delete cascade,
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade
);
create index deals_listing on public.deals (listing_id);
create index deals_rank on public.deals (user_id, demo, score desc);

alter table public.listing_sources enable row level security;
alter table public.wanted_posts enable row level security;
alter table public.deals enable row level security;
create policy "owner only" on public.listing_sources for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.wanted_posts for all to authenticated using (user_id = (select auth.uid()) and demo = (select public.demo_on())) with check (user_id = (select auth.uid()) and demo = (select public.demo_on()));
create policy "owner only" on public.deals for all to authenticated using (user_id = (select auth.uid()) and demo = (select public.demo_on())) with check (user_id = (select auth.uid()) and demo = (select public.demo_on()));
revoke all on public.listing_sources, public.wanted_posts, public.deals from anon, authenticated;
grant select, insert, update, delete on public.listing_sources, public.wanted_posts, public.deals to authenticated;

-- A suggestion that nobody acted on is dropped when its facts change, and worked out again
create function public.drop_stale_deals() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'master_listings' then delete from public.deals where listing_id = new.id and status = 'New';
  else delete from public.deals where lead_id = new.lead_id and status = 'New'; end if;
  return null;
end $$;
create trigger g_stale_deals after update on public.master_listings for each row when (old.facts_at is distinct from new.facts_at) execute function public.drop_stale_deals();
alter table public.buyer_searches add column matched_at timestamptz;
create function public.rematch_buyer() returns trigger
language plpgsql set search_path = '' as $$ begin new.matched_at := null; return new; end $$;
create trigger a_rematch before update on public.buyer_searches for each row when (old.criteria is distinct from new.criteria) execute function public.rematch_buyer();
create trigger b_stale_deals after update on public.buyer_searches for each row when (old.criteria is distinct from new.criteria) execute function public.drop_stale_deals();

-- ---------------------------------------------------------------- changes to earlier functions
do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.import_master(uuid,jsonb,int)'::regprocedure);
  n := replace(replace(d, 'description, video_url)', 'description, video_url, offer)'), E'posted_on, description, video_url\n', E'posted_on, description, video_url, offer\n');
  if length(n) <> length(d) + 14 then raise exception 'import_master is not the expected version'; end if;
  execute n;
  d := pg_get_functiondef('public.match_buyer(jsonb,timestamptz,int)'::regprocedure);
  n := replace(d, 'm.created_at > $1', 'm.facts_at > $1');
  if n = d then raise exception 'match_buyer is not the expected version'; end if;
  execute n;
end $do$;

create or replace function public.undo_import(p_job uuid) returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  delete from public.wanted_posts where import_id = p_job;
  -- A listing that was also posted elsewhere stays, under that other source
  with other as materialized (
    select distinct on (s.listing_id) s.* from public.listing_sources s join public.master_listings m on m.id = s.listing_id
    where m.import_id = p_job and s.import_id is distinct from p_job order by s.listing_id, s.posted_on desc nulls last, s.id
  ), gone as (delete from public.listing_sources s using other o where s.id = o.id)
  update public.master_listings m set source_key = o.source_key, source_channel = o.source_channel, source_url = o.source_url, posted_on = coalesce(o.posted_on, m.posted_on), import_id = o.import_id from other o where m.id = o.listing_id;
  delete from public.master_listings where import_id = p_job;
  get diagnostics n = row_count;
  delete from public.import_jobs where id = p_job;  -- its extra sources go with it
  return n;
end $$;

create or replace function public.clear_demo() returns void
language plpgsql set search_path = '' as $$
begin
  if not public.demo_on() then raise exception 'Demo mode is off' using errcode = '42501'; end if;
  delete from public.follow_up_tasks where demo; delete from public.calendar_events where demo; delete from public.wanted_posts where demo;
  delete from public.leads where demo; delete from public.properties where demo; delete from public.master_listings where demo;
end $$;

-- ---------------------------------------------------------------- importing one batch of a Telegram export
create function public.import_telegram(p_job uuid, p_rows jsonb, p_wanted jsonb, p_failed int) returns jsonb
language plpgsql set search_path = '' as $$
declare keep jsonb; res jsonb; n_rows int := jsonb_array_length(p_rows); n_wanted int := jsonb_array_length(p_wanted); n_new int; n_again int;
begin
  if n_rows > 500 or n_wanted > 500 then raise exception 'Too many rows in one batch' using errcode = '22023'; end if;
  perform 1 from public.import_jobs where id = p_job and kind = 'Telegram Export' for update;
  if not found then raise exception 'Import not found' using errcode = 'P0002'; end if;

  -- Known messages go through as they are, so an edited price is noticed. Of new ones, each advertisement is kept once: the latest post.
  with r as materialized (
    select v, v ->> 'source_key' as k, public.ad_key(v ->> 'description', v ->> 'agent_phone') as ad, (v ->> 'posted_on')::date as day, o
    from jsonb_array_elements(p_rows) with ordinality x (v, o) where v ->> 'source_key' is not null
  ), s as (
    select r.*, exists (select 1 from public.master_listings m where m.source_key = r.k) as known, exists (select 1 from public.listing_sources l where l.source_key = r.k) as noted,
      r.ad is not null and exists (select 1 from public.master_listings m where m.ad_key = r.ad and m.source_key is distinct from r.k) as repeat from r
  ), t as (
    select s.*, row_number() over (partition by coalesce(ad, k), known or noted or repeat order by day desc nulls last, o desc) as pos from s
  )
  select coalesce(jsonb_agg(v order by o) filter (where known or (not noted and not repeat and pos = 1)), '[]') into keep from t;
  res := public.import_master(p_job, keep, p_failed)::jsonb;

  insert into public.listing_sources (listing_id, source_key, source_channel, source_url, posted_on, import_id)
  select distinct on (v ->> 'source_key') m.id, v ->> 'source_key', v ->> 'source_channel', v ->> 'source_url', (v ->> 'posted_on')::date, p_job
  from jsonb_array_elements(p_rows) v
  cross join lateral (select l.id from public.master_listings l where l.ad_key = public.ad_key(v ->> 'description', v ->> 'agent_phone') order by l.created_at, l.id limit 1) m
  where not exists (select 1 from public.master_listings l where l.source_key = v ->> 'source_key')
  on conflict (user_id, source_key) do nothing;
  -- Posted again later means it was still on offer then
  update public.master_listings m set posted_on = s.day from (select listing_id, max(posted_on) as day from public.listing_sources where import_id = p_job group by 1) s
    where m.id = s.listing_id and s.day > m.posted_on;

  with src as (
    select distinct on (k) k, v from (select v, coalesce('w:' || public.ad_key(v ->> 'message', v ->> 'agent_phone'), v ->> 'source_key') as k from jsonb_array_elements(p_wanted) v) x
    where k is not null order by k, v ->> 'posted_on' desc nulls last
  ), done as (
    insert into public.wanted_posts as w (source_key, message, criteria, agent_phone, source_channel, source_url, posted_on, import_id)
    select k, v ->> 'message', v -> 'criteria', v ->> 'agent_phone', v ->> 'source_channel', v ->> 'source_url', (v ->> 'posted_on')::date, p_job from src
    on conflict (user_id, source_key) do update set posted_on = excluded.posted_on, source_url = excluded.source_url, source_channel = excluded.source_channel
      where excluded.posted_on > w.posted_on
    returning (xmax = 0) as is_new
  ) select count(*) filter (where is_new) into n_new from done;
  n_again := n_rows - jsonb_array_length(keep) + n_wanted - n_new;
  update public.import_jobs set wanted = wanted + n_new, repeated = repeated + n_again where id = p_job;
  return res || jsonb_build_object('wanted', n_new, 'repeated', (res ->> 'repeated')::int + n_again);
end $$;

-- ---------------------------------------------------------------- finding deals
-- Works through requirements that have not seen the newest listings, for about three seconds at a time.
-- Scores are worked out in the app, which then calls save_deals().
create function public.deal_queue() returns jsonb
language plpgsql stable set search_path = '' as $$
declare newest timestamptz; r record; x jsonb; found jsonb; items jsonb := '[]'; total int; done int := 0; started timestamptz := clock_timestamp();
begin
  select max(facts_at) into newest from public.master_listings;
  if newest is null then return '{"left":0,"items":[]}'; end if;
  for r in
    select q.*, count(*) over () as n from (
      select 'wanted' as kind, w.id, w.criteria, w.matched_at, w.agent_key, w.created_at from public.wanted_posts w where w.matchable and (w.matched_at is null or w.matched_at < newest)
      union all
      select 'lead', b.lead_id, b.criteria, b.matched_at, null, l.created_at from public.buyer_searches b join public.leads l on l.id = b.lead_id
        where l.status not in ('Converted','Lost') and (b.matched_at is null or b.matched_at < newest)
    ) q order by q.kind, q.created_at desc, q.id limit 15
  loop
    total := r.n;
    exit when done > 0 and clock_timestamp() - started > interval '3 seconds';
    x := public.match_buyer(r.criteria, r.matched_at, 40);
    -- Skipped: a listing with no location, and an agent's own listing for the agent's own buyer
    select coalesce(jsonb_agg(e), '[]') into found from jsonb_array_elements(x -> 'rows') e
      where e ->> 'group' <> 'near' and not (e -> 'unknown') ? 'location' and (r.agent_key is null or e ->> 'agent_key' is distinct from r.agent_key);
    items := items || jsonb_build_array(jsonb_build_object('kind', r.kind, 'id', r.id, 'criteria', r.criteria, 'rows', found));
    done := done + 1;
  end loop;
  return jsonb_build_object('left', coalesce(total, 0) - done, 'at', newest, 'items', items);
end $$;

create function public.save_deals(p_at timestamptz, p_items jsonb, p_deals jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  if jsonb_array_length(p_items) > 100 or jsonb_array_length(p_deals) > 5000 then raise exception 'Too many rows in one batch' using errcode = '22023'; end if;
  insert into public.deals (listing_id, wanted_id, score, grp)
    select d.listing_id, d.wanted_id, d.score, d.grp from jsonb_to_recordset(p_deals) d (listing_id uuid, wanted_id uuid, score int, grp text) where d.wanted_id is not null
    on conflict (wanted_id, listing_id) do update set score = excluded.score, grp = excluded.grp;
  insert into public.deals (listing_id, lead_id, score, grp)
    select d.listing_id, d.lead_id, d.score, d.grp from jsonb_to_recordset(p_deals) d (listing_id uuid, lead_id uuid, score int, grp text) where d.lead_id is not null
    on conflict (lead_id, listing_id) do update set score = excluded.score, grp = excluded.grp;
  update public.wanted_posts w set matched_at = p_at from jsonb_to_recordset(p_items) i (kind text, id uuid) where i.kind = 'wanted' and w.id = i.id;
  update public.buyer_searches b set matched_at = p_at from jsonb_to_recordset(p_items) i (kind text, id uuid) where i.kind = 'lead' and b.lead_id = i.id;
end $$;

-- Deals that can still happen, with what each tab needs
create view public.deals_open with (security_invoker = true) as
  select d.id, d.listing_id, d.wanted_id, d.lead_id, d.score, d.grp, d.status, d.created_at,
    d.wanted_id is not null and m.property_id is null and m.coa_status <> 'No COA' as co_agency
  from public.deals d join public.master_listings m on m.id = d.listing_id left join public.leads l on l.id = d.lead_id
  where d.status <> 'Hidden' and (d.status in ('Contacted','Closed') or (not m.archived and m.availability not in ('Sold','Rented','Withdrawn') and coalesce(l.status not in ('Converted','Lost'), true)));
revoke all on public.deals_open from anon, authenticated;
grant select on public.deals_open to authenticated;

create function public.deal_page(p_tab text, p_limit int, p_offset int) returns jsonb
language plpgsql stable set search_path = '' as $$
declare counts jsonb; rows jsonb;
begin
  select jsonb_build_object('all', count(*) filter (where status <> 'Closed'), 'excellent', count(*) filter (where grp = 'excellent' and status <> 'Closed'), 'mine', count(*) filter (where lead_id is not null and status <> 'Closed'),
    'coagency', count(*) filter (where co_agency and status <> 'Closed'), 'verify', count(*) filter (where grp = 'verify' and status <> 'Closed'),
    'saved', count(*) filter (where status = 'Saved'), 'contacted', count(*) filter (where status = 'Contacted'), 'closed', count(*) filter (where status = 'Closed')) into counts from public.deals_open;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'status', p.status, 'created_at', p.created_at, 'lead', case when l.id is not null then jsonb_build_object('id', l.id, 'name', l.full_name, 'phone', l.phone, 'whatsapp', l.whatsapp) end,
      'wanted', case when w.id is not null then jsonb_build_object('id', w.id, 'message', w.message, 'phone', w.agent_phone, 'channel', w.source_channel, 'url', w.source_url, 'posted_on', w.posted_on) end,
      'criteria', coalesce(w.criteria, b.criteria), 'listing', to_jsonb(m) - 'match_keys' - 'search_text' - 'user_id' - 'source_key' - 'ad_key') order by p.n), '[]') into rows
  from (select o.*, row_number() over (order by o.score desc, o.created_at desc, o.id) as n from public.deals_open o
      where case p_tab when 'excellent' then grp = 'excellent' and status <> 'Closed' when 'mine' then lead_id is not null and status <> 'Closed' when 'coagency' then co_agency and status <> 'Closed'
        when 'verify' then grp = 'verify' and status <> 'Closed' when 'saved' then status = 'Saved' when 'contacted' then status = 'Contacted' when 'closed' then status = 'Closed' else status <> 'Closed' end
      order by o.score desc, o.created_at desc, o.id limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)) p
    join public.master_listings m on m.id = p.listing_id left join public.wanted_posts w on w.id = p.wanted_id left join public.leads l on l.id = p.lead_id left join public.buyer_searches b on b.lead_id = p.lead_id;
  return jsonb_build_object('counts', counts, 'rows', rows);
end $$;

create function public.source_stats() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('wanted', (select count(*) from public.wanted_posts),
    'sources', (select count(*) from (select source_channel from public.import_jobs where kind = 'Telegram Export' and added + updated + repeated + wanted > 0 and source_channel is not null
      union select m.source_channel from public.master_listings m join public.import_jobs j on j.id = m.import_id where j.kind = 'Telegram' and m.source_channel is not null
      union select title from public.telegram_channels where status = 'Allowed') s),
    'new', (select count(*) from public.deals_open where status = 'New' and created_at >= public.kl_today()::timestamp at time zone 'Asia/Kuala_Lumpur'),
    'excellent', (select count(*) from public.deals_open where grp = 'excellent' and status <> 'Closed'))
$$;

revoke execute on function public.ad_key(text, text), public.set_listing_facts(), public.drop_stale_deals(), public.rematch_buyer(), public.import_telegram(uuid, jsonb, jsonb, int), public.deal_queue(),
  public.save_deals(timestamptz, jsonb, jsonb), public.deal_page(text, int, int), public.source_stats() from public, anon, authenticated;
grant execute on function public.ad_key(text, text), public.import_telegram(uuid, jsonb, jsonb, int), public.deal_queue(), public.save_deals(timestamptz, jsonb, jsonb), public.deal_page(text, int, int), public.source_stats() to authenticated;
