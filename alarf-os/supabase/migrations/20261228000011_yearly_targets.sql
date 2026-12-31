-- Profit wanted for each year, as {"2027": 500000}. Kept per year so changing one never rewrites how another year did.
alter table public.settings add column targets jsonb not null default '{}' check (jsonb_typeof(targets) = 'object');
