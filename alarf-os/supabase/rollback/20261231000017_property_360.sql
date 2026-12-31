-- Undoes 20261231000017_property_360.sql, for use with the app version before Phase 02. Make a full backup first.
-- Tasks, history and responsible people are moved, not deleted: they go to the schema phase02_kept.
begin;
create schema phase02_kept;
revoke all on schema phase02_kept from public, anon, authenticated;
create table phase02_kept.tasks as select * from public.tasks;
create table phase02_kept.activity as select * from public.activity;
create table phase02_kept.projects as select id, no, responsible_id from public.projects where responsible_id is not null;
drop trigger log_activity on public.projects;
drop trigger log_activity on public.expenses;
drop trigger log_activity on public.vouchers;
drop trigger log_activity on public.sale_money;
drop trigger log_activity on public.media;
drop trigger log_activity on public.documents;
drop trigger log_activity on public.listings;
drop trigger log_activity on public.tasks;
drop view public.project_summary;
drop table public.tasks; drop table public.activity;
drop function public.log_activity();
alter table public.projects drop column responsible_id;

create view public.project_summary with (security_invoker = true) as
select p.*,
  coalesce(e.spent, 0)::numeric(14,2) as spent, coalesce(e.advance, 0)::numeric(14,2) as advance, coalesce(e.reno, 0)::numeric(14,2) as reno_spent, coalesce(e.agent, 0)::numeric(14,2) as agent_spent, coalesce(e.legal, 0)::numeric(14,2) as legal_spent,
  coalesce(e.finance, 0)::numeric(14,2) as finance_spent, coalesce(e.holding, 0)::numeric(14,2) as holding_spent, coalesce(e.marketing, 0)::numeric(14,2) as marketing_spent, e.first_spent,
  coalesce(m.received, 0)::numeric(14,2) as received, coalesce(m.receipts, 0)::integer as receipts, coalesce(m.owner_settled, 0)::numeric(14,2) as owner_settled,
  o.name as owner_name, o.phone as owner_phone,
  (select m.path from public.media m where m.project_id = p.id and m.kind <> 'video'
    order by (m.kind = 'after') desc, m.created_at limit 1) as cover_path
from public.projects p left join public.owners o on o.id = p.owner_id
left join lateral (select sum(x.n) as spent, sum(x.n) filter (where x.advance) as advance,
    sum(x.n) filter (where x.category in ('Renovasi','Bahan binaan','Upah pekerja','Perabot & hiasan')) as reno,
    sum(x.n) filter (where x.category = 'Komisen ejen') as agent, sum(x.n) filter (where x.category = 'Guaman') as legal,
    sum(x.n) filter (where x.category = 'Faedah loan') as finance, sum(x.n) filter (where x.category = 'Bil & penyelenggaraan') as holding, sum(x.n) filter (where x.category = 'Pengiklanan') as marketing,
    min(x.spent_on) as first_spent
  from (select y.category, y.advance, y.spent_on, case when y.refund then -y.amount else y.amount end as n from public.expenses y where y.project_id = p.id and y.voided_at is null) x) e on true
left join lateral (select sum(case y.kind when 'in' then y.amount when 'refund' then -y.amount end) as received, count(*) filter (where y.kind = 'in') as receipts, sum(y.amount) filter (where y.kind = 'owner') as owner_settled
  from public.sale_money y where y.project_id = p.id and y.voided_at is null) m on true;
revoke all on public.project_summary from anon, authenticated;
grant select on public.project_summary to authenticated;

create or replace function private.reminder_data(uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'phone', (select s.phone from public.settings s where s.user_id = uid),
    'backup', (select s.last_backup from public.settings s where s.user_id = uid),
    'today', exists (select 1 from public.expenses e where e.user_id = uid and (e.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date)
          or exists (select 1 from public.entries e where e.user_id = uid and (e.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'no', p.no, 'name', p.name) order by p.no), '[]') from public.projects p where p.user_id = uid and p.status <> 'Terjual' and p.target_price is null and p.archived_at is null),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'project_id', e.project_id, 'no', p.no, 'category', e.category, 'spent_on', e.spent_on, 'amount', e.amount) order by e.spent_on), '[]')
      from public.expenses e join public.projects p on p.id = e.project_id
      where e.user_id = uid and e.receipt_path is null and not e.no_receipt and e.voided_at is null
        and not exists (select 1 from public.vouchers v where v.expense_id = e.id and v.voided_at is null and v.slip_path is not null)),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'ledger', e.ledger, 'on_date', e.on_date, 'amount', e.amount) order by e.on_date), '[]')
      from public.entries e where e.user_id = uid and e.receipt_path is null and not e.no_receipt and e.voided_at is null and e.tax in ('full','half','check','asset')),
    'loans', (select coalesce(jsonb_agg(jsonb_build_object('ledger', e.ledger, 'on_date', e.on_date, 'amount', e.amount, 'party', e.party)), '[]') from public.entries e where e.user_id = uid and e.voided_at is null and e.ledger in ('Loan received', 'Loan repayment')),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'since', coalesce(s.joined_on, s.created_at::date),
        'months', (select coalesce(jsonb_agg(x.month), '[]') from public.payslips x where x.staff_id = s.id and x.voided_at is null)) order by s.name), '[]')
      from public.staff s where s.user_id = uid and s.active)
  )
$$;

create or replace function public.backup_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.settings t),
    'owners', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.owners t),
    'projects', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.projects t),
    'expenses', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.expenses t),
    'vouchers', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.vouchers t),
    'voucher_counter', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.voucher_counter t),
    'sale_money', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.sale_money t),
    'media', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.media t),
    'documents', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.documents t),
    'listings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.listings t),
    'staff', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.staff t),
    'payslips', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.payslips t),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.entries t),
    'duplicate_reviews', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.duplicate_reviews t))
$$;
commit;
