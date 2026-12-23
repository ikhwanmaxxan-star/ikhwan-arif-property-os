-- Wealth Lens: optional cloud database. The app runs without it (data stays in IndexedDB).
-- Mirrors src/lib/types.ts. Kept in its own schema so it cannot clash with other apps in the same project.
create schema if not exists wealth_lens;
set search_path = wealth_lens, public;

create table providers (id uuid primary key default gen_random_uuid(), name text not null unique, website text check (website like 'https://%'));
create table benchmarks (id uuid primary key default gen_random_uuid(), name text not null unique, currency char(3) not null default 'MYR');
create table funds (
  id uuid primary key default gen_random_uuid(), provider_id uuid not null references providers, name text not null, code text, manager text, objective text,
  asset_class text check (asset_class in ('equity','balanced','mixed','fixed','sukuk','money')), region text check (region in ('my','global','apac','us','china')), technology boolean not null default false,
  shariah boolean, risk smallint check (risk between 1 and 5), launch_date date, benchmark_id uuid references benchmarks,
  fact_sheet_url text check (fact_sheet_url like 'https://%'), phs_url text check (phs_url like 'https://%'), phs_date date, official_url text check (official_url like 'https://%'),
  unique (provider_id, name)
);
create table share_classes (
  id uuid primary key default gen_random_uuid(), fund_id uuid not null references funds on delete cascade, name text not null default 'MYR', isin text unique, currency char(3) not null default 'MYR',
  size_million numeric(14,2) check (size_million >= 0), size_date date, verified_at timestamptz, verified_by uuid references auth.users, unique (fund_id, name),
  check ((verified_at is null) = (verified_by is null))
);
create table data_sources (
  id uuid primary key default gen_random_uuid(), share_class_id uuid references share_classes on delete cascade, benchmark_id uuid references benchmarks on delete cascade, kind text not null check (kind in ('nav','dist','split','fund')),
  name text not null, url text check (url like 'https://%'), document_date date, imported_at timestamptz not null default now(), imported_by uuid default auth.uid() references auth.users, row_count integer not null default 0, file_name text,
  check (num_nonnulls(share_class_id, benchmark_id) = 1)
);
-- One price per class per day. Every price names its source.
create table nav_history (share_class_id uuid not null references share_classes on delete cascade, price_date date not null, nav numeric(18,6) not null check (nav > 0), source_id uuid not null references data_sources, primary key (share_class_id, price_date));
create table benchmark_history (benchmark_id uuid not null references benchmarks on delete cascade, price_date date not null, value numeric(18,6) not null check (value > 0), source_id uuid not null references data_sources, primary key (benchmark_id, price_date));
create table distributions (share_class_id uuid not null references share_classes on delete cascade, ex_date date not null, per_unit numeric(18,6) not null check (per_unit > 0), source_id uuid not null references data_sources, primary key (share_class_id, ex_date));
create table unit_splits (share_class_id uuid not null references share_classes on delete cascade, split_date date not null, ratio numeric(12,6) not null check (ratio > 0), source_id uuid not null references data_sources, primary key (share_class_id, split_date));
-- Percent. Management and trustee fees are already inside NAV and must never be deducted from returns.
create table fees (share_class_id uuid not null references share_classes on delete cascade, kind text not null check (kind in ('management','trustee','sales','redemption','switching')), percent numeric(6,3) not null check (percent between 0 and 15), effective_from date not null default '1900-01-01', primary key (share_class_id, kind, effective_from));
create table fund_holdings (id uuid primary key default gen_random_uuid(), fund_id uuid not null references funds on delete cascade, kind text not null check (kind in ('holding','sector','country')), name text not null, percent numeric(6,2) not null check (percent between 0 and 100), as_of date not null, unique (fund_id, kind, name, as_of));

-- New or changed prices remove the verified mark until someone checks them again.
create function unverify() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then update wealth_lens.share_classes set verified_at = null, verified_by = null where id = old.share_class_id and verified_at is not null; end if;
  if tg_op <> 'DELETE' then update wealth_lens.share_classes set verified_at = null, verified_by = null where id = new.share_class_id and verified_at is not null; end if;
  return null;
end $$;
create trigger nav_unverify after insert or update or delete on nav_history for each row execute function unverify();
create trigger dist_unverify after insert or update or delete on distributions for each row execute function unverify();
create trigger split_unverify after insert or update or delete on unit_splits for each row execute function unverify();

-- Locked by default: signed-in people may read, only listed editors may write.
create table editors (user_id uuid primary key references auth.users on delete cascade);
create function is_editor() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from wealth_lens.editors where user_id = (select auth.uid())) $$;
revoke all on function is_editor() from public; grant execute on function is_editor() to authenticated;
grant usage on schema wealth_lens to authenticated;
do $$ declare t text; begin
  foreach t in array array['providers','benchmarks','funds','share_classes','data_sources','nav_history','benchmark_history','distributions','unit_splits','fees','fund_holdings'] loop
    execute format('alter table wealth_lens.%I enable row level security', t);
    execute format('grant select, insert, update, delete on wealth_lens.%I to authenticated', t);
    execute format('create policy read on wealth_lens.%I for select to authenticated using (true)', t);
    execute format('create policy add on wealth_lens.%I for insert to authenticated with check ((select wealth_lens.is_editor()))', t);
    execute format('create policy change on wealth_lens.%I for update to authenticated using ((select wealth_lens.is_editor())) with check ((select wealth_lens.is_editor()))', t);
    execute format('create policy remove on wealth_lens.%I for delete to authenticated using ((select wealth_lens.is_editor()))', t);
  end loop;
end $$;
alter table editors enable row level security;
