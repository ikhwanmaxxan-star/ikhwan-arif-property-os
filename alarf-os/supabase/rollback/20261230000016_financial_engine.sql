-- Undoes 20261230000016_financial_engine.sql, for use with the app version before Phase 01. Make a full backup first.
-- Records that the older app does not understand are moved, not deleted: cancelled expenses and entries, refunds and sale money go to the schema phase01_kept.
-- WARNING: without refunds, spending in the older app is higher by their amount. Check phase01_kept.expenses afterwards.
begin;
create schema phase01_kept;
revoke all on schema phase01_kept from public, anon, authenticated;
create table phase01_kept.expenses as select * from public.expenses where voided_at is not null or refund;
create table phase01_kept.entries as select * from public.entries where voided_at is not null;
create table phase01_kept.vouchers as select v.* from public.vouchers v join phase01_kept.expenses e on e.id = v.expense_id;
create table phase01_kept.sale_money as select * from public.sale_money;
create table phase01_kept.duplicate_reviews as select * from public.duplicate_reviews;
create table phase01_kept.projects as select id, no, done_costs, closed_on, archived_at from public.projects;

drop trigger keep_record on public.expenses; drop trigger keep_record on public.vouchers; drop trigger keep_record on public.entries; drop trigger keep_record on public.payslips; drop trigger keep_record on public.sale_money;
drop trigger keep_project on public.projects; drop trigger guard_project on public.projects; drop trigger guard_expense on public.expenses; drop trigger guard_entry on public.entries;
delete from public.vouchers where id in (select id from phase01_kept.vouchers);
delete from public.expenses where id in (select id from phase01_kept.expenses);
delete from public.entries where id in (select id from phase01_kept.entries);

drop policy "files: delete own" on storage.objects;
create policy "files: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop function public.is_record_file(text);
drop view public.project_summary;
drop table public.sale_money; drop table public.duplicate_reviews;
drop function public.check_sale_money(); drop function public.guard_project(); drop function public.guard_expense(); drop function public.guard_entry(); drop function public.keep_record(); drop function public.keep_project();
alter table public.projects drop constraint closed_needs_money, drop column done_costs, drop column closed_on, drop column archived_at;
alter table public.expenses drop constraint expense_void_reason, drop column refund, drop column voided_at, drop column void_reason;
alter table public.entries drop constraint entry_void_reason, drop column voided_at, drop column void_reason;
grant delete on public.expenses, public.entries to authenticated;

create view public.project_summary with (security_invoker = true) as
select p.*,
  coalesce(e.spent, 0)::numeric(14,2) as spent, coalesce(e.advance, 0)::numeric(14,2) as advance, coalesce(e.reno, 0)::numeric(14,2) as reno_spent, coalesce(e.agent, 0)::numeric(14,2) as agent_spent, coalesce(e.legal, 0)::numeric(14,2) as legal_spent,
  o.name as owner_name, o.phone as owner_phone,
  (select m.path from public.media m where m.project_id = p.id and m.kind <> 'video'
    order by (m.kind = 'after') desc, m.created_at limit 1) as cover_path
from public.projects p left join public.owners o on o.id = p.owner_id
left join lateral (select sum(x.amount) as spent, sum(x.amount) filter (where x.advance) as advance,
    sum(x.amount) filter (where x.category in ('Renovasi','Bahan binaan','Upah pekerja','Perabot & hiasan')) as reno,
    sum(x.amount) filter (where x.category = 'Komisen ejen') as agent, sum(x.amount) filter (where x.category = 'Guaman') as legal
  from public.expenses x where x.project_id = p.id) e on true;
revoke all on public.project_summary from anon, authenticated;
grant select on public.project_summary to authenticated;

create or replace function public.check_voucher() returns trigger
language plpgsql set search_path = '' as $$
declare e record; used numeric;
begin
  select x.project_id, x.amount into e from public.expenses x where x.id = new.expense_id for update;
  if not found then raise exception 'voucher_expense_missing'; end if;
  select coalesce(sum(v.amount), 0) into used from public.vouchers v where v.expense_id = new.expense_id and v.voided_at is null;
  if used + new.amount > e.amount then raise exception 'voucher_over_expense'; end if;
  new.project_id := e.project_id;
  new.created_at := now(); new.voided_at := null; new.void_reason := null;
  new.no := public.next_voucher_no(new.user_id);
  return new;
end $$;

create or replace function private.reminder_data(uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'phone', (select s.phone from public.settings s where s.user_id = uid),
    'today', exists (select 1 from public.expenses e where e.user_id = uid and (e.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date)
          or exists (select 1 from public.entries e where e.user_id = uid and (e.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'no', p.no, 'name', p.name) order by p.no), '[]') from public.projects p where p.user_id = uid and p.status <> 'Terjual' and p.target_price is null),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'project_id', e.project_id, 'no', p.no, 'category', e.category, 'spent_on', e.spent_on, 'amount', e.amount) order by e.spent_on), '[]')
      from public.expenses e join public.projects p on p.id = e.project_id
      where e.user_id = uid and e.receipt_path is null and not e.no_receipt
        and not exists (select 1 from public.vouchers v where v.expense_id = e.id and v.voided_at is null and v.slip_path is not null)),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'ledger', e.ledger, 'on_date', e.on_date, 'amount', e.amount) order by e.on_date), '[]')
      from public.entries e where e.user_id = uid and e.receipt_path is null and not e.no_receipt and e.tax in ('full','half','check','asset')),
    'loans', (select coalesce(jsonb_agg(jsonb_build_object('ledger', e.ledger, 'on_date', e.on_date, 'amount', e.amount, 'party', e.party)), '[]') from public.entries e where e.user_id = uid and e.ledger in ('Loan received', 'Loan repayment')),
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
    'media', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.media t),
    'documents', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.documents t),
    'listings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.listings t),
    'staff', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.staff t),
    'payslips', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.payslips t),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.entries t))
$$;
commit;
