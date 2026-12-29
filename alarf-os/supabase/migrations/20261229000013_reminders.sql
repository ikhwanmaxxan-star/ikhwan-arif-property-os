-- Reminders of records still to be keyed in: a list in the app, and one message to the owner's phone each night.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

-- Some payments never come with a receipt. Marking them stops the reminder.
alter table public.expenses add column no_receipt boolean not null default false;
alter table public.entries add column no_receipt boolean not null default false;

-- The phones and computers that asked for messages.
create table public.push_devices (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
revoke all on public.push_devices from anon, authenticated;
grant select, insert, update, delete on public.push_devices to authenticated;
alter table public.push_devices enable row level security;
create policy "owner only" on public.push_devices for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Keys are made on first use and live only here, out of reach of the API. `url` is where the app sends from; without it nothing is sent.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.push (
  one boolean primary key default true check (one),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  url text, public_key text, private_key text
);
insert into private.push default values;

-- What the list of reminders is worked out from. The app and the nightly message read the same data.
create function private.reminder_data(uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'phone', (select s.phone from public.settings s where s.user_id = uid),
    'today', exists (select 1 from public.expenses e where e.user_id = uid and (e.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date)
          or exists (select 1 from public.entries e where e.user_id = uid and (e.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'no', p.no, 'name', p.name) order by p.no), '[]') from public.projects p where p.user_id = uid and p.status <> 'Terjual' and p.target_price is null),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'project_id', e.project_id, 'no', p.no, 'category', e.category, 'spent_on', e.spent_on, 'amount', e.amount) order by e.spent_on), '[]')
      from public.expenses e join public.projects p on p.id = e.project_id
      where e.user_id = uid and e.receipt_path is null and not e.no_receipt
        and not exists (select 1 from public.vouchers v where v.expense_id = e.id and v.voided_at is null and v.slip_path is not null)),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'ledger', e.ledger, 'on_date', e.on_date, 'amount', e.amount) order by e.on_date), '[]')
      from public.entries e where e.user_id = uid and e.receipt_path is null and not e.no_receipt and e.tax in ('full','half','check','asset')),
    'loans', (select coalesce(jsonb_agg(jsonb_build_object('ledger', e.ledger, 'on_date', e.on_date, 'amount', e.amount, 'party', e.party)), '[]') from public.entries e where e.user_id = uid and e.ledger in ('Loan received', 'Loan repayment')),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'since', coalesce(s.joined_on, s.created_at::date),
        'months', (select coalesce(jsonb_agg(x.month), '[]') from public.payslips x where x.staff_id = s.id and x.voided_at is null)) order by s.name), '[]')
      from public.staff s where s.user_id = uid and s.active)
  )
$$;
create function public.reminder_data() returns jsonb
language sql stable security definer set search_path = '' as $$ select private.reminder_data((select auth.uid())) $$;

-- The app makes the pair of keys once; later calls get the same public key back.
create function public.push_key(new_public text default null, new_private text default null) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'signed out'; end if;
  update private.push set public_key = new_public, private_key = new_private where public_key is null and new_public is not null and new_private is not null;
  return (select public_key from private.push);
end $$;

-- Called by the app's own sender with the secret that only the database hands out.
create function public.push_jobs(given text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('public', c.public_key, 'private', c.private_key, 'people', (
    select coalesce(jsonb_agg(jsonb_build_object('devices', d.list, 'data', private.reminder_data(d.user_id))), '[]')
    from (select user_id, jsonb_agg(jsonb_build_object('endpoint', endpoint, 'keys', jsonb_build_object('p256dh', p256dh, 'auth', auth))) as list from public.push_devices group by user_id) d))
  from private.push c where c.secret = given and c.public_key is not null
$$;
-- Devices that turned messages off are forgotten.
create function public.push_forget(given text, gone text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_devices where endpoint = any (gone) and exists (select 1 from private.push where secret = given)
$$;

create function private.push_send(test boolean) returns void
language plpgsql set search_path = '' as $$
declare c private.push;
begin
  select * into c from private.push;
  if c.url is null or c.public_key is null or not exists (select 1 from public.push_devices) then return; end if;
  perform net.http_post(url := c.url, body := jsonb_build_object('test', test), headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || c.secret), timeout_milliseconds := 20000);
end $$;
create function public.push_test() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'signed out'; end if;
  perform private.push_send(true);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.reminder_data(), public.push_key(text, text), public.push_jobs(text), public.push_forget(text, text[]), public.push_test() from public, anon, authenticated;
grant execute on function public.reminder_data(), public.push_key(text, text), public.push_test() to authenticated;
grant execute on function public.push_jobs(text), public.push_forget(text, text[]) to anon;

-- 9 pm in Malaysia is 13:00 UTC all year.
select cron.schedule('nightly reminder', '0 13 * * *', 'select private.push_send(false)');
