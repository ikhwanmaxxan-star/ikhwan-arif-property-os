-- When the renovation was finished. Days to sell count from here (or from the first advert, if later) to the booking.
alter table public.projects add column ready_date date, add constraint ready_after_deal check (ready_date >= deal_date);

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
