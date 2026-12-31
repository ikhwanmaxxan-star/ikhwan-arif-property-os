-- The company's own legal dates and papers, and money between the company and its director.
-- Additive: no existing row is changed or removed.
-- Undo: supabase/rollback/20261231000018_company.sql

-- calendar_from is the day the calendar was set up. Dates before it are shown to be checked, never as late.
alter table public.settings add column incorporated_on date, add column calendar_from date, add column cp204 boolean not null default false;

-- One row for each legal date that was acted on, and for each date the owner added (those have a title and a date).
create table public.filings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9-]+:[a-z0-9-]+$' and length(key) <= 80),
  title text check (length(trim(title)) between 1 and 160),
  due_on date,
  done_on date,
  skipped boolean not null default false,
  reference text check (length(reference) <= 80),
  notes text check (length(notes) <= 1000),
  receipt_path text,
  created_at timestamptz not null default now(),
  constraint filing_once unique (user_id, key),
  constraint filing_own_date check ((title is not null) = (key like 'own:%') and (title is null or due_on is not null)),
  constraint filing_done_or_skipped check (not (skipped and done_on is not null))
);
revoke all on public.filings from anon, authenticated;
grant select, insert, update, delete on public.filings to authenticated;
alter table public.filings enable row level security;
create policy "owner only" on public.filings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.company_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (length(kind) between 1 and 60),
  name text not null check (length(trim(name)) between 1 and 160),
  path text not null,
  number text check (length(number) <= 80),
  expires_on date,
  -- True once a newer one took its place. It stays on file and no longer warns.
  replaced boolean not null default false,
  notes text check (length(notes) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.company_files (user_id);
revoke all on public.company_files from anon, authenticated;
grant select, insert, update, delete on public.company_files to authenticated;
alter table public.company_files enable row level security;
create policy "owner only" on public.company_files for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 'Director' is a company cost the director paid personally: no company money left, and the company owes it back.
alter table public.entries drop constraint entries_account_check;
alter table public.entries add constraint entries_account_check check (account in ('Bank','Cash','Director'));

create or replace function public.is_record_file(p_path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.expenses where receipt_path = p_path) or exists (select 1 from public.entries where receipt_path = p_path)
    or exists (select 1 from public.vouchers where slip_path = p_path) or exists (select 1 from public.sale_money where receipt_path = p_path)
    or exists (select 1 from public.filings where receipt_path = p_path) or exists (select 1 from public.company_files where path = p_path)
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
