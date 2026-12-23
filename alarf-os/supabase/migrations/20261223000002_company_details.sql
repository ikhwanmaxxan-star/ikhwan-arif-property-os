-- Company details for the headline. The values live only here, never in the code.
alter table public.settings
  add column ssm text check (length(ssm) <= 60),
  add column address text check (length(address) <= 300),
  add column bank_name text check (length(bank_name) <= 60),
  add column bank_account text check (length(bank_account) <= 40);
