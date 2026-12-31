-- Undoes 20261230000015_full_backup.sql. Only the date of the last backup is lost.
begin;
alter table public.settings drop column last_backup;
drop function public.backup_data();
drop policy "owner reads" on public.voucher_counter;
revoke select on public.voucher_counter from authenticated;
commit;
