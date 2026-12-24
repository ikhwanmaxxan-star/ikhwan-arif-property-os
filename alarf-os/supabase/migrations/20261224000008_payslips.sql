-- Staff and their payslips. Like vouchers, a payslip is numbered, never changed or deleted, and only cancelled with a reason.
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  ic text check (length(ic) <= 30),
  position text check (length(position) <= 80),
  phone text check (length(phone) <= 30),
  joined_on date,
  basic numeric(12,2) not null default 0 check (basic >= 0),
  epf_no text check (length(epf_no) <= 30),
  socso_no text check (length(socso_no) <= 30),
  tax_no text check (length(tax_no) <= 30),
  bank text check (length(bank) <= 60),
  account text check (length(account) <= 40),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  staff_id uuid not null references public.staff (id),
  no integer not null check (no > 0),
  month date not null check (extract(day from month) = 1),
  paid_on date not null,
  method text not null check (length(method) between 1 and 40),
  reference text check (length(reference) <= 80),
  -- The staff details as they were on the day, so later edits do not change an old payslip.
  name text not null, ic text, position text, epf_no text, socso_no text, tax_no text, bank text, account text,
  basic numeric(12,2) not null check (basic >= 0),
  earnings jsonb not null default '[]',
  deductions jsonb not null default '[]',
  employer jsonb not null default '[]',
  gross numeric(12,2) not null,
  deducted numeric(12,2) not null,
  net numeric(12,2) not null check (net >= 0),
  notes text check (length(notes) <= 300),
  voided_at timestamptz,
  void_reason text check (length(void_reason) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, no),
  check ((voided_at is null) = (void_reason is null))
);
create index on public.payslips (staff_id, month);
create unique index payslip_once_a_month on public.payslips (staff_id, month) where voided_at is null;

-- Adds up lines such as [{"label": "Elaun", "amount": 200}] and refuses anything else.
create function public.sum_lines(lines jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare l jsonb; total numeric := 0;
begin
  if jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) > 20 then raise exception 'payslip_bad_lines'; end if;
  for l in select * from jsonb_array_elements(lines) loop
    if jsonb_typeof(l -> 'amount') is distinct from 'number' or (l ->> 'amount')::numeric <= 0 or (l ->> 'amount')::numeric <> round((l ->> 'amount')::numeric, 2)
      or jsonb_typeof(l -> 'label') is distinct from 'string' or length(trim(l ->> 'label')) not between 1 and 60 then raise exception 'payslip_bad_lines'; end if;
    total := total + (l ->> 'amount')::numeric;
  end loop;
  return total;
end $$;

create function public.check_payslip() returns trigger
language plpgsql set search_path = '' as $$
declare s public.staff;
begin
  select * into s from public.staff where id = new.staff_id;
  if not found then raise exception 'payslip_staff_missing'; end if;
  new.name := s.name; new.ic := s.ic; new.position := s.position; new.epf_no := s.epf_no; new.socso_no := s.socso_no; new.tax_no := s.tax_no; new.bank := s.bank; new.account := s.account;
  new.gross := new.basic + public.sum_lines(new.earnings); new.deducted := public.sum_lines(new.deductions); new.net := new.gross - new.deducted;
  perform public.sum_lines(new.employer);
  if new.net < 0 then raise exception 'payslip_negative'; end if;
  if new.gross <= 0 then raise exception 'payslip_empty'; end if;
  new.created_at := now(); new.voided_at := null; new.void_reason := null;
  -- Payslips cannot be deleted, so the highest number is always the last one used.
  perform pg_advisory_xact_lock(hashtext('payslip' || new.user_id::text));
  select coalesce(max(p.no), 0) + 1 into new.no from public.payslips p where p.user_id = new.user_id;
  return new;
end $$;
create trigger check_payslip before insert on public.payslips for each row execute function public.check_payslip();

create function public.keep_voided_payslip() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.voided_at is not null then raise exception 'payslip_already_voided'; end if;
  return new;
end $$;
create trigger keep_voided_payslip before update on public.payslips for each row execute function public.keep_voided_payslip();

revoke all on public.staff, public.payslips from anon, authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert on public.payslips to authenticated;
grant update (voided_at, void_reason) on public.payslips to authenticated;
alter table public.staff enable row level security;
alter table public.payslips enable row level security;
create policy "owner only" on public.staff for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.payslips for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke execute on function public.sum_lines(jsonb), public.check_payslip(), public.keep_voided_payslip() from public, anon, authenticated;
grant execute on function public.sum_lines(jsonb) to authenticated;
