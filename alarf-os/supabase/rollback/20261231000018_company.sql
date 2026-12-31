-- Undoes 20261231000018_company.sql, for use with the app version before it. Make a full backup first.
-- Dates and papers are moved, not deleted: they go to the schema company_kept. Costs the director paid personally become Cash, and company_kept.entries lists them.
begin;
create schema company_kept;
revoke all on schema company_kept from public, anon, authenticated;
create table company_kept.filings as select * from public.filings;
create table company_kept.company_files as select * from public.company_files;
create table company_kept.settings as select user_id, incorporated_on, calendar_from, cp204 from public.settings;
create table company_kept.entries as select id from public.entries where account = 'Director';

create or replace function public.is_record_file(p_path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.expenses where receipt_path = p_path) or exists (select 1 from public.entries where receipt_path = p_path)
    or exists (select 1 from public.vouchers where slip_path = p_path) or exists (select 1 from public.sale_money where receipt_path = p_path)
$$;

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
      from public.staff s where s.user_id = uid and s.active),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'due_on', t.due_on, 'project_id', p.id, 'no', p.no) order by t.due_on), '[]')
      from public.tasks t join public.projects p on p.id = t.project_id
      where t.user_id = uid and t.done_at is null and p.archived_at is null and t.due_on <= (now() at time zone 'Asia/Kuala_Lumpur')::date)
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
    'duplicate_reviews', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.duplicate_reviews t),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.tasks t),
    'activity', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.activity t))
$$;

drop table public.filings; drop table public.company_files;
alter table public.settings drop column incorporated_on, drop column calendar_from, drop column cp204;
-- Cancelled entries refuse changes, so their rule rests for this one step.
alter table public.entries disable trigger guard_entry;
update public.entries set account = 'Cash' where account = 'Director';
alter table public.entries enable trigger guard_entry;
alter table public.entries drop constraint entries_account_check;
alter table public.entries add constraint entries_account_check check (account in ('Bank','Cash'));
commit;
