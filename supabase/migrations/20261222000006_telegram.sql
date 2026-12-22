-- TELEGRAM through the owner's own bot. Nothing here reads a personal account or a channel's past messages.
--   * the owner forwards listings to the bot by hand, or
--   * a channel's admin adds the bot, and the owner records who agreed before anything is saved
--   * the bot token is used once to connect and is never stored; only a hash of the webhook secret is kept

create table public.telegram_bots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references public.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,64}$'),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  link_code text check (length(link_code) between 16 and 64),
  owner_chat_id bigint,
  import_id uuid,
  last_received_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete set null (import_id)
);

create table public.telegram_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  chat_id bigint not null,
  title text not null check (length(title) between 1 and 160),
  username text check (length(username) <= 64),
  status text not null default 'Waiting' check (status in ('Waiting','Allowed','Paused','Removed')),
  allowed_by text check (length(btrim(allowed_by)) between 2 and 160),
  allowed_on date,
  last_post_at timestamptz,
  import_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, chat_id),
  check (status <> 'Allowed' or (allowed_by is not null and allowed_on is not null)),
  foreign key (import_id, user_id) references public.import_jobs (id, user_id) on delete set null (import_id)
);
create index telegram_bots_import on public.telegram_bots (import_id);
create index telegram_channels_import on public.telegram_channels (import_id);

alter table public.telegram_bots enable row level security;
alter table public.telegram_channels enable row level security;
create policy "owner only" on public.telegram_bots for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.telegram_channels for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.telegram_bots, public.telegram_channels from anon, authenticated;
grant select, insert, update, delete on public.telegram_bots, public.telegram_channels to authenticated;

alter table public.import_jobs drop constraint import_jobs_kind_check,
  add constraint import_jobs_kind_check check (kind in ('CSV','Excel','JSON','Text','Telegram'));

-- The only way in for the webhook. The caller is signed out, so the secret decides whose data this is.
create function public.telegram_receive(p_bot uuid, p_secret text, p_event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.telegram_bots; c public.telegram_channels; job uuid; res jsonb;
  kind text := p_event ->> 'type'; chat bigint := (p_event ->> 'chat_id')::bigint;
  rows jsonb := coalesce(p_event -> 'rows', '[]'); name text := left(coalesce(nullif(btrim(p_event ->> 'title'), ''), 'Channel'), 160);
begin
  select * into b from public.telegram_bots
    where id = p_bot and secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex') for update;
  if not found then raise exception 'Unknown bot' using errcode = '42501'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b.user_id, 'role', 'authenticated')::text, true);

  if kind = 'start' then
    if b.link_code is null or b.link_code is distinct from p_event ->> 'code' then return '{"result":"stranger"}'; end if;
    update public.telegram_bots set owner_chat_id = chat, link_code = null, last_received_at = now() where id = b.id;
    return '{"result":"linked"}';
  elsif kind = 'forward' then
    if b.owner_chat_id is distinct from chat then return '{"result":"stranger"}'; end if;
    job := b.import_id;
  elsif kind in ('member', 'post') then
    select * into c from public.telegram_channels where user_id = b.user_id and chat_id = chat;
    if kind = 'member' and not (p_event ->> 'active')::boolean then
      update public.telegram_channels set status = 'Removed' where id = c.id;
      return '{"result":"noted"}';
    end if;
    if c.id is null then
      if (select count(*) from public.telegram_channels where user_id = b.user_id) >= 200 then return '{"result":"ignored"}'; end if;
      insert into public.telegram_channels (user_id, chat_id, title, username) values (b.user_id, chat, name, p_event ->> 'username');
      return '{"result":"waiting"}';
    end if;
    -- A bot that was taken out and added again needs a fresh yes
    update public.telegram_channels set title = name, username = p_event ->> 'username',
      status = case when status = 'Removed' then 'Waiting' else status end where id = c.id;
    if kind = 'member' or c.status <> 'Allowed' then return '{"result":"waiting"}'; end if;
    job := c.import_id;
  else return '{"result":"ignored"}';
  end if;

  if job is null then
    insert into public.import_jobs (user_id, file_name, kind, source_channel)
      values (b.user_id, case when kind = 'post' then name else 'Forwarded to bot' end, 'Telegram', case when kind = 'post' then name end) returning id into job;
    if kind = 'post' then update public.telegram_channels set import_id = job where id = c.id;
    else update public.telegram_bots set import_id = job where id = b.id; end if;
  end if;
  res := public.import_master(job, rows, coalesce((p_event ->> 'failed')::int, 0))::jsonb;
  update public.telegram_bots set last_received_at = now() where id = b.id;
  if kind = 'post' then update public.telegram_channels set last_post_at = now() where id = c.id; end if;
  return res || jsonb_build_object('result', 'saved', 'listings', (
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'title', m.title) order by m.code), '[]')
    from public.master_listings m where m.user_id = b.user_id and m.source_key in (select r ->> 'source_key' from jsonb_array_elements(rows) r)));
end $$;
revoke execute on function public.telegram_receive(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.telegram_receive(uuid, text, jsonb) to anon;
