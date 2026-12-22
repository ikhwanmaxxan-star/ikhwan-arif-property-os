-- OWNER ASSISTANT: answers owners who tap a Click-to-WhatsApp ad, and hands them to the owner of this system.
--   * a chat starts only from an ad marked as an owner ad; every other message is dropped without being stored
--   * the webhook is signed out, so each function it may call checks a secret of which only the hash is kept
--   * whether a reply may be sent is decided here, under a lock, after it was written

create table public.assistant_settings (
  user_id uuid primary key default auth.uid() references public.users (id) on delete cascade,
  mode text not null default 'Off' check (mode in ('Off','Draft','Live')),
  secret_hash text not null unique check (secret_hash ~ '^[0-9a-f]{64}$'),
  services text not null check (length(btrim(services)) between 1 and 1500),
  prompt_version text not null check (length(prompt_version) <= 64),
  tested_version text check (length(tested_version) <= 64),
  tested_at timestamptz,
  suite_version text check (length(suite_version) <= 64),
  suite_passed int[] not null default '{}', -- which test conversations passed on suite_version
  last_received_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.assistant_ads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  ad_id text not null check (length(ad_id) between 1 and 200),
  headline text check (length(headline) <= 300),
  use text not null default 'New' check (use in ('New','Owner','Ignore')),
  chats int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, ad_id)
);

create table public.assistant_blocked (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  contact text not null check (length(contact) between 1 and 200),
  phone text check (length(phone) <= 30),
  created_at timestamptz not null default now(),
  unique (user_id, contact)
);

create table public.assistant_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  contact text not null check (length(contact) between 1 and 200),
  phone text check (length(phone) <= 30),
  name text check (length(name) <= 160),
  number_id text not null check (length(number_id) <= 200),
  ad_id text not null check (length(ad_id) <= 200),
  click_id text check (length(click_id) <= 1000),
  handler text not null default 'AI' check (handler in ('AI','Human','Opted Out')),
  handler_reason text check (length(handler_reason) <= 300),
  facts jsonb not null default '{}',
  written jsonb not null default '{}', -- what the assistant itself put on the lead; anything else there was typed by the owner
  score text check (score in ('Hot','Warm','Cold')),
  lead_id uuid,
  appointment text not null default 'None' check (appointment in ('None','Proposed','Accepted')),
  last_in_at timestamptz not null,
  last_in_id uuid,
  claimed_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, contact),
  unique (id, user_id),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete set null (lead_id)
);
create index assistant_chats_recent on public.assistant_chats (user_id, last_in_at desc);
create index assistant_chats_phone on public.assistant_chats (user_id, phone);
create index assistant_chats_lead on public.assistant_chats (lead_id);

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  chat_id uuid not null,
  wa_id text check (length(wa_id) <= 300),
  author text not null check (author in ('Client','AI','Ikhwan')),
  body text check (length(body) <= 4000),
  media text check (length(media) <= 40),
  state text not null check (state in ('Received','Draft','Sending','Sent','Delivered','Read','Failed','Unknown','Rejected')),
  answers_id uuid,
  at timestamptz not null default now(),
  unique (user_id, wa_id),
  foreign key (chat_id, user_id) references public.assistant_chats (id, user_id) on delete cascade
);
create index assistant_messages_chat on public.assistant_messages (chat_id, at);
create unique index assistant_messages_one_answer on public.assistant_messages (chat_id, answers_id) where author = 'AI' and state <> 'Rejected';

do $$
declare t text;
begin
  foreach t in array array['assistant_settings','assistant_ads','assistant_blocked','assistant_chats','assistant_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner only" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Live only after the test conversations passed on exactly these instructions
create function public.guard_assistant_mode() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.mode = 'Live' and new.tested_version is distinct from new.prompt_version then
    if tg_op = 'UPDATE' and old.mode = 'Live' then new.mode := 'Draft';
    else raise exception 'Run the test conversations first' using errcode = '23514'; end if;
  end if;
  if new.mode = 'Live' and (tg_op = 'INSERT' or old.mode <> 'Live') and not exists (select 1 from public.assistant_ads where user_id = new.user_id and use = 'Owner') then
    raise exception 'Mark an owner ad first' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger assistant_settings_mode before insert or update on public.assistant_settings for each row execute function public.guard_assistant_mode();

-- Without an owner ad there is nobody to answer, so Live ends; messages of running chats still arrive
create function public.guard_assistant_ads() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.assistant_ads where user_id = old.user_id and use = 'Owner') then
    update public.assistant_settings set mode = 'Draft' where user_id = old.user_id and mode = 'Live';
  end if;
  return null;
end $$;
create trigger assistant_ads_live after update of use or delete on public.assistant_ads for each row when (old.use = 'Owner') execute function public.guard_assistant_ads();

create function public.guard_assistant_handler() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.handler = 'Opted Out' and new.handler = 'AI' then raise exception 'This client asked not to be messaged' using errcode = '23514'; end if;
  if new.handler <> 'AI' and old.handler = 'AI' then new.claimed_id := null; end if;
  return new;
end $$;
create trigger assistant_chats_handler before update of handler on public.assistant_chats for each row execute function public.guard_assistant_handler();

-- ---------------------------------------------------------------- inside helpers, not callable from outside
create function public.assistant_enter(p_secret text) returns public.assistant_settings language plpgsql security definer set search_path = '' as $$
declare s public.assistant_settings;
begin
  select * into s from public.assistant_settings where secret_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex');
  if not found then raise exception 'Unknown assistant' using errcode = '42501'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', s.user_id, 'role', 'authenticated')::text, true);
  return s;
end $$;

-- One task and one history line for each reason the owner is called in
create function public.assistant_call_in(p_chat uuid, p_reasons text[]) returns void language plpgsql security definer set search_path = '' as $$
declare c public.assistant_chats; r text; t text; l uuid;
begin
  select * into c from public.assistant_chats where id = p_chat;
  select id into l from public.leads where id = c.lead_id and user_id = c.user_id and not demo;
  foreach r in array coalesce(p_reasons, '{}') loop
    t := left('Owner Assistant: ' || coalesce(nullif(btrim(c.facts ->> 'name'), ''), nullif(btrim(c.name), ''), 'WhatsApp client'), 120) || ' - ' || left(r, 70);
    if not exists (select 1 from public.follow_up_tasks where user_id = c.user_id and not demo and title = t and status = 'Pending') then
      insert into public.follow_up_tasks (user_id, lead_id, title, description, due_at, priority, demo) values (c.user_id, l, t, 'Open the chat in Owner Assistant.', now(), 'High', false);
    end if;
    if l is not null then
      insert into public.lead_activities (user_id, lead_id, activity_type, direction, summary, is_system) values (c.user_id, l, 'WhatsApp', 'Incoming', left('Owner Assistant: ' || r, 300), true);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- called by the webhook
create function public.assistant_receive(p_secret text, p_event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.assistant_settings; c public.assistant_chats; a public.assistant_ads; m uuid; why text; quiet boolean;
  kind text := p_event ->> 'kind'; who text := left(p_event ->> 'contact', 200); tel text := left(public.normalize_phone(p_event ->> 'phone'), 30);
  stamp timestamptz := least((p_event ->> 'at')::timestamptz, now()); ad jsonb := nullif(p_event -> 'ad', 'null'); fresh boolean := false;
begin
  s := public.assistant_enter(p_secret);
  if kind = 'receipt' then
    update public.assistant_messages set state = case p_event ->> 'status' when 'sent' then 'Sent' when 'delivered' then 'Delivered' when 'read' then 'Read' else 'Failed' end
      where user_id = s.user_id and wa_id = p_event ->> 'message_id' and author <> 'Client'
        and state = any (case p_event ->> 'status' when 'read' then array['Sending','Unknown','Sent','Delivered'] when 'delivered' then array['Sending','Unknown','Sent'] else array['Sending','Unknown','Sent'] end)
      returning chat_id into m;
    if m is not null and p_event ->> 'status' = 'failed' then
      update public.assistant_chats set handler = 'Human', handler_reason = 'A message was not delivered' where id = m and handler = 'AI';
      perform public.assistant_call_in(m, array['A message was not delivered']);
      return jsonb_build_object('result', 'human', 'chat_id', m, 'alert', 'A message was not delivered');
    end if;
    return '{"result":"ignored"}';
  end if;
  if kind is null or kind not in ('message', 'echo') or who is null or p_event ->> 'message_id' is null then return '{"result":"ignored"}'; end if;

  -- Two deliveries for one client are handled one after the other
  perform pg_advisory_xact_lock(hashtextextended(s.user_id::text || coalesce(tel, who), 0));
  if exists (select 1 from public.assistant_blocked where user_id = s.user_id and (contact = who or phone = tel)) then return '{"result":"ignored"}'; end if;
  -- Only by what WhatsApp itself says. A number typed in a chat may be somebody else's, whose messages are private.
  select * into c from public.assistant_chats where user_id = s.user_id
    and (contact = who or phone = tel) order by (contact = who) desc, last_in_at desc limit 1 for update;

  if kind = 'echo' then
    if c.id is null then return '{"result":"ignored"}'; end if;
    -- A message the app itself sent, reported back by the provider
    if exists (select 1 from public.assistant_messages where chat_id = c.id and wa_id is null and author <> 'Client' and state in ('Sending', 'Unknown') and body = p_event ->> 'text' and at > now() - interval '10 minutes') then
      return '{"result":"repeated"}';
    end if;
    insert into public.assistant_messages (user_id, chat_id, wa_id, author, body, state, at)
      values (s.user_id, c.id, p_event ->> 'message_id', 'Ikhwan', left(p_event ->> 'text', 4000), 'Sent', stamp) on conflict (user_id, wa_id) do nothing returning id into m;
    if m is null then return '{"result":"repeated"}'; end if;
    update public.assistant_messages set state = 'Rejected' where chat_id = c.id and state = 'Draft';
    update public.assistant_chats set handler = 'Human', handler_reason = 'You replied from your phone' where id = c.id and handler = 'AI';
    return jsonb_build_object('result', 'human', 'chat_id', c.id, 'message_id', m);
  end if;

  if ad is not null then
    insert into public.assistant_ads (user_id, ad_id, headline, chats) values (s.user_id, left(ad ->> 'id', 200), left(ad ->> 'headline', 300), 1)
      on conflict (user_id, ad_id) do update set headline = coalesce(excluded.headline, public.assistant_ads.headline), chats = public.assistant_ads.chats + 1 returning * into a;
    fresh := a.chats = 1;
    if a.use <> 'Owner' and (c.id is null or (p_event ->> 'opt_out')::boolean is not true) then
      if c.handler = 'AI' then -- a known owner who may now be writing about something else
        update public.assistant_messages set state = 'Rejected' where chat_id = c.id and state = 'Draft';
        update public.assistant_chats set handler = 'Human', handler_reason = 'Wrote from another ad' where id = c.id;
        perform public.assistant_call_in(c.id, array['Wrote from another ad']);
        return jsonb_build_object('result', 'human', 'chat_id', c.id, 'alert', 'Wrote from another ad');
      end if;
      return case when a.use = 'New' then jsonb_build_object('result', 'new_ad', 'first', fresh) else '{"result":"ignored"}'::jsonb end;
    end if;
  end if;
  if c.id is null then
    if a.id is null then return '{"result":"ignored"}'; end if;
    insert into public.assistant_chats (user_id, contact, phone, name, number_id, ad_id, click_id, last_in_at)
      values (s.user_id, who, tel, left(p_event ->> 'name', 160), p_event ->> 'number_id', a.ad_id, left(ad ->> 'click_id', 1000), stamp) returning * into c;
  end if;

  insert into public.assistant_messages (user_id, chat_id, wa_id, author, body, media, state, at)
    values (s.user_id, c.id, p_event ->> 'message_id', 'Client', left(p_event ->> 'text', 4000), left(p_event ->> 'media', 40), 'Received', stamp)
    on conflict (user_id, wa_id) do nothing returning id into m;
  if m is null then return '{"result":"repeated"}'; end if;
  update public.assistant_settings set last_received_at = now() where user_id = s.user_id;

  quiet := c.last_in_at < stamp - interval '30 days' and a.id is null;
  if (p_event ->> 'opt_out')::boolean is true then
    update public.assistant_messages set state = 'Rejected' where chat_id = c.id and state = 'Draft';
    update public.assistant_chats set handler = 'Opted Out', handler_reason = 'Asked not to be messaged', last_in_at = greatest(last_in_at, stamp), last_in_id = m where id = c.id;
    return jsonb_build_object('result', 'opted_out', 'chat_id', c.id, 'message_id', m);
  end if;
  if c.handler = 'Opted Out' and stamp <= c.last_in_at then return jsonb_build_object('result', 'opted_out', 'chat_id', c.id, 'message_id', m); end if; -- sent before the opt-out, delivered after it
  if c.handler = 'Opted Out' then why := 'Wrote again after opting out';
  elsif c.handler = 'AI' and p_event ->> 'text' is null then
    why := 'Sent ' || case p_event ->> 'media' when 'audio' then 'a voice note' when 'image' then 'a picture' when 'video' then 'a video' when 'document' then 'a file' when 'location' then 'a location' else 'something the assistant cannot read' end;
  elsif c.handler = 'AI' and quiet then why := 'Wrote again after 30 days'; end if;

  if c.last_in_id is null or stamp >= c.last_in_at then
    update public.assistant_messages set state = 'Rejected' where chat_id = c.id and state = 'Draft';
    update public.assistant_chats set last_in_at = stamp, last_in_id = m where id = c.id;
  end if;
  update public.assistant_chats set phone = coalesce(phone, tel), name = coalesce(name, left(p_event ->> 'name', 160)), number_id = p_event ->> 'number_id',
    handler = case when why is null then handler else 'Human' end, handler_reason = coalesce(why, handler_reason) where id = c.id returning * into c;
  if why is not null then perform public.assistant_call_in(c.id, array[why]); end if;
  return jsonb_build_object('result', case when c.handler = 'AI' then 'stored' else 'human' end, 'chat_id', c.id, 'message_id', m, 'alert', why);
end $$;

-- Hands out the newest message once, with what is needed to answer it
create function public.assistant_claim(p_secret text, p_chat uuid, p_message uuid, p_version text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.assistant_settings; c public.assistant_chats;
begin
  s := public.assistant_enter(p_secret);
  -- The app knows its own instructions, this table the text he can edit; the tests passed on both together
  if s.mode = 'Live' and s.tested_version is distinct from p_version || '.' || md5(s.services) then
    update public.assistant_settings set prompt_version = p_version || '.' || md5(services) where user_id = s.user_id returning * into s; -- the app was updated: back to Draft
  end if;
  select * into c from public.assistant_chats where id = p_chat and user_id = s.user_id for update;
  if c.id is null or s.mode = 'Off' or c.handler <> 'AI' or c.last_in_id is distinct from p_message or c.claimed_id is not distinct from p_message then return null; end if;
  -- Another business's auto-reply could otherwise keep two machines talking
  if (select count(*) from public.assistant_messages where chat_id = c.id and author = 'AI' and state <> 'Rejected' and at > now() - interval '24 hours') >= 25 then
    update public.assistant_chats set handler = 'Human', handler_reason = 'The chat became very long' where id = c.id;
    perform public.assistant_call_in(c.id, array['The chat became very long']);
    return '{"alert":"The chat became very long"}';
  end if;
  update public.assistant_chats set claimed_id = p_message where id = c.id;
  return jsonb_build_object('facts', c.facts, 'services', s.services, 'name', c.name, 'score', c.score, 'number_id', c.number_id, 'contact', c.contact, 'phone', c.phone,
    'lines', (select jsonb_agg(jsonb_build_object('author', x.author, 'body', x.body) order by x.at, x.seen)
      from (select author, coalesce(body, '[' || coalesce(media, 'message') || ']') as body, at, case author when 'Client' then 0 else 1 end as seen from public.assistant_messages
        where chat_id = c.id and state not in ('Draft','Rejected','Failed') order by at desc limit 60) x));
end $$;

create function public.assistant_save_turn(p_secret text, p_chat uuid, p_message uuid, p_turn jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.assistant_settings; c public.assistant_chats; l public.leads; f jsonb := coalesce(p_turn -> 'facts', '{}'); want jsonb; patch jsonb := '{}'; k text; v jsonb;
  m uuid; tel text; why text[] := array(select jsonb_array_elements_text(coalesce(p_turn -> 'alerts', '[]'))); body text := nullif(btrim(p_turn ->> 'reply'), ''); made boolean := false;
begin
  s := public.assistant_enter(p_secret);
  select * into c from public.assistant_chats where id = p_chat and user_id = s.user_id for update;
  select * into s from public.assistant_settings where user_id = s.user_id;
  if c.id is null or s.mode = 'Off' or c.handler <> 'AI' or c.last_in_id is distinct from p_message or c.claimed_id is distinct from p_message then return '{"send":false,"stale":true}'; end if;

  update public.assistant_chats set facts = facts || f, score = p_turn ->> 'score',
    appointment = case when nullif(f ->> 'preferred_time', '') is not null and f ->> 'preferred_time' is distinct from c.facts ->> 'preferred_time' then 'Proposed' else appointment end
    where id = c.id returning * into c;
  f := c.facts;
  tel := coalesce(c.phone, public.normalize_phone(f ->> 'phone'));

  if f ->> 'ownership' in ('owner', 'family') and length(tel) between 9 and 15 then
    if c.lead_id is null then
      select * into l from public.leads where user_id = c.user_id and phone_normalized = tel and category = 'Owner' and not demo;
      if l.id is null then
        insert into public.leads (user_id, full_name, phone, whatsapp, category, source, classification, demo)
          values (c.user_id, case when length(btrim(coalesce(f ->> 'name', c.name, ''))) >= 2 then left(btrim(coalesce(f ->> 'name', c.name)), 160) else 'WhatsApp owner' end, tel, tel, 'Owner', 'Facebook Ads', 'Warm', false)
          on conflict do nothing returning * into l;
        made := l.id is not null;
      end if;
      update public.assistant_chats set lead_id = l.id, written = case when made then '{"classification":"Warm"}'::jsonb else '{}'::jsonb end where id = c.id returning * into c;
    else select * into l from public.leads where id = c.lead_id for update; end if;
    if l.id is not null then
      want := jsonb_strip_nulls(jsonb_build_object('owner_property_address', left(f ->> 'location', 500), 'owner_property_type', f ->> 'property_type', 'owner_expected_price', f -> 'expected_price',
        'owner_reason', left(f ->> 'motivation', 500), 'purchase_timeline', f ->> 'timeline', 'classification', p_turn ->> 'score',
        'owner_urgency', case when f ->> 'timeline' in ('Immediate','Within 1 Month','1-3 Months') then 'High' when f ->> 'timeline' in ('3-6 Months','6-12 Months') then 'Medium' when f ->> 'timeline' is not null then 'Low' end,
        'remarks', case when f ->> 'ownership' = 'family' then 'Acting for the owner (family)' end));
      for k, v in select * from jsonb_each(want) loop
        -- blank, or still what the assistant wrote: anything else was typed by the owner of this system and stays
        if coalesce(to_jsonb(l) -> k, 'null') = 'null' or to_jsonb(l) -> k = c.written -> k then patch := patch || jsonb_build_object(k, v); end if;
      end loop;
      l := jsonb_populate_record(l, patch);
      update public.leads set owner_property_address = l.owner_property_address, owner_property_type = l.owner_property_type, owner_expected_price = l.owner_expected_price, owner_reason = l.owner_reason,
        purchase_timeline = l.purchase_timeline, classification = l.classification, owner_urgency = l.owner_urgency, remarks = l.remarks where id = l.id;
      update public.assistant_chats set written = written || patch where id = c.id;
    end if;
  end if;

  perform public.assistant_call_in(c.id, why);
  if (p_turn ->> 'opt_out')::boolean is true then
    update public.assistant_chats set handler = 'Opted Out', handler_reason = 'Asked not to be messaged' where id = c.id;
    body := null;
  elsif (p_turn ->> 'stop')::boolean is true then
    update public.assistant_chats set handler = 'Human', handler_reason = left(why[1], 300) where id = c.id;
  end if;
  if body is not null then
    insert into public.assistant_messages (user_id, chat_id, author, body, state, answers_id) values (c.user_id, c.id, 'AI', left(body, 4000), case s.mode when 'Live' then 'Sending' else 'Draft' end, p_message) returning id into m;
  end if;
  return jsonb_build_object('send', m is not null and s.mode = 'Live', 'message_id', m, 'lead_id', c.lead_id);
end $$;

-- How a send ended. A message that may or may not have arrived is never sent again by itself.
create function public.assistant_mark(p_secret text, p_message uuid, p_state text, p_wa_id text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.assistant_settings; ch uuid;
begin
  s := public.assistant_enter(p_secret);
  if p_state not in ('Sent', 'Failed', 'Unknown') then raise exception 'Unknown state' using errcode = '22023'; end if;
  update public.assistant_messages set state = p_state, wa_id = coalesce(p_wa_id, wa_id) where id = p_message and user_id = s.user_id and state = 'Sending' returning chat_id into ch;
  if ch is not null and p_state <> 'Sent' then
    update public.assistant_chats set handler = 'Human', handler_reason = 'A reply may not have been sent' where id = ch and handler = 'AI';
    perform public.assistant_call_in(ch, array['A reply may not have been sent']);
  end if;
end $$;

-- Something broke on the way: the chat goes to the owner, and a message that may have left is not sent again
create function public.assistant_trouble(p_secret text, p_chat uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.assistant_settings; c public.assistant_chats;
begin
  s := public.assistant_enter(p_secret);
  select * into c from public.assistant_chats where id = p_chat and user_id = s.user_id for update;
  if c.id is null then return; end if;
  update public.assistant_messages set state = 'Unknown' where chat_id = c.id and author = 'AI' and state = 'Sending';
  update public.assistant_chats set handler = 'Human', handler_reason = left(p_reason, 300) where id = c.id and handler = 'AI';
  perform public.assistant_call_in(c.id, array[left(p_reason, 300)]);
end $$;

-- Where an alert goes and whom it is about; never what was said
create function public.assistant_alert_info(p_secret text, p_chat uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.assistant_settings; c public.assistant_chats;
begin
  s := public.assistant_enter(p_secret);
  select * into c from public.assistant_chats where id = p_chat and user_id = s.user_id;
  return jsonb_build_object('telegram', (select owner_chat_id from public.telegram_bots where user_id = s.user_id), 'name', coalesce(nullif(c.facts ->> 'name', ''), c.name), 'score', c.score);
end $$;

-- ---------------------------------------------------------------- called by the signed-in owner; row level security applies
create function public.assistant_begin_send(p_message uuid, p_body text) returns jsonb language plpgsql set search_path = '' as $$
declare c public.assistant_chats;
begin
  select c2.* into c from public.assistant_chats c2 join public.assistant_messages m on m.chat_id = c2.id where m.id = p_message for update of c2;
  if c.id is null or c.handler = 'Opted Out' then raise exception 'This reply can no longer be sent' using errcode = 'P0001'; end if;
  if c.last_in_at < now() - interval '24 hours' then raise exception 'WhatsApp only allows replies within 24 hours' using errcode = 'P0001'; end if;
  update public.assistant_messages set state = 'Sending', body = p_body, at = now() where id = p_message and state = 'Draft';
  if not found then raise exception 'This reply can no longer be sent' using errcode = 'P0001'; end if;
  return jsonb_build_object('number_id', c.number_id, 'contact', c.contact, 'phone', c.phone, 'message_id', p_message);
end $$;

create function public.assistant_write(p_chat uuid, p_body text) returns jsonb language plpgsql set search_path = '' as $$
declare c public.assistant_chats; m uuid;
begin
  select * into c from public.assistant_chats where id = p_chat for update;
  if c.id is null then raise exception 'Chat not found' using errcode = 'P0001'; end if;
  if c.last_in_at < now() - interval '24 hours' then raise exception 'WhatsApp only allows replies within 24 hours' using errcode = 'P0001'; end if;
  if c.handler = 'Opted Out' then raise exception 'This client asked not to be messaged' using errcode = 'P0001'; end if;
  update public.assistant_messages set state = 'Rejected' where chat_id = c.id and state = 'Draft';
  update public.assistant_chats set handler = 'Human', handler_reason = 'You replied' where id = c.id and handler = 'AI';
  insert into public.assistant_messages (chat_id, author, body, state) values (c.id, 'Ikhwan', p_body, 'Sending') returning id into m;
  return jsonb_build_object('number_id', c.number_id, 'contact', c.contact, 'phone', c.phone, 'message_id', m);
end $$;

create function public.assistant_forget(p_chat uuid) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.assistant_blocked (contact, phone) select contact, phone from public.assistant_chats where id = p_chat on conflict do nothing;
  delete from public.assistant_chats where id = p_chat;
end $$;

revoke execute on function public.guard_assistant_mode(), public.guard_assistant_ads(), public.guard_assistant_handler(), public.assistant_enter(text), public.assistant_call_in(uuid, text[]), public.assistant_receive(text, jsonb),
  public.assistant_claim(text, uuid, uuid, text), public.assistant_save_turn(text, uuid, uuid, jsonb), public.assistant_mark(text, uuid, text, text), public.assistant_alert_info(text, uuid), public.assistant_trouble(text, uuid, text),
  public.assistant_begin_send(uuid, text), public.assistant_write(uuid, text), public.assistant_forget(uuid) from public, anon, authenticated;
grant execute on function public.assistant_receive(text, jsonb), public.assistant_claim(text, uuid, uuid, text), public.assistant_save_turn(text, uuid, uuid, jsonb), public.assistant_mark(text, uuid, text, text), public.assistant_alert_info(text, uuid), public.assistant_trouble(text, uuid, text) to anon;
grant execute on function public.assistant_begin_send(uuid, text), public.assistant_write(uuid, text), public.assistant_forget(uuid) to authenticated;
