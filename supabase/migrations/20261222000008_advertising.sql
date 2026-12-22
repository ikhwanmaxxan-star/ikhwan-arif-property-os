-- ADVERTISING
--   * a listing is ready only when the unit is confirmed available and both advertising and photos are allowed
--   * the app prepares text and photos; it never publishes. Each record is what the owner says was posted, and where
--   * an ad whose unit, permission or price has changed since is flagged for attention

alter table public.master_listings
  add column photo_permission text not null default 'Unknown' check (photo_permission in ('Allowed','Not Allowed','Pending Approval','Unknown'));

-- Photos of co-agent listings. The owner's own listings keep theirs in property_images.
create table public.master_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  storage_path text not null unique,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade,
  check (storage_path like user_id::text || '/' || listing_id::text || '/%')
);
create index master_photos_listing on public.master_photos (listing_id, created_at);

create table public.ad_templates (
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  platform text not null check (platform in ('Facebook','PropertyGuru','iProperty','Mudah','WhatsApp')),
  body text not null check (length(btrim(body)) between 10 and 4000),
  updated_at timestamptz not null default now(),
  primary key (user_id, platform)
);

-- No record means the listing is not advertised on that platform
create table public.advertising_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null,
  platform text not null check (platform in ('Facebook','PropertyGuru','iProperty','Mudah','WhatsApp')),
  status text not null check (status in ('Ready to Advertise','Published','Expired','Removed')),
  published_on date,
  expires_on date,
  url text check (url ~* '^https?://' and length(url) <= 1000),
  ad_price numeric(14,2),  -- the price shown in the ad
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, platform),
  check (expires_on >= published_on),
  foreign key (listing_id, user_id) references public.master_listings (id, user_id) on delete cascade
);
create index advertising_records_user on public.advertising_records (user_id, status);

alter table public.master_photos enable row level security;
alter table public.ad_templates enable row level security;
alter table public.advertising_records enable row level security;
create policy "owner only" on public.master_photos for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.ad_templates for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.advertising_records for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.master_photos, public.ad_templates, public.advertising_records from anon, authenticated;
grant select, insert, update, delete on public.master_photos, public.ad_templates, public.advertising_records to authenticated;

-- Kept in step with adChecklist() in src/lib/ads.ts
create function public.ad_ready(m public.master_listings) returns boolean
language sql stable set search_path = '' as $$
  select not m.archived and m.availability = 'Available' and m.ad_permission = 'Allowed' and coalesce(m.area, m.city) is not null
    and coalesce(case when m.transaction_type = 'For Rent' then m.rental_price else m.asking_price end, 0) > 0
    and (exists (select 1 from public.properties p where p.id = m.property_id and coalesce(p.expiry_date >= public.kl_today(), true)) or (m.property_id is null and m.photo_permission = 'Allowed' and coalesce(m.verified_at >= now() - interval '14 days', false)))
$$;

create function public.check_ad() returns trigger
language plpgsql set search_path = '' as $$
declare l public.master_listings;
begin
  select * into l from public.master_listings where id = new.listing_id;
  if new.status in ('Ready to Advertise','Published') and not coalesce(public.ad_ready(l), false)
    and (tg_op = 'INSERT' or new.status <> old.status or new.expires_on is distinct from old.expires_on) then
    raise exception 'NOT_READY';
  end if;
  if new.status = 'Ready to Advertise' then
    new.published_on := null; new.expires_on := null; new.ad_price := null;
  elsif new.status = 'Published' then
    new.published_on := coalesce(new.published_on, public.kl_today());
    if tg_op = 'INSERT' or old.status <> 'Published' or new.ad_price is null then
      new.ad_price := case when l.transaction_type = 'For Rent' then l.rental_price else l.asking_price end;
    end if;
  end if;
  return new;
end $$;
create trigger a_identity before update on public.advertising_records for each row execute function public.protect_identity();
create trigger b_check before insert or update on public.advertising_records for each row execute function public.check_ad();
create trigger c_updated before update on public.advertising_records for each row execute function public.set_updated_at();

create view public.advertising_view with (security_invoker = true) as
  select r.*, s.effective_status, m.code, m.title, m.area, m.state, m.transaction_type, m.asking_price, m.rental_price, m.property_id, m.availability,
    case when s.effective_status in ('Expired','Removed') and r.status <> 'Published' then '{}'::text[] else array_remove(array[
      case when s.effective_status = 'Expired' then 'Ad expired' end,
      case when m.archived then 'Listing archived' end,
      case when exists (select 1 from public.properties p where p.id = m.property_id and p.expiry_date < public.kl_today()) then 'Listing expired' end,
      case when m.availability in ('Reserved','Sold','Rented','Withdrawn') then 'Unit is ' || lower(m.availability)
        when m.availability <> 'Available' or (m.property_id is null and m.verified_at < now() - interval '14 days') then 'Check availability again' end,
      case when m.ad_permission <> 'Allowed' then 'No permission to advertise' end,
      case when m.property_id is null and m.photo_permission <> 'Allowed' then 'No permission for photos' end,
      case when r.status = 'Published' and r.ad_price is distinct from case when m.transaction_type = 'For Rent' then m.rental_price else m.asking_price end then 'Price changed' end
    ], null) end as attention
  from public.advertising_records r
  join public.master_listings m on m.id = r.listing_id
  cross join lateral (select case when r.status = 'Published' and r.expires_on < public.kl_today() then 'Expired' else r.status end as effective_status) s;
revoke all on public.advertising_view from anon, authenticated;
grant select on public.advertising_view to authenticated;

revoke execute on function public.ad_ready(public.master_listings), public.check_ad() from public, anon, authenticated;
grant execute on function public.ad_ready(public.master_listings) to authenticated;

-- search_master and master_stats gain "ready to advertise" and "advertised"; everything else in them stays as it is
do $do$
declare
  d text := pg_get_functiondef('public.search_master(jsonb)'::regprocedure);
  s text := pg_get_functiondef('public.master_stats()'::regprocedure);
  live text := 'exists (select 1 from public.advertising_records a where a.listing_id = m.id and a.status = %1$sPublished%1$s and coalesce(a.expires_on >= public.kl_today(), true))';
  a text; b text; c text;
begin
  a := $a$  if (p ->> 'dropped')::boolean then$a$;
  b := $a$(select i.storage_path from public.property_images i where i.property_id = m.property_id
          order by i.is_main desc, i.sort_order limit 1) as main_image_path$a$;
  c := $a$    'review', count(*)$a$;
  if (select count(*) from regexp_matches(d, 'if \(p ->> ''dropped''\)::boolean then', 'g')) <> 1 or strpos(d, b) = 0 or strpos(s, c) = 0 then
    raise exception 'search_master or master_stats is not the expected version';
  end if;
  d := replace(d, a, $a$  if (p ->> 'ready')::boolean then base := base || ' and m.ad_permission = ''Allowed'' and m.availability = ''Available'' and public.ad_ready(m)'; end if;
  if (p ->> 'advertised')::boolean then base := base || ' and $a$ || format(live, '''''') || $a$'; end if;
$a$ || a);
  d := replace(d, b, $a$coalesce((select i.storage_path from public.property_images i where i.property_id = m.property_id
          order by i.is_main desc, i.sort_order limit 1), (select f.storage_path from public.master_photos f where f.listing_id = m.id order by f.created_at limit 1)) as main_image_path,
        (select array_agg(a.platform order by a.platform) from public.advertising_records a where a.listing_id = m.id and a.status = ''Published''
          and coalesce(a.expires_on >= public.kl_today(), true)) as ads$a$);
  s := replace(s, c, $a$    'ready', count(*) filter (where m.ad_permission = 'Allowed' and m.availability = 'Available' and public.ad_ready(m)),
    'advertised', count(*) filter (where $a$ || format(live, '''') || $a$),
$a$ || c);
  execute d;
  execute s;
end $do$;
