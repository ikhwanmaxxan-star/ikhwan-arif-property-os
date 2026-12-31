-- Cash flow: real balances given by the owner, payments still to come, and the rules of the forecast.
-- Additive: no existing row is changed or removed. Forecasts are worked out by the app and never stored as records.
-- Undo: supabase/rollback/20261231000019_cash_flow.sql

-- Reserve, warnings, usual lengths of time and expected dates. See Rules in src/lib/cash.ts.
alter table public.settings add column cash jsonb not null default '{}' check (jsonb_typeof(cash) = 'object');

-- What the bank and cash held on a day. forecast: the balance the app expected for each day after it, to compare later.
create table public.cash_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  on_date date not null,
  amount numeric(14,2) not null,
  notes text check (length(notes) <= 1000),
  forecast jsonb check (jsonb_typeof(forecast) = 'array' and jsonb_array_length(forecast) <= 366),
  -- Records of the same day keyed in after this moment are added on top.
  counted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint cash_check_once_a_day unique (user_id, on_date)
);
create index on public.cash_checks (user_id);
revoke all on public.cash_checks from anon, authenticated;
grant select, insert, update, delete on public.cash_checks to authenticated;
alter table public.cash_checks enable row level security;
create policy "owner only" on public.cash_checks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A payment the owner knows is coming. It is not a record of money moved: that stays in Expenses, Finance, Sale money and Staff.
create table public.cash_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  kind text not null check (kind in ('cost', 'owner', 'sale', 'loan', 'other')),
  flow text not null check (flow in ('in', 'out')),
  title text not null check (length(trim(title)) between 1 and 160),
  amount numeric(14,2) not null check (amount > 0),
  start_on date not null,
  monthly boolean not null default false,
  until date,
  -- A single payment is finished at 1. A monthly one moves on by a month each time.
  times_done integer not null default 0 check (times_done >= 0),
  certainty text not null default 'expected' check (certainty in ('confirmed', 'expected', 'tentative')),
  party text check (length(party) <= 160),
  notes text check (length(notes) <= 1000),
  -- The owner said that a similar recorded payment is a different one.
  not_recorded boolean not null default false,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint plan_project check ((kind in ('cost', 'owner', 'sale')) = (project_id is not null)),
  constraint plan_flow check (kind = 'other' or (kind = 'sale') = (flow = 'in')),
  constraint plan_loan check (kind <> 'loan' or coalesce(length(trim(party)), 0) > 0),
  constraint plan_until check (until is null or (monthly and until >= start_on))
);
create index on public.cash_plans (project_id);
create index on public.cash_plans (user_id);
revoke all on public.cash_plans from anon, authenticated;
grant select, insert, update, delete on public.cash_plans to authenticated;
alter table public.cash_plans enable row level security;
create policy "owner only" on public.cash_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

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
      from public.settings s where s.user_id = uid),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('title', c.title, 'flow', c.flow, 'amount', c.amount, 'start_on', c.start_on, 'monthly', c.monthly, 'until', c.until, 'times_done', c.times_done, 'cancelled_at', c.cancelled_at)), '[]')
      from public.cash_plans c where c.user_id = uid and c.cancelled_at is null and (c.monthly or c.times_done = 0))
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
    'company_files', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.company_files t),
    'cash_checks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.cash_checks t),
    'cash_plans', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.cash_plans t))
$$;
