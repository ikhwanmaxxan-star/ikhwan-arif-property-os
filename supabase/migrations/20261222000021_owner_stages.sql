-- OWNER LEADS BY CATEGORY
-- Every lead from a Facebook ad lands in Owner Assistant as Raw, and the owner of this system moves it on.
--   * leads of an ad that is not marked yet are kept too; the assistant answers them only once the ad is marked as an owner ad
--   * a lead can be typed in by hand; when that number writes from WhatsApp, its messages join the same lead

alter table public.assistant_chats
  add column stage text not null default 'Raw' check (stage in ('Raw','KIV','Genuine','Pending Inspection','Available','Closed / Booked')),
  add column note text check (length(note) <= 2000);
create index assistant_chats_stage on public.assistant_chats (user_id, stage, last_in_at desc);

create or replace function public.assistant_receive(p_secret text, p_event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
      if a.use = 'Ignore' then return '{"result":"ignored"}'; end if; -- a new ad's leads are kept, but the assistant does not answer them
    end if;
  end if;
  if c.id is null then
    if a.id is null then return '{"result":"ignored"}'; end if;
    insert into public.assistant_chats (user_id, contact, phone, name, number_id, ad_id, click_id, last_in_at, handler, handler_reason)
      values (s.user_id, who, tel, left(p_event ->> 'name', 160), p_event ->> 'number_id', a.ad_id, left(ad ->> 'click_id', 1000), stamp, case a.use when 'New' then 'Human' else 'AI' end, case a.use when 'New' then 'From a new ad' end) returning * into c;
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
  if a.use = 'New' and why is null then return jsonb_build_object('result', 'new_ad', 'first', fresh, 'chat_id', c.id, 'message_id', m); end if;
  return jsonb_build_object('result', case when c.handler = 'AI' then 'stored' else 'human' end, 'chat_id', c.id, 'message_id', m, 'alert', why);
end $$;

-- Once the ad is marked, the assistant may answer the leads nobody has taken over yet
create function public.assistant_ad_marked() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.assistant_chats set handler = 'AI', handler_reason = null where user_id = new.user_id and ad_id = new.ad_id and handler = 'Human' and handler_reason = 'From a new ad';
  return null;
end $$;
create trigger assistant_ads_marked after update of use on public.assistant_ads for each row when (new.use = 'Owner' and old.use <> 'Owner') execute function public.assistant_ad_marked();

create or replace function public.assistant_write(p_chat uuid, p_body text) returns jsonb language plpgsql set search_path = '' as $$
declare c public.assistant_chats; m uuid;
begin
  select * into c from public.assistant_chats where id = p_chat for update;
  if c.id is null then raise exception 'Chat not found' using errcode = 'P0001'; end if;
  if c.number_id = 'manual' then raise exception 'They have not written to your business WhatsApp yet. Write to them from your phone.' using errcode = 'P0001'; end if;
  if c.last_in_at < now() - interval '24 hours' then raise exception 'WhatsApp only allows replies within 24 hours' using errcode = 'P0001'; end if;
  if c.handler = 'Opted Out' then raise exception 'This client asked not to be messaged' using errcode = 'P0001'; end if;
  update public.assistant_messages set state = 'Rejected' where chat_id = c.id and state = 'Draft';
  update public.assistant_chats set handler = 'Human', handler_reason = 'You replied' where id = c.id and handler = 'AI';
  insert into public.assistant_messages (chat_id, author, body, state) values (c.id, 'Ikhwan', p_body, 'Sending') returning id into m;
  return jsonb_build_object('number_id', c.number_id, 'contact', c.contact, 'phone', c.phone, 'message_id', m);
end $$;

create function public.assistant_add(p_name text, p_phone text, p_stage text, p_note text) returns uuid language plpgsql set search_path = '' as $$
declare tel text := public.normalize_phone(p_phone); r uuid;
begin
  if tel is null or length(tel) not between 9 and 15 then raise exception 'Enter a valid phone number' using errcode = 'P0001'; end if;
  if exists (select 1 from public.assistant_blocked where phone = tel or contact = tel) then raise exception 'This number is on your personal list. Remove it under Settings first.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.assistant_chats where phone = tel or contact = tel) then raise exception 'This number is already here' using errcode = 'P0001'; end if;
  insert into public.assistant_chats (contact, phone, name, number_id, ad_id, handler, handler_reason, last_in_at, stage, note)
    values (tel, tel, p_name, 'manual', 'manual', 'Human', 'You added this lead', now(), p_stage, p_note) returning id into r;
  return r;
end $$;
revoke execute on function public.assistant_ad_marked(), public.assistant_add(text, text, text, text) from public, anon, authenticated;
grant execute on function public.assistant_add(text, text, text, text) to authenticated;
