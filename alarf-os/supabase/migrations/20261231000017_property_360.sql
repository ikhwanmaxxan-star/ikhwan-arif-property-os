-- Phase 02: tasks, the person responsible for a project, and a history of what was changed.
-- Additive: no existing row is changed or removed.
-- Undo: supabase/rollback/20261231000017_property_360.sql

-- Null means the owner of the company.
alter table public.projects add column responsible_id uuid references public.staff (id) on delete set null;
create index on public.projects (responsible_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  notes text check (length(notes) <= 1000),
  due_on date,
  staff_id uuid references public.staff (id) on delete set null,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.tasks (project_id);
create index on public.tasks (user_id);
create index on public.tasks (staff_id);
revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
alter table public.tasks enable row level security;
create policy "owner only" on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- What was done and when. Only the triggers below write here, so it cannot be edited from the app.
create table public.activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  subject text not null,
  action text not null check (action in ('added','changed','cancelled','removed','done','reopened')),
  detail jsonb not null default '{}'
);
create index on public.activity (project_id, at desc);
create index on public.activity (user_id);
revoke all on public.activity from anon, authenticated;
grant select on public.activity to authenticated;
alter table public.activity enable row level security;
create policy "owner reads" on public.activity for select to authenticated using (user_id = (select auth.uid()));

create function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  r jsonb := coalesce(n, o); pid uuid := (case when tg_table_name = 'projects' then r ->> 'id' else r ->> 'project_id' end)::uuid;
  act text := case tg_op when 'INSERT' then 'added' when 'DELETE' then 'removed' else 'changed' end; d jsonb; diff jsonb; keep text[];
begin
  -- When the whole project is deleted there is nothing left to describe.
  if not exists (select 1 from public.projects p where p.id = pid) then return null; end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(x.key, jsonb_build_array(o -> x.key, x.value)) into diff from jsonb_each(n) x
      where x.value is distinct from o -> x.key and x.key not in ('no_receipt', 'media', 'slug');
    if diff is null then return null; end if;
    if diff ? 'voided_at' then act := 'cancelled'; end if;
    if tg_table_name = 'tasks' and diff ? 'done_at' then act := case when n ->> 'done_at' is null then 'reopened' else 'done' end; end if;
    -- People are shown by name, and long text only as having changed.
    if diff ? 'owner_id' then diff := diff - 'owner_id' || jsonb_build_object('owner', jsonb_build_array((select x.name from public.owners x where x.id = (o ->> 'owner_id')::uuid), (select x.name from public.owners x where x.id = (n ->> 'owner_id')::uuid))); end if;
    if diff ? 'responsible_id' then diff := diff - 'responsible_id' || jsonb_build_object('responsible', jsonb_build_array((select x.name from public.staff x where x.id = (o ->> 'responsible_id')::uuid), (select x.name from public.staff x where x.id = (n ->> 'responsible_id')::uuid))); end if;
    if diff ? 'staff_id' then diff := diff - 'staff_id' || jsonb_build_object('staff', jsonb_build_array((select x.name from public.staff x where x.id = (o ->> 'staff_id')::uuid), (select x.name from public.staff x where x.id = (n ->> 'staff_id')::uuid))); end if;
    if diff ? 'notes' then diff := diff || '{"notes": []}'; end if;
    if diff ? 'about' then diff := diff || '{"about": []}'; end if;
  end if;
  keep := case tg_table_name when 'projects' then array['name'] when 'expenses' then array['category','amount','paid_to','refund','void_reason'] when 'vouchers' then array['no','amount','payee','void_reason']
    when 'sale_money' then array['kind','amount','void_reason'] when 'documents' then array['kind','name'] when 'media' then array['kind'] when 'listings' then array['open'] else array['title'] end;
  select coalesce(jsonb_object_agg(x.key, x.value), '{}') into d from jsonb_each(r) x where x.key = any (keep) and x.value <> 'null';
  if act = 'changed' then d := d || jsonb_build_object('changes', diff); end if;
  insert into public.activity (user_id, project_id, subject, action, detail) values ((r ->> 'user_id')::uuid, pid, tg_table_name, act, d);
  return null;
end $$;
revoke execute on function public.log_activity() from public, anon, authenticated;
create trigger log_activity after insert or update on public.projects for each row execute function public.log_activity();
create trigger log_activity after insert or update on public.expenses for each row execute function public.log_activity();
create trigger log_activity after insert or update on public.vouchers for each row execute function public.log_activity();
create trigger log_activity after insert or update on public.sale_money for each row execute function public.log_activity();
create trigger log_activity after insert or delete on public.media for each row execute function public.log_activity();
create trigger log_activity after insert or delete on public.documents for each row execute function public.log_activity();
create trigger log_activity after insert or update on public.listings for each row execute function public.log_activity();
create trigger log_activity after insert or update or delete on public.tasks for each row execute function public.log_activity();

-- ---------------------------------------------------------------- the same totals as before, with the responsible person
drop view public.project_summary;
create view public.project_summary with (security_invoker = true) as
select p.*,
  coalesce(e.spent, 0)::numeric(14,2) as spent, coalesce(e.advance, 0)::numeric(14,2) as advance, coalesce(e.reno, 0)::numeric(14,2) as reno_spent, coalesce(e.agent, 0)::numeric(14,2) as agent_spent, coalesce(e.legal, 0)::numeric(14,2) as legal_spent,
  coalesce(e.finance, 0)::numeric(14,2) as finance_spent, coalesce(e.holding, 0)::numeric(14,2) as holding_spent, coalesce(e.marketing, 0)::numeric(14,2) as marketing_spent, e.first_spent,
  coalesce(m.received, 0)::numeric(14,2) as received, coalesce(m.receipts, 0)::integer as receipts, coalesce(m.owner_settled, 0)::numeric(14,2) as owner_settled,
  o.name as owner_name, o.phone as owner_phone, s.name as responsible_name,
  (select m.path from public.media m where m.project_id = p.id and m.kind <> 'video'
    order by (m.kind = 'after') desc, m.created_at limit 1) as cover_path
from public.projects p left join public.owners o on o.id = p.owner_id left join public.staff s on s.id = p.responsible_id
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
      from public.staff s where s.user_id = uid and s.active),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'due_on', t.due_on, 'project_id', p.id, 'no', p.no) order by t.due_on), '[]')
      from public.tasks t join public.projects p on p.id = t.project_id
      where t.user_id = uid and t.done_at is null and p.archived_at is null and t.due_on <= (now() at time zone 'Asia/Kuala_Lumpur')::date)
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
    'activity', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.activity t))
$$;
