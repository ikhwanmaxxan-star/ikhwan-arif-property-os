-- Undoes 20261231000019_cash_flow.sql, for use with the app version before it. Make a full backup first.
-- Balances and plans are moved, not deleted: they go to the schema cash_kept.
begin;
create schema cash_kept;
revoke all on schema cash_kept from public, anon, authenticated;
create table cash_kept.cash_checks as select * from public.cash_checks;
create table cash_kept.cash_plans as select * from public.cash_plans;
create table cash_kept.settings as select user_id, cash from public.settings;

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
      where t.user_id = uid and t.done_at is null and p.archived_at is null and t.due_on <= (now() at time zone 'Asia/Kuala_Lumpur')::date),
    'company', (select jsonb_build_object('incorporated_on', s.incorporated_on, 'from', s.calendar_from, 'fy_start', s.fy_start, 'cp204', s.cp204,
        'wages', (select coalesce(jsonb_agg(distinct x.month), '[]') from public.payslips x where x.user_id = uid and x.voided_at is null),
        'staff_since', (select min(coalesce(x.joined_on, x.created_at::date)) from public.staff x where x.user_id = uid and x.active),
        'filings', (select coalesce(jsonb_agg(jsonb_build_object('key', f.key, 'title', f.title, 'due_on', f.due_on, 'done_on', f.done_on, 'skipped', f.skipped, 'reference', f.reference, 'notes', f.notes)), '[]') from public.filings f where f.user_id = uid),
        'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'name', f.name, 'expires_on', f.expires_on)), '[]') from public.company_files f where f.user_id = uid and not f.replaced and f.expires_on is not null))
      from public.settings s where s.user_id = uid)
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
    'activity', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.activity t),
    'filings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.filings t),
    'company_files', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.company_files t))
$$;

drop table public.cash_checks; drop table public.cash_plans;
alter table public.settings drop column cash;
commit;
