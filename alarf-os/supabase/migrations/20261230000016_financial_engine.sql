-- Phase 01: money received from a sale, closing a project, cancelling instead of deleting, archiving, and refunds.
-- Additive: no existing row is changed or removed.
-- Undo: supabase/rollback/20261230000016_financial_engine.sql

-- ---------------------------------------------------------------- new columns
alter table public.projects
  -- Expected costs with nothing more to pay, even if less than expected was spent.
  add column done_costs text[] not null default '{}' check (done_costs <@ array['reno','agent','legal']),
  add column closed_on date,
  add column archived_at timestamptz,
  add constraint closed_needs_money check (closed_on is null or (status = 'Terjual' and paid_date is not null and closed_on >= paid_date));
alter table public.expenses
  add column refund boolean not null default false,
  add column voided_at timestamptz, add column void_reason text check (length(void_reason) <= 300),
  add constraint expense_void_reason check ((voided_at is null) = (void_reason is null));
alter table public.entries
  add column voided_at timestamptz, add column void_reason text check (length(void_reason) <= 300),
  add constraint entry_void_reason check ((voided_at is null) = (void_reason is null));

-- ---------------------------------------------------------------- sale money
-- What the buyer really paid, what was given back, and what the owner was paid out of it. Never a cost and never Al-Arf's capital.
create table public.sale_money (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id),
  kind text not null check (kind in ('in','refund','owner')),
  on_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  reference text check (length(reference) <= 80),
  notes text check (length(notes) <= 1000),
  receipt_path text,
  voided_at timestamptz,
  void_reason text check (length(void_reason) <= 300),
  created_at timestamptz not null default now(),
  check ((voided_at is null) = (void_reason is null))
);
create index on public.sale_money (project_id, on_date);
create index on public.sale_money (user_id);
revoke all on public.sale_money from anon, authenticated;
grant select, insert on public.sale_money to authenticated;
grant update (reference, notes, receipt_path, voided_at, void_reason) on public.sale_money to authenticated;
alter table public.sale_money enable row level security;
create policy "owner only" on public.sale_money for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Pairs of records the owner has looked at and found to be two separate costs.
create table public.duplicate_reviews (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  a uuid not null, b uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, a, b), check (a < b)
);
revoke all on public.duplicate_reviews from anon, authenticated;
grant select, insert, delete on public.duplicate_reviews to authenticated;
alter table public.duplicate_reviews enable row level security;
create policy "owner only" on public.duplicate_reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- rules
create function public.check_sale_money() returns trigger
language plpgsql set search_path = '' as $$
declare p record; came numeric; owner_got numeric; rows_in integer;
begin
  select x.status, x.sale_price, x.paid_date, x.closed_on, x.deal_price into p from public.projects x where x.id = new.project_id for update;
  if not found then raise exception 'project_missing'; end if;
  if tg_op = 'INSERT' then new.created_at := now(); new.voided_at := null; new.void_reason := null;
  else
    if old.voided_at is not null then raise exception 'record_voided'; end if;
    if new.voided_at is null then return new; end if;
    new.voided_at := now();
  end if;
  if p.closed_on is not null then raise exception 'project_closed'; end if;
  if tg_op = 'INSERT' and p.status <> 'Terjual' then raise exception 'sale_money_not_sold'; end if;
  if new.kind <> 'owner' and p.paid_date is not null then raise exception 'sale_money_paid'; end if;
  select coalesce(sum(case m.kind when 'in' then m.amount when 'refund' then -m.amount end), 0), coalesce(sum(m.amount) filter (where m.kind = 'owner'), 0), count(*) filter (where m.kind = 'in')
    into came, owner_got, rows_in from public.sale_money m where m.project_id = new.project_id and m.voided_at is null and m.id <> new.id;
  if tg_op = 'INSERT' then
    came := came + case new.kind when 'in' then new.amount when 'refund' then -new.amount else 0 end;
    owner_got := owner_got + case when new.kind = 'owner' then new.amount else 0 end;
    rows_in := rows_in + case when new.kind = 'in' then 1 else 0 end;
  end if;
  if came < 0 then raise exception 'sale_refund_over'; end if;
  if came > p.sale_price then raise exception 'sale_money_over_price'; end if;
  if tg_op = 'INSERT' and new.kind = 'owner' and owner_got > greatest(0, p.deal_price - coalesce((select sum(case when e.refund then -e.amount else e.amount end) from public.expenses e where e.project_id = new.project_id and e.advance and e.voided_at is null), 0)) then raise exception 'sale_owner_over_due'; end if;
  -- Without any payment recorded, the date the money arrived stands for the whole price.
  if owner_got > (case when rows_in = 0 and p.paid_date is not null then p.sale_price else came end) then raise exception 'sale_owner_over_received'; end if;
  return new;
end $$;
create trigger check_sale_money before insert or update on public.sale_money for each row execute function public.check_sale_money();

create function public.guard_project() returns trigger
language plpgsql set search_path = '' as $$
declare came numeric; owner_got numeric; n integer; adv numeric;
begin
  if tg_op = 'INSERT' then
    if new.closed_on is not null then raise exception 'close_owner_unpaid'; end if;
    return new;
  end if;
  if old.closed_on is not null and new.closed_on is not null and
    (new.status, new.deal_price, new.sale_price, new.sold_date, new.paid_date, new.reno_budget, new.agent_fee, new.snp_fee, new.mutual_fee, new.done_costs, new.closed_on)
    is distinct from (old.status, old.deal_price, old.sale_price, old.sold_date, old.paid_date, old.reno_budget, old.agent_fee, old.snp_fee, old.mutual_fee, old.done_costs, old.closed_on)
    then raise exception 'project_closed'; end if;
  select coalesce(sum(case m.kind when 'in' then m.amount when 'refund' then -m.amount end), 0), coalesce(sum(m.amount) filter (where m.kind = 'owner'), 0), count(*) filter (where m.kind = 'in')
    into came, owner_got, n from public.sale_money m where m.project_id = new.id and m.voided_at is null;
  if old.status = 'Terjual' and new.status <> 'Terjual' and (came <> 0 or owner_got <> 0) then raise exception 'sale_money_left'; end if;
  if new.status = 'Terjual' and came > new.sale_price then raise exception 'sale_money_over_price'; end if;
  if new.paid_date is not null and n > 0 and came <> new.sale_price then raise exception 'sale_money_short'; end if;
  if old.paid_date is not null and new.paid_date is null and owner_got > came then raise exception 'sale_owner_over_received'; end if;
  if old.closed_on is null and new.closed_on is not null then
    select coalesce(sum(case when e.refund then -e.amount else e.amount end), 0) into adv from public.expenses e where e.project_id = new.id and e.advance and e.voided_at is null;
    if owner_got + adv < new.deal_price then raise exception 'close_owner_unpaid'; end if;
  end if;
  if old.archived_at is null and new.archived_at is not null then
    new.archived_at := now();
    update public.listings set open = false where project_id = new.id and open;
  end if;
  return new;
end $$;
create trigger guard_project before insert or update on public.projects for each row execute function public.guard_project();

create function public.guard_expense() returns trigger
language plpgsql set search_path = '' as $$
declare closed date; live boolean;
begin
  select x.closed_on into closed from public.projects x where x.id = new.project_id for update;
  if tg_op = 'INSERT' then
    if closed is not null then raise exception 'project_closed'; end if;
    new.voided_at := null; new.void_reason := null;
    return new;
  end if;
  if old.voided_at is not null then raise exception 'record_voided'; end if;
  if new.project_id <> old.project_id then raise exception 'expense_project_fixed'; end if;
  if closed is not null and (new.amount, new.category, new.advance, new.refund, new.spent_on, new.voided_at) is distinct from (old.amount, old.category, old.advance, old.refund, old.spent_on, old.voided_at) then raise exception 'project_closed'; end if;
  if new.voided_at is not null or (new.refund and not old.refund) then
    select exists (select 1 from public.vouchers v where v.expense_id = new.id and v.voided_at is null) into live;
    if live then raise exception 'expense_has_vouchers'; end if;
  end if;
  if new.voided_at is not null then new.voided_at := now(); end if;
  return new;
end $$;
create trigger guard_expense before insert or update on public.expenses for each row execute function public.guard_expense();

create function public.guard_entry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.voided_at := null; new.void_reason := null; return new; end if;
  if old.voided_at is not null then raise exception 'record_voided'; end if;
  if new.voided_at is not null then new.voided_at := now(); end if;
  return new;
end $$;
create trigger guard_entry before insert or update on public.entries for each row execute function public.guard_entry();

create or replace function public.check_voucher() returns trigger
language plpgsql set search_path = '' as $$
declare e record; used numeric;
begin
  select x.project_id, x.amount, x.voided_at, x.refund into e from public.expenses x where x.id = new.expense_id for update;
  if not found then raise exception 'voucher_expense_missing'; end if;
  if e.voided_at is not null or e.refund then raise exception 'voucher_expense_cancelled'; end if;
  select coalesce(sum(v.amount), 0) into used from public.vouchers v where v.expense_id = new.expense_id and v.voided_at is null;
  if used + new.amount > e.amount then raise exception 'voucher_over_expense'; end if;
  new.project_id := e.project_id;
  new.created_at := now(); new.voided_at := null; new.void_reason := null;
  new.no := public.next_voucher_no(new.user_id);
  return new;
end $$;

-- ---------------------------------------------------------------- nothing financial is ever deleted
-- These stop every way in: the app, the database's own tools, and deleting the project or the account they hang from.
create function public.keep_record() returns trigger
language plpgsql set search_path = '' as $$ begin raise exception 'record_kept' using hint = 'Cancel it with a reason instead.'; end $$;
create trigger keep_record before delete on public.expenses for each row execute function public.keep_record();
create trigger keep_record before delete on public.vouchers for each row execute function public.keep_record();
create trigger keep_record before delete on public.entries for each row execute function public.keep_record();
create trigger keep_record before delete on public.payslips for each row execute function public.keep_record();
create trigger keep_record before delete on public.sale_money for each row execute function public.keep_record();
revoke delete on public.expenses, public.entries from authenticated;

-- A project made by mistake can still go, as long as no money was ever recorded in it.
create function public.keep_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'Terjual' or exists (select 1 from public.expenses where project_id = old.id) or exists (select 1 from public.vouchers where project_id = old.id) or exists (select 1 from public.sale_money where project_id = old.id)
    then raise exception 'project_has_records'; end if;
  return old;
end $$;
create trigger keep_project before delete on public.projects for each row execute function public.keep_project();

-- A receipt or slip in use by a financial record cannot be removed from storage.
create function public.is_record_file(p_path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.expenses where receipt_path = p_path) or exists (select 1 from public.entries where receipt_path = p_path)
    or exists (select 1 from public.vouchers where slip_path = p_path) or exists (select 1 from public.sale_money where receipt_path = p_path)
$$;
drop policy "files: delete own" on storage.objects;
create policy "files: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.is_record_file(name));

-- ---------------------------------------------------------------- totals
drop view public.project_summary;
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

-- ---------------------------------------------------------------- reminders and backup know the new records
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

revoke execute on function public.check_sale_money(), public.guard_project(), public.guard_expense(), public.guard_entry(), public.check_voucher(), public.keep_record(), public.keep_project(), public.is_record_file(text) from public, anon, authenticated;
grant execute on function public.is_record_file(text) to authenticated;
