-- When the agreements were signed, and how far a sale has got. sold_date is the booking; the money counts as received on paid_date.
alter table public.projects
  add column agreement_signed date, add column poa_signed date,
  add column spa_date date, add column loan_date date, add column paid_date date,
  add constraint sale_steps_need_sale check (status = 'Terjual' or num_nonnulls(spa_date, loan_date, paid_date) = 0),
  add constraint sale_steps_after_sale check (spa_date >= sold_date and loan_date >= sold_date and paid_date >= sold_date),
  add constraint signed_before_end check (agreement_signed <= agreement_end and poa_signed <= poa_end);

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
