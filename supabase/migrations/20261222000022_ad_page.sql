-- THE PAGE BEHIND THE OWNER'S FACEBOOK AD
-- Someone taps the ad, leaves a name and number, and is recorded in Owner Assistant as Raw before WhatsApp opens. No WhatsApp partner is needed.

create table public.lead_links (
  user_id uuid primary key default auth.uid() references public.users (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{24,64}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.lead_links enable row level security;
create policy "owner only" on public.lead_links for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "team owner only" on public.lead_links as restrictive for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
revoke all on public.lead_links from anon, authenticated;
grant select, insert, update, delete on public.lead_links to authenticated;

-- The caller is signed out: only what the ad itself already says about the owner
create function public.ad_page(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', u.full_name, 'ren', u.ren_number, 'agency', u.agency_name, 'phone', u.phone)
  from public.lead_links l join public.users u on u.id = l.user_id where l.token = p_token and l.active
$$;

-- Nothing in the answer tells whether a number was known. A number that comes back never changes the name or category the owner sees.
create function public.ad_lead(p_token text, p_name text, p_phone text, p_about text) returns void language plpgsql security definer set search_path = '' as $$
declare o uuid; tel text := public.normalize_phone(p_phone); who text := btrim(p_name); about text := nullif(left(btrim(coalesce(p_about, '')), 300), ''); c public.assistant_chats;
begin
  select user_id into o from public.lead_links where token = p_token and active for update; -- one at a time, so a double tap is one lead
  if o is null then raise exception 'Link closed' using errcode = 'P0002'; end if;
  if tel is null or length(tel) not between 9 and 15 or who is null or length(who) not between 2 and 160 then raise exception 'Check the name and number' using errcode = '22023'; end if;
  if exists (select 1 from public.assistant_blocked where user_id = o and (phone = tel or contact = tel)) then return; end if;
  select * into c from public.assistant_chats where user_id = o and (phone = tel or contact = tel) order by last_in_at desc limit 1;
  if c.id is not null then
    update public.assistant_chats set last_in_at = greatest(last_in_at, now()),
      note = case when about is null or position(about in coalesce(note, '')) > 0 or length(coalesce(note, '')) + length(about) > 1900 then note else concat_ws(E'\n', note, about) end where id = c.id;
    return;
  end if;
  if (select count(*) from public.assistant_chats where user_id = o and ad_id = 'page' and created_at > now() - interval '1 day') >= 300 then raise exception 'Too many leads' using errcode = '54000'; end if;
  insert into public.assistant_chats (user_id, contact, phone, name, number_id, ad_id, handler, handler_reason, last_in_at, note)
    values (o, tel, tel, who, 'manual', 'page', 'Human', 'From your ad page', now(), about);
end $$;
revoke execute on function public.ad_page(text), public.ad_lead(text, text, text, text) from public, anon, authenticated;
grant execute on function public.ad_page(text), public.ad_lead(text, text, text, text) to anon, authenticated;
