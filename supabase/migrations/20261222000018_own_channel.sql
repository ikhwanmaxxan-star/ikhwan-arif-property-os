-- MY OWN CHANNEL, AND ONE PAGE THAT SHOWS IT TO OTHER AGENTS
--   * The owner's browser reads the owner's own Telegram channel and sends the listings here
--   * Agents open a private link without an account. They see those listings and nothing else

alter table public.telegram_channels
  add column own boolean not null default false,
  add column read_to bigint not null default 0,  -- the newest post that was read
  add column read_from bigint,                   -- older posts than this are still to be read; 0 when there are none
  add column read_at timestamptz;

create function public.own_prefix(p_username text) returns text
language sql immutable set search_path = '' as $$ select 'u:https://t.me/' || lower(p_username) || '/' $$;

create function public.post_no(p_key text) returns bigint
language sql immutable set search_path = '' as $$ select substring(p_key from '/(\d{1,15})(?:#\d+)?$')::bigint $$;

-- Saves what was read. A post the owner edited updates its listing; the same post twice changes nothing.
create function public.sync_channel(p_channel uuid, p_rows jsonb, p_gone bigint[], p_to bigint, p_from bigint) returns jsonb
language plpgsql set search_path = '' as $$
declare c public.telegram_channels; pre text; job uuid; fresh jsonb; res jsonb := '{}'; n_changed int := 0; n_gone int := 0;
begin
  if jsonb_array_length(p_rows) > 200 or cardinality(p_gone) > 1000 then raise exception 'Too many rows in one batch' using errcode = '22023'; end if;
  select * into c from public.telegram_channels where id = p_channel and own and username is not null for update;
  if not found then raise exception 'Channel not found' using errcode = 'P0002'; end if;
  pre := public.own_prefix(c.username);
  if exists (select 1 from jsonb_array_elements(p_rows) v where not starts_with(coalesce(v ->> 'source_key', ''), pre)) then
    raise exception 'A post from another channel' using errcode = '22023';
  end if;

  -- Posts that are already saved. Details the owner filled in stay; what the post says about price and status is followed.
  with r as (
    select distinct on (x.source_key) x.* from jsonb_populate_recordset(null::public.master_listings, p_rows) x order by x.source_key
  ), u as (
    update public.master_listings m set title = r.title, description = r.description,
      asking_price = coalesce(r.asking_price, m.asking_price), rental_price = coalesce(r.rental_price, m.rental_price),
      category = coalesce(m.category, r.category), area = coalesce(m.area, r.area), city = coalesce(m.city, r.city), state = coalesce(m.state, r.state),
      bedrooms = coalesce(m.bedrooms, r.bedrooms), bathrooms = coalesce(m.bathrooms, r.bathrooms),
      built_up_sqft = coalesce(m.built_up_sqft, r.built_up_sqft), land_sqft = coalesce(m.land_sqft, r.land_sqft), tenure = coalesce(m.tenure, r.tenure),
      availability = r.availability
    from r where m.source_key = r.source_key and (m.description is distinct from r.description or (m.availability = 'Unverified' and r.availability <> 'Unverified'))
    returning 1
  ) select count(*) into n_changed from u;

  -- The same advertisement posted again: its listing moves to the newest post
  with r as (
    select distinct on (public.ad_key(v ->> 'description', v ->> 'agent_phone')) v ->> 'source_key' as k, v ->> 'source_url' as url, (v ->> 'posted_on')::date as day, v ->> 'availability' as availability,
      public.ad_key(v ->> 'description', v ->> 'agent_phone') as ad
    from jsonb_array_elements(p_rows) v where not exists (select 1 from public.master_listings m where m.source_key = v ->> 'source_key')
    order by public.ad_key(v ->> 'description', v ->> 'agent_phone'), public.post_no(v ->> 'source_key') desc
  ), one as (
    select distinct on (r.k) r.*, m.id from r join public.master_listings m on m.ad_key = r.ad and starts_with(m.source_key, pre) where public.post_no(r.k) > public.post_no(m.source_key) order by r.k, public.post_no(m.source_key) desc
  )
  update public.master_listings m set source_key = one.k, source_url = one.url, posted_on = one.day, availability = one.availability from one where m.id = one.id;

  with r as (
    select v, public.ad_key(v ->> 'description', v ->> 'agent_phone') as ad, o from jsonb_array_elements(p_rows) with ordinality x (v, o)
    where not exists (select 1 from public.master_listings m where m.source_key = v ->> 'source_key')
  ), t as (
    select r.*, row_number() over (partition by coalesce(ad, v ->> 'source_key') order by public.post_no(v ->> 'source_key') desc, o) as pos from r
    where ad is null or not exists (select 1 from public.master_listings m where m.ad_key = r.ad and starts_with(m.source_key, pre))
  )
  select coalesce(jsonb_agg(v order by o) filter (where pos = 1), '[]') into fresh from t;
  if jsonb_array_length(fresh) > 0 then
    select id into job from public.import_jobs where kind = 'Telegram Export' and source_channel = c.title and file_name = 'My channel' limit 1;
    if job is null then insert into public.import_jobs (file_name, kind, source_channel, status) values ('My channel', 'Telegram Export', c.title, 'Done') returning id into job; end if;
    res := public.import_master(job, fresh, 0)::jsonb;
  end if;

  -- A post that was deleted from the channel is no longer on offer
  with d as (
    update public.master_listings m set availability = 'Withdrawn'
    where split_part(m.source_key, '#', 1) in (select pre || g from unnest(p_gone) g) and m.availability not in ('Withdrawn', 'Sold', 'Rented') returning 1
  ) select count(*) into n_gone from d;

  update public.telegram_channels set read_to = greatest(read_to, p_to), read_from = coalesce(least(read_from, p_from), read_from, p_from), read_at = now() where id = c.id;
  return jsonb_build_object('added', coalesce((res ->> 'added')::int, 0), 'changed', n_changed, 'gone', n_gone);
end $$;

-- ---------------------------------------------------------------- the page for agents
create table public.board_links (
  user_id uuid primary key default auth.uid() references public.users (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{24,64}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.board_links enable row level security;
create policy "owner only" on public.board_links for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.board_links from anon, authenticated;
grant select, insert, update, delete on public.board_links to authenticated;

-- The caller is signed out: the token decides whose listings these are. Only posts of the owner's own channel, and only
-- what the post itself shows. Notes, addresses, owners, valuations and other agents' listings are never part of it.
create function public.board(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', u.full_name, 'phone', u.phone, 'agency', u.agency_name, 'ren', u.ren_number,
    'updated', (select max(c.read_at) from public.telegram_channels c where c.user_id = u.id and c.own),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.posted_on desc nulls last, x.code desc) from (
      select m.code, m.title, m.category, m.transaction_type, m.area, m.city, m.state, m.asking_price, m.rental_price, m.bedrooms, m.bathrooms, m.built_up_sqft, m.land_sqft, m.tenure,
        m.offer, m.availability, m.source_url, m.posted_on
      from public.master_listings m
      where m.user_id = u.id and not m.demo and not m.archived and m.availability in ('Available', 'Reserved', 'Unverified', 'Recheck Required')
        and exists (select 1 from public.telegram_channels c where c.user_id = u.id and c.own and c.username is not null and starts_with(m.source_key, public.own_prefix(c.username)))
      order by m.posted_on desc nulls last, m.code desc limit 3000) x), '[]'))
  from public.board_links l join public.users u on u.id = l.user_id where l.token = p_token and l.active
$$;

revoke execute on function public.own_prefix(text), public.post_no(text), public.sync_channel(uuid, jsonb, bigint[], bigint, bigint), public.board(text) from public, anon, authenticated;
grant execute on function public.own_prefix(text), public.post_no(text), public.sync_channel(uuid, jsonb, bigint[], bigint, bigint) to authenticated;
grant execute on function public.board(text) to anon, authenticated;
