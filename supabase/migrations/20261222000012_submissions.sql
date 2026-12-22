-- LISTINGS SENT IN BY AGENTS through the owner's private link. Nothing enters the Master List until the owner accepts it.
create table public.submission_links (
  user_id uuid primary key default auth.uid() references public.users (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{24,64}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  agent_name text not null check (length(btrim(agent_name)) between 2 and 160),
  agent_phone text not null check (length(regexp_replace(agent_phone, '\D', '', 'g')) between 8 and 15 and length(agent_phone) <= 30),
  agency_name text check (length(agency_name) <= 160),
  agent_ren text check (length(agent_ren) <= 40),
  message text not null check (length(btrim(message)) between 10 and 8000),
  source_url text check (source_url ~* '^https?://' and length(source_url) <= 600),
  coa_ok boolean not null default false,
  ads_ok boolean not null default false,
  photos_ok boolean not null default false,
  status text not null default 'New' check (status in ('New','Accepted','Rejected')),
  import_id uuid,
  created_at timestamptz not null default now(),
  foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete set null (import_id)
);
create index submissions_recent on public.submissions (user_id, status, created_at desc);
create index submissions_import on public.submissions (import_id);
alter table public.submission_links enable row level security;
alter table public.submissions enable row level security;
create policy "owner only" on public.submission_links for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.submissions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.submission_links, public.submissions from anon, authenticated;
grant select, insert, update, delete on public.submission_links to authenticated;
grant select, update, delete on public.submissions to authenticated;

create function public.submission_open(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select u.full_name from public.submission_links l join public.users u on u.id = l.user_id where l.token = p_token and l.active
$$;
-- The caller is signed out: the token decides whose inbox it is. Returns the folder that takes this submission's photos.
create function public.submit_listing(p_token text, p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare o uuid; s uuid; t text := btrim(p ->> 'message');
begin
  select user_id into o from public.submission_links where token = p_token and active for update;
  if o is null then raise exception 'Link closed' using errcode = 'P0002'; end if;
  if (select count(*) from public.submissions where user_id = o and created_at > now() - interval '1 day') >= 200
    or (select count(*) from public.submissions where user_id = o and status = 'New') >= 1000 then raise exception 'Too many submissions' using errcode = '54000'; end if;
  if exists (select 1 from public.submissions where user_id = o and status = 'New' and message = t and public.normalize_phone(agent_phone) = public.normalize_phone(p ->> 'agent_phone')) then raise exception 'Already sent' using errcode = '23505'; end if;
  insert into public.submissions (user_id, agent_name, agent_phone, agency_name, agent_ren, message, source_url, coa_ok, ads_ok, photos_ok)
    values (o, btrim(p ->> 'agent_name'), p ->> 'agent_phone', nullif(btrim(p ->> 'agency_name'), ''), nullif(btrim(p ->> 'agent_ren'), ''), t, nullif(p ->> 'source_url', ''),
      coalesce((p ->> 'coa_ok')::boolean, false), coalesce((p ->> 'ads_ok')::boolean, false), coalesce((p ->> 'photos_ok')::boolean, false)) returning id into s;
  return o || '/submissions/' || s;
end $$;
-- At most ten photos with fixed names, only within an hour of sending, only while the owner has not decided
create function public.submission_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ '^[0-9a-f-]{36}/submissions/[0-9a-f-]{36}/([0-9])(\.thumb)?\.jpg$' and exists (select 1 from public.submissions s
    where s.user_id::text = split_part(p_name, '/', 1) and s.id::text = split_part(p_name, '/', 3) and s.status = 'New' and s.created_at > now() - interval '1 hour')
$$;
create policy "property images: agent submissions" on storage.objects for insert to anon with check (bucket_id = 'property-images' and public.submission_photo_ok(name));

revoke execute on function public.submission_open(text), public.submit_listing(text, jsonb), public.submission_photo_ok(text) from public, anon, authenticated;
grant execute on function public.submission_open(text), public.submit_listing(text, jsonb) to anon, authenticated;
grant execute on function public.submission_photo_ok(text) to anon;
