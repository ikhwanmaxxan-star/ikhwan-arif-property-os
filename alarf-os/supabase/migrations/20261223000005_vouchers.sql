-- Payment vouchers. Each one records a payment already counted in an expense, so vouchers never add to spending.
-- For audit they are numbered without reuse, never deleted on their own, and only cancelled with a reason.
create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  expense_id uuid not null references public.expenses (id),
  no integer not null check (no > 0),
  paid_on date not null,
  amount numeric(14,2) not null check (amount > 0),
  payee text not null check (length(trim(payee)) between 1 and 160),
  payee_id text check (length(payee_id) <= 60),
  payee_bank text check (length(payee_bank) <= 60),
  payee_account text check (length(payee_account) <= 40),
  method text not null check (length(method) between 1 and 40),
  reference text check (length(reference) <= 80),
  description text not null check (length(trim(description)) between 1 and 300),
  slip_path text,
  voided_at timestamptz,
  void_reason text check (length(void_reason) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, no),
  check ((voided_at is null) = (void_reason is null))
);
create index on public.vouchers (project_id, no);
create index on public.vouchers (expense_id);

create table public.voucher_counter (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last integer not null
);
alter table public.voucher_counter enable row level security;
revoke all on public.voucher_counter from anon, authenticated;

-- Gives the next number; kept apart from the vouchers so a number is not used again after a project is deleted.
create function public.next_voucher_no(owner uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if owner is distinct from auth.uid() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.voucher_counter as c (user_id, last) values (owner, 1)
    on conflict (user_id) do update set last = c.last + 1 returning last into n;
  return n;
end $$;

create function public.check_voucher() returns trigger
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
create trigger check_voucher before insert on public.vouchers for each row execute function public.check_voucher();

create function public.keep_voided_voucher() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.voided_at is not null then raise exception 'voucher_already_voided'; end if;
  return new;
end $$;
create trigger keep_voided_voucher before update on public.vouchers for each row execute function public.keep_voided_voucher();

-- An expense cannot drop below what its vouchers already cover.
create function public.check_expense_vouchers() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.amount < (select coalesce(sum(v.amount), 0) from public.vouchers v where v.expense_id = new.id and v.voided_at is null) then
    raise exception 'expense_below_vouchers';
  end if;
  return new;
end $$;
create trigger check_expense_vouchers before update of amount on public.expenses for each row execute function public.check_expense_vouchers();

revoke all on public.vouchers from anon, authenticated;
grant select, insert on public.vouchers to authenticated;
grant update (reference, slip_path, voided_at, void_reason) on public.vouchers to authenticated;
alter table public.vouchers enable row level security;
create policy "owner only" on public.vouchers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke execute on function public.next_voucher_no(uuid), public.check_voucher(), public.keep_voided_voucher(), public.check_expense_vouchers() from public, anon, authenticated;
grant execute on function public.next_voucher_no(uuid) to authenticated;
