-- Al-Arf OS. One owner, everything else denied.

-- ---------------------------------------------------------------- single-owner sign-up
create function public.enforce_single_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('alarf_os_owner'));
  if exists (select 1 from auth.users) then
    raise exception 'This is a private system. Registration is closed.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger enforce_single_owner before insert on auth.users
  for each row execute function public.enforce_single_owner();

-- Lets the login page offer "create account" only while no owner exists.
create function public.is_registration_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from auth.users)
$$;

-- ---------------------------------------------------------------- tables
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  company text not null default 'Al-Arf Sdn. Bhd.' check (length(trim(company)) between 1 and 80),
  phone text check (length(phone) <= 30),
  handle text check (length(handle) <= 60),
  logo_path text
);

create table public.owners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  phone text check (length(phone) <= 30),
  email text check (length(email) <= 200),
  notes text check (length(notes) <= 4000),
  created_at timestamptz not null default now()
);
create index on public.owners (user_id, name);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  no integer not null check (no > 0),
  name text not null check (length(trim(name)) between 1 and 120),
  area text check (length(area) <= 80),
  address text check (length(address) <= 500),
  property_type text check (length(property_type) <= 60),
  status text not null default 'Deal' check (status in ('Deal','Reno','Untuk Dijual','Terjual')),
  deal_price numeric(14,2) not null check (deal_price >= 0),
  target_price numeric(14,2) check (target_price > 0),
  sale_price numeric(14,2) check (sale_price > 0),
  deal_date date,
  listed_date date,
  sold_date date,
  owner_id uuid references public.owners (id) on delete set null,
  notes text check (length(notes) <= 4000),
  created_at timestamptz not null default now(),
  unique (user_id, no),
  constraint sold_needs_price_and_date check (status <> 'Terjual' or (sale_price is not null and sold_date is not null)),
  constraint sold_after_start check (sold_date >= deal_date and sold_date >= listed_date)
);
create index on public.projects (owner_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  spent_on date not null,
  category text not null check (length(category) between 1 and 60),
  amount numeric(14,2) not null check (amount > 0),
  paid_to text check (length(paid_to) <= 160),
  notes text check (length(notes) <= 1000),
  receipt_path text,
  created_at timestamptz not null default now()
);
create index on public.expenses (project_id, spent_on desc);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('before','after','video')),
  path text,
  url text check (url ~* '^https://' and length(url) <= 1000),
  caption text check (length(caption) <= 160),
  created_at timestamptz not null default now(),
  check (num_nonnulls(path, url) = 1),
  check (kind = 'video' or path is not null)
);
create index on public.media (project_id, kind, created_at);

-- Projek 1, 2, 3 … A number is only chosen when none is given.
create function public.number_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.no is null then
    perform pg_advisory_xact_lock(hashtext('alarf_project_no'));
    select coalesce(max(no), 0) + 1 into new.no from public.projects where user_id = new.user_id;
  end if;
  return new;
end $$;
create trigger number_project before insert on public.projects
  for each row execute function public.number_project();

-- Totals are added up here, never in the browser, so a long list of expenses is always counted in full.
create view public.project_summary with (security_invoker = true) as
select p.*,
  coalesce((select sum(e.amount) from public.expenses e where e.project_id = p.id), 0)::numeric(14,2) as spent,
  o.name as owner_name, o.phone as owner_phone,
  (select m.path from public.media m where m.project_id = p.id and m.kind <> 'video'
    order by (m.kind = 'after') desc, m.created_at limit 1) as cover_path
from public.projects p left join public.owners o on o.id = p.owner_id;

-- ---------------------------------------------------------------- privileges and row level security
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function public.is_registration_open() to anon, authenticated;
grant select on public.project_summary to authenticated;

do $$
declare t text;
begin
  foreach t in array array['settings','owners','projects','expenses','media'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner only" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- files
-- Private bucket; the app opens files through links that expire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 52428800,
  array['image/jpeg','image/png','image/webp','application/pdf','video/mp4','video/quicktime','video/webm']);

create policy "files: read own" on storage.objects for select to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "files: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "files: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
