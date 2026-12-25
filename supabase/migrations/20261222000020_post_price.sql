-- THE REVISED PRICE
-- "RM 1.65mil ➡️ RM 1.45mil" is offered at the lowest of the two, and a reply is never dearer than its original post.
-- What the post said is kept next to the price, so that a price the owner typed here is not overwritten by the same post.

alter table public.master_listings add column post_price numeric;
update public.master_listings m set post_price = coalesce(m.asking_price, m.rental_price)
where m.post_status is not null;

-- Saves what was read. A post the owner edited updates its listing; the same post twice changes nothing.
create or replace function public.sync_channel(p_channel uuid, p_rows jsonb, p_gone bigint[], p_to bigint, p_from bigint) returns jsonb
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
      -- A price the owner typed here stays until the post says a new one
      asking_price = case when m.post_price = coalesce(r.asking_price, r.rental_price) then m.asking_price else coalesce(r.asking_price, m.asking_price) end,
      rental_price = case when m.post_price = coalesce(r.asking_price, r.rental_price) then m.rental_price else coalesce(r.rental_price, m.rental_price) end,
      category = coalesce(m.category, r.category), area = coalesce(m.area, r.area), city = coalesce(m.city, r.city), state = coalesce(m.state, r.state),
      bedrooms = coalesce(m.bedrooms, r.bedrooms), bathrooms = coalesce(m.bathrooms, r.bathrooms),
      built_up_sqft = coalesce(m.built_up_sqft, r.built_up_sqft), land_sqft = coalesce(m.land_sqft, r.land_sqft), tenure = coalesce(m.tenure, r.tenure),
      -- A status the owner chose here stays until the post says something new
      availability = case when m.description is not distinct from r.description and (m.post_status = r.availability or m.post_status is null and r.availability in ('Available', 'Recheck Required') and m.availability in ('Sold', 'Rented', 'Reserved', 'Withdrawn'))
        then m.availability else r.availability end, post_status = r.availability, post_price = coalesce(r.asking_price, r.rental_price)
    from r where m.source_key = r.source_key and (m.description is distinct from r.description or m.post_status is distinct from r.availability or m.post_price is distinct from coalesce(r.asking_price, r.rental_price))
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

  update public.master_listings m set post_status = v ->> 'availability', post_price = coalesce((v ->> 'asking_price')::numeric, (v ->> 'rental_price')::numeric) from jsonb_array_elements(p_rows) v
  where m.source_key = v ->> 'source_key' and (m.post_status is distinct from v ->> 'availability' or m.post_price is distinct from coalesce((v ->> 'asking_price')::numeric, (v ->> 'rental_price')::numeric));

  -- A post that was deleted from the channel is no longer on offer
  with d as (
    update public.master_listings m set availability = 'Withdrawn'
    where split_part(m.source_key, '#', 1) in (select pre || g from unnest(p_gone) g) and m.availability not in ('Withdrawn', 'Sold', 'Rented') returning 1
  ) select count(*) into n_gone from d;

  update public.telegram_channels set read_to = greatest(read_to, p_to), read_from = coalesce(least(read_from, p_from), read_from, p_from), read_at = now() where id = c.id;
  return jsonb_build_object('added', coalesce((res ->> 'added')::int, 0), 'changed', n_changed, 'gone', n_gone);
end $$;
