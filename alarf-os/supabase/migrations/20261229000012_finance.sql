-- The company's own money: income, running costs and financing. Costs of a house stay in public.expenses.
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  on_date date not null,
  ledger text not null check (length(ledger) between 1 and 60),
  amount numeric(14,2) not null check (amount > 0),
  -- How a cost counts for tax. Null for money that is not a cost, such as income or a loan.
  tax text check (tax in ('full','half','check','asset','none')),
  account text not null check (account in ('Bank','Cash')),
  party text check (length(party) <= 160),
  reference text check (length(reference) <= 80),
  notes text check (length(notes) <= 1000),
  receipt_path text,
  created_at timestamptz not null default now()
);
create index on public.entries (user_id, on_date desc);
revoke all on public.entries from anon, authenticated;
grant select, insert, update, delete on public.entries to authenticated;
alter table public.entries enable row level security;
create policy "owner only" on public.entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The month the company's financial year starts in.
alter table public.settings add column fy_start smallint not null default 1 check (fy_start between 1 and 12);
