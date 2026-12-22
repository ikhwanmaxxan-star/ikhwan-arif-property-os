-- When a channel post is edited to say BOOKED, SOLD or REOPEN, the saved listing follows it.
-- Only an edited text counts: sending the same post again never undoes a status the owner set by hand.
do $do$
declare
  d text := pg_get_functiondef('public.import_master(uuid, jsonb, int)'::regprocedure);
  old_set text := 'rental_price = coalesce(excluded.rental_price, m.rental_price)
      where (coalesce(excluded.asking_price, m.asking_price), coalesce(excluded.rental_price, m.rental_price))
        is distinct from (m.asking_price, m.rental_price)';
  says text := '(excluded.availability <> ''Unverified'' and excluded.availability <> m.availability and excluded.description is distinct from m.description
        and (excluded.availability <> ''Recheck Required'' or m.availability in (''Reserved'', ''Withdrawn'')))';
begin
  if position(old_set in d) = 0 then raise exception 'import_master has changed; update this migration'; end if;
  execute replace(d, old_set, 'rental_price = coalesce(excluded.rental_price, m.rental_price),
        availability = case when ' || says || ' then excluded.availability else m.availability end,
        description = case when ' || says || ' then excluded.description else m.description end
      where (coalesce(excluded.asking_price, m.asking_price), coalesce(excluded.rental_price, m.rental_price))
        is distinct from (m.asking_price, m.rental_price) or ' || says);
end $do$;
