-- Access control: one owner, everything else denied.

-- ---------------------------------------------------------------- single-owner sign-up
-- The first account to register owns the system; the database refuses any other.
-- When Team Management is built, replace this trigger with an invitation check.
create function public.enforce_single_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('ia_property_os_owner'));
  if exists (select 1 from auth.users) then
    raise exception 'This is a private system. Registration is closed.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger enforce_single_owner before insert on auth.users
  for each row execute function public.enforce_single_owner();

create function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end $$;
create trigger create_profile after insert on auth.users
  for each row execute function public.create_profile();

create function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.users set email = new.email where id = new.id;
  return new;
end $$;
create trigger sync_profile_email after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- Lets the login page show "create owner account" only while no owner exists.
create function public.is_registration_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from auth.users)
$$;

-- ---------------------------------------------------------------- privileges
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant execute on function public.is_registration_open() to anon, authenticated;
grant execute on function public.make_code(text, bigint), public.normalize_phone(text),
  public.normalize_text(text), public.kl_today() to authenticated;
grant usage on all sequences in schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.properties, public.property_images, public.leads, public.lead_notes,
  public.lead_activities, public.follow_up_tasks, public.calendar_events, public.property_lead_relationships
  to authenticated;
grant update (full_name, phone, agency_name, ren_number, loan_margin, loan_interest_rate, loan_tenure_years)
  on public.users to authenticated;

-- ---------------------------------------------------------------- row level security
alter table public.users enable row level security;
create policy "own profile: read" on public.users for select to authenticated using (id = (select auth.uid()));
create policy "own profile: update" on public.users for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['properties','property_images','leads','lead_notes','lead_activities',
    'follow_up_tasks','calendar_events','property_lead_relationships'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner only" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- photo storage
-- Private bucket; the app shows photos through short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-images', 'property-images', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "property images: read own" on storage.objects for select to authenticated
  using (bucket_id = 'property-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property images: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property images: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'property-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
