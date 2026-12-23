-- A renovation budget per project, compared with what has been spent on the work itself.
alter table public.projects add column reno_budget numeric(14,2) check (reno_budget > 0);

-- The four categories are RENO in src/lib/calc.ts.
drop view public.project_summary;
create view public.project_summary with (security_invoker = true) as
select p.*,
  coalesce(e.spent, 0)::numeric(14,2) as spent, coalesce(e.advance, 0)::numeric(14,2) as advance, coalesce(e.reno, 0)::numeric(14,2) as reno_spent,
  o.name as owner_name, o.phone as owner_phone,
  (select m.path from public.media m where m.project_id = p.id and m.kind <> 'video'
    order by (m.kind = 'after') desc, m.created_at limit 1) as cover_path
from public.projects p left join public.owners o on o.id = p.owner_id
left join lateral (select sum(x.amount) as spent, sum(x.amount) filter (where x.advance) as advance,
    sum(x.amount) filter (where x.category in ('Renovasi','Bahan binaan','Upah pekerja','Perabot & hiasan')) as reno
  from public.expenses x where x.project_id = p.id) e on true;
revoke all on public.project_summary from anon, authenticated;
grant select on public.project_summary to authenticated;
