-- One consistent copy of every record, for the full backup in Settings. It runs as the signed-in owner, so it holds only what that owner may read.
-- Undo: supabase/rollback/20261230000015_full_backup.sql
grant select on public.voucher_counter to authenticated;
create policy "owner reads" on public.voucher_counter for select to authenticated using (user_id = (select auth.uid()));

create function public.backup_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.settings t),
    'owners', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.owners t),
    'projects', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.projects t),
    'expenses', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.expenses t),
    'vouchers', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.vouchers t),
    'voucher_counter', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.voucher_counter t),
    'media', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.media t),
    'documents', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.documents t),
    'listings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.listings t),
    'staff', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.staff t),
    'payslips', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.payslips t),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.entries t))
$$;
revoke execute on function public.backup_data() from public, anon, authenticated;
grant execute on function public.backup_data() to authenticated;

-- When the last complete backup was downloaded, so the app can ask for the next one.
alter table public.settings add column last_backup timestamptz;
