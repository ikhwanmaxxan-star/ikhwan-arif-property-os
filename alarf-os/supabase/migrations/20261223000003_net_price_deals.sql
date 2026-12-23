-- Deals are made on a net price: the owner is paid from the sale, under a mutual agreement and a power of attorney.
alter table public.projects add column agreement_end date, add column poa_end date;

-- True for money handed to the owner early that comes off the net price. Any other payment is a cost.
alter table public.expenses add column advance boolean not null default false;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (length(kind) between 1 and 60),
  name text not null check (length(name) between 1 and 200),
  path text not null,
  created_at timestamptz not null default now()
);
create index on public.documents (project_id, created_at);
revoke all on public.documents from anon, authenticated;
grant select, insert, update, delete on public.documents to authenticated;
alter table public.documents enable row level security;
create policy "owner only" on public.documents for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- spent is every ringgit paid out; advance is the part of it that comes off the net price.
drop view public.project_summary;
create view public.project_summary with (security_invoker = true) as
select p.*,
  coalesce(e.spent, 0)::numeric(14,2) as spent, coalesce(e.advance, 0)::numeric(14,2) as advance,
  o.name as owner_name, o.phone as owner_phone,
  (select m.path from public.media m where m.project_id = p.id and m.kind <> 'video'
    order by (m.kind = 'after') desc, m.created_at limit 1) as cover_path
from public.projects p left join public.owners o on o.id = p.owner_id
left join lateral (select sum(x.amount) as spent, sum(x.amount) filter (where x.advance) as advance
  from public.expenses x where x.project_id = p.id) e on true;
revoke all on public.project_summary from anon, authenticated;
grant select on public.project_summary to authenticated;
