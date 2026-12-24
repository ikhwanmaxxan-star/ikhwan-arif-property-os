-- Team: the owner invites people by link. Every person has their own account and their own records.

alter table public.users add column is_owner boolean not null default false;
update public.users set is_owner = true where id = (select id from public.users order by created_at limit 1);
create unique index users_one_owner on public.users (is_owner) where is_owner;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users where id = (select auth.uid()) and is_owner)
$$;

-- With member_id the link sets a new password for that member; without it, it creates an account.
create table public.team_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  member_id uuid references public.users (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);
create index team_invites_user on public.team_invites (user_id);
create index team_invites_member on public.team_invites (member_id);
create unique index team_invites_open on public.team_invites (email) where used_at is null;
alter table public.team_invites enable row level security;
create policy "owner of the team" on public.team_invites for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_owner())) with check (user_id = (select auth.uid()) and (select public.is_owner()));
revoke all on public.team_invites from anon, authenticated;
grant select, delete on public.team_invites to authenticated;

-- ---------------------------------------------------------------- who may register
-- The first account, or one that accept_invite() is creating in this very transaction. Nobody else.
create or replace function public.enforce_single_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('ia_property_os_owner'));
  if exists (select 1 from auth.users)
    and not exists (select 1 from public.team_invites where email = lower(new.email) and member_id is null and used_at = now()) then
    raise exception 'This is a private system. Registration is closed.' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, full_name, is_owner)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), not exists (select 1 from public.users));
  return new;
end $$;

-- ---------------------------------------------------------------- owner's side
create function public.team_invite(p_email text, p_member uuid, p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(p_email));
begin
  if not public.is_owner() then raise exception 'Only the owner can invite people.' using errcode = '42501'; end if;
  if p_member is not null then
    select email into v_email from public.users where id = p_member and not is_owner;
    if not found then raise exception 'This member no longer exists.' using errcode = 'P0001'; end if;
  elsif exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'This email already has an account.' using errcode = 'P0001';
  end if;
  delete from public.team_invites where email = v_email and used_at is null; -- a new link replaces the old one
  insert into public.team_invites (user_id, member_id, email, token_hash) values (auth.uid(), p_member, v_email, p_hash);
end $$;

create function public.team_members() returns table (id uuid, full_name text, email text, joined timestamptz, last_sign_in timestamptz, paused boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, u.full_name, u.email, u.created_at, a.last_sign_in_at, coalesce(a.banned_until > now(), false)
  from public.users u join auth.users a on a.id = u.id
  where public.is_owner() and not u.is_owner order by u.created_at
$$;

create function public.team_pause(p_member uuid, p_paused boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can do this.' using errcode = '42501'; end if;
  if not exists (select 1 from public.users where id = p_member and not is_owner) then raise exception 'This member no longer exists.' using errcode = 'P0001'; end if;
  update auth.users set banned_until = case when p_paused then now() + interval '100 years' end where id = p_member;
  if p_paused then
    delete from auth.sessions where user_id = p_member;
    delete from public.team_invites where member_id = p_member and used_at is null;
  end if;
end $$;

-- ---------------------------------------------------------------- the invited person's side
create function public.invite_info(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', email, 'reset', member_id is not null) from public.team_invites
  where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex') and used_at is null and expires_at > now()
$$;

-- The link came from the owner in person, so it stands in for a confirmation email.
create function public.accept_invite(p_token text, p_name text, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.team_invites; v_id uuid := gen_random_uuid(); v_hash text;
begin
  if length(p_password) < 10 or octet_length(p_password) > 72 then raise exception 'Use a password of 10 to 72 characters.' using errcode = 'P0001'; end if;
  update public.team_invites set used_at = now()
    where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex') and used_at is null and expires_at > now() returning * into v;
  if not found then raise exception 'This link has expired or was already used. Ask for a new one.' using errcode = 'P0001'; end if;
  v_hash := extensions.crypt(p_password, extensions.gen_salt('bf', 10));
  if v.member_id is not null then
    update auth.users set encrypted_password = v_hash, updated_at = now() where id = v.member_id;
    delete from auth.sessions where user_id = v.member_id;
    return v.email;
  end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter your name.' using errcode = 'P0001'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v.email, v_hash, now(), '{"provider":"email","providers":["email"]}',
      jsonb_build_object('full_name', left(trim(p_name), 120)), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, 'email', jsonb_build_object('sub', v_id::text, 'email', v.email, 'email_verified', true, 'phone_verified', false), now(), now(), now());
  return v.email;
end $$;

-- ---------------------------------------------------------------- the Owner Assistant answers from the owner's own WhatsApp number
do $$
declare t text;
begin
  foreach t in array array['assistant_settings','assistant_ads','assistant_blocked','assistant_chats','assistant_messages'] loop
    execute format('create policy "team owner only" on public.%I as restrictive for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()))', t);
  end loop;
end $$;

revoke execute on function public.is_owner(), public.team_invite(text, uuid, text), public.team_members(), public.team_pause(uuid, boolean),
  public.invite_info(text), public.accept_invite(text, text, text) from public, anon, authenticated;
grant execute on function public.is_owner(), public.team_invite(text, uuid, text), public.team_members(), public.team_pause(uuid, boolean) to authenticated;
grant execute on function public.invite_info(text), public.accept_invite(text, text, text) to anon, authenticated;
