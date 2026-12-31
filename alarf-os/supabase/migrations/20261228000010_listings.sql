-- One public sale page per project. Nothing else becomes public: visitors get only what open_listing returns, and only the files picked for an open page.
create table public.listings (
  project_id uuid primary key references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{6,70}$'),
  open boolean not null default false,
  title text not null check (length(trim(title)) between 1 and 120),
  price numeric(14,2) check (price > 0),
  beds smallint check (beds between 0 and 50),
  baths smallint check (baths between 0 and 50),
  sqft integer check (sqft between 1 and 1000000),
  about text check (length(about) <= 3000),
  lang text not null default 'en' check (lang in ('en','ms')),
  media uuid[] not null default '{}' check (cardinality(media) <= 40),
  created_at timestamptz not null default now()
);
revoke all on public.listings from anon, authenticated;
grant select, insert, update, delete on public.listings to authenticated;
alter table public.listings enable row level security;
create policy "owner only" on public.listings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Everything a visitor may know. Never add the net price, costs, the address, the owner or notes here.
create function public.open_listing(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'slug', l.slug, 'title', l.title, 'area', p.area, 'type', p.property_type, 'sold', p.status = 'Terjual',
    'price', case when p.status <> 'Terjual' then l.price end,
    'beds', l.beds, 'baths', l.baths, 'sqft', l.sqft, 'about', l.about, 'lang', l.lang,
    'company', coalesce(s.company, 'Al-Arf Sdn. Bhd.'), 'phone', s.phone, 'handle', s.handle, 'logo_path', s.logo_path,
    'media', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'path', m.path, 'url', m.url) order by array_position(l.media, m.id))
      from public.media m where m.project_id = l.project_id and m.id = any (l.media)), '[]'::jsonb))
  from public.listings l join public.projects p on p.id = l.project_id left join public.settings s on s.user_id = l.user_id
  where l.slug = p_slug and l.open
$$;

create function public.is_listed_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.media m join public.listings l on l.project_id = m.project_id where l.open and m.id = any (l.media) and m.path = p_path)
    or exists (select 1 from public.settings s join public.listings l on l.user_id = s.user_id where l.open and s.logo_path = p_path)
$$;
revoke execute on function public.open_listing(text), public.is_listed_file(text) from public, anon, authenticated;
grant execute on function public.open_listing(text) to anon, authenticated;
grant execute on function public.is_listed_file(text) to anon;

create policy "files: read listed" on storage.objects for select to anon
  using (bucket_id = 'files' and public.is_listed_file(name));
