-- Aggregates and lookups. All are SECURITY INVOKER, so RLS still applies.

create function public.dashboard_stats() returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'properties', (select json_build_object(
        'total', count(*),
        'active', count(*) filter (where effective_listing_status = 'Active'),
        'available', count(*) filter (where effective_status = 'Available'),
        'reserved', count(*) filter (where effective_status = 'Reserved'),
        'sold', count(*) filter (where effective_status = 'Sold'),
        'rented', count(*) filter (where effective_status = 'Rented'),
        'expired', count(*) filter (where effective_status = 'Expired'))
      from public.properties_view),
    'leads', (select json_build_object(
        'total', count(*),
        'new', count(*) filter (where status = 'New'),
        'active_buyers', count(*) filter (where category = 'Buyer' and status not in ('Converted','Lost')),
        'active_owners', count(*) filter (where category = 'Owner' and status not in ('Converted','Lost')),
        'hot', count(*) filter (where classification = 'Hot' and status not in ('Converted','Lost')),
        'needs_follow_up', count(*) filter (where needs_follow_up))
      from public.leads_view),
    'tasks', (select json_build_object(
        'overdue', count(*) filter (where effective_status = 'Overdue'),
        'today', count(*) filter (where effective_status = 'Pending' and due_date = public.kl_today()))
      from public.follow_up_tasks_view))
$$;

create function public.task_counts() returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'today', count(*) filter (where effective_status = 'Pending' and due_date = public.kl_today()),
    'upcoming', count(*) filter (where effective_status = 'Pending' and due_date > public.kl_today()),
    'overdue', count(*) filter (where effective_status = 'Overdue'),
    'completed', count(*) filter (where effective_status = 'Completed'))
  from public.follow_up_tasks_view
$$;

create function public.property_filter_options() returns json
language sql stable set search_path = '' as $$
  select json_build_object('areas', coalesce((select json_agg(a order by a)
    from (select distinct area as a from public.properties) s), '[]'::json))
$$;

-- Reports: properties by date added, leads by date created, tasks by due date.
-- Null bounds mean "no limit".
create function public.report_data(p_from date default null, p_to date default null) returns json
language sql stable set search_path = '' as $$
  with p as (
    select * from public.properties_view
    where (p_from is null or date_added >= p_from) and (p_to is null or date_added <= p_to)
  ), l as (
    select * from public.leads
    where (p_from is null or (created_at at time zone 'Asia/Kuala_Lumpur')::date >= p_from)
      and (p_to is null or (created_at at time zone 'Asia/Kuala_Lumpur')::date <= p_to)
  ), t as (
    select * from public.follow_up_tasks_view
    where (p_from is null or due_date >= p_from) and (p_to is null or due_date <= p_to)
  )
  select json_build_object(
    'property_total', (select count(*) from p),
    'lead_total', (select count(*) from l),
    'lead_converted', (select count(*) from l where status = 'Converted'),
    -- completion rate counts tasks that have fallen due, plus any finished early
    'task_due', (select count(*) from t where status = 'Completed' or due_date <= public.kl_today()),
    'task_completed', (select count(*) from t where status = 'Completed'),
    'by_state', (select coalesce(json_agg(s), '[]') from (select state as label, count(*) as value from p group by 1 order by 2 desc, 1) s),
    'by_area', (select coalesce(json_agg(s), '[]') from (select area || ', ' || state as label, count(*) as value from p group by 1 order by 2 desc, 1 limit 10) s),
    'by_category', (select coalesce(json_agg(s), '[]') from (select category as label, count(*) as value from p group by 1 order by 2 desc, 1) s),
    'by_transaction', (select coalesce(json_agg(s), '[]') from (select transaction_type as label, count(*) as value from p group by 1 order by 2 desc, 1) s),
    'by_status', (select coalesce(json_agg(s), '[]') from (select effective_status as label, count(*) as value from p group by 1 order by 2 desc, 1) s),
    'by_sale_price', (select coalesce(json_agg(json_build_object('label', label, 'value', value) order by ord), '[]') from (
        select case when asking_price < 300000 then 1 when asking_price < 500000 then 2 when asking_price < 750000 then 3
                    when asking_price < 1000000 then 4 when asking_price < 2000000 then 5 else 6 end as ord,
               case when asking_price < 300000 then 'Below RM 300k' when asking_price < 500000 then 'RM 300k – 499k'
                    when asking_price < 750000 then 'RM 500k – 749k' when asking_price < 1000000 then 'RM 750k – 999k'
                    when asking_price < 2000000 then 'RM 1m – 1.99m' else 'RM 2m and above' end as label,
               count(*) as value
        from p where transaction_type <> 'For Rent' group by 1, 2) s),
    'by_rental_price', (select coalesce(json_agg(json_build_object('label', label, 'value', value) order by ord), '[]') from (
        select case when rental_price < 1000 then 1 when rental_price < 2000 then 2 when rental_price < 3000 then 3
                    when rental_price < 5000 then 4 else 5 end as ord,
               case when rental_price < 1000 then 'Below RM 1,000' when rental_price < 2000 then 'RM 1,000 – 1,999'
                    when rental_price < 3000 then 'RM 2,000 – 2,999' when rental_price < 5000 then 'RM 3,000 – 4,999'
                    else 'RM 5,000 and above' end as label,
               count(*) as value
        from p where transaction_type <> 'For Sale' group by 1, 2) s),
    'leads_by_source', (select coalesce(json_agg(s), '[]') from (select source as label, count(*) as value, count(*) filter (where status = 'Converted') as converted from l group by 1 order by 2 desc, 1) s),
    'leads_by_category', (select coalesce(json_agg(s), '[]') from (select category as label, count(*) as value, count(*) filter (where status = 'Converted') as converted from l group by 1 order by 2 desc, 1) s),
    'leads_by_status', (select coalesce(json_agg(s), '[]') from (select status as label, count(*) as value from l group by 1 order by 2 desc, 1) s))
$$;

-- Likely duplicates of a listing being entered. A match needs either the same
-- address, or the same project/street plus the same category and a matching
-- size, unit floor or owner phone.
create function public.find_duplicate_properties(
  p_title text, p_category text, p_area text,
  p_address text default null, p_project text default null, p_built_up numeric default null,
  p_floor text default null, p_owner_phone text default null, p_exclude uuid default null
) returns table (id uuid, code text, title text, area text, effective_status text, reason text)
language sql stable set search_path = '' as $$
  select v.id, v.code, v.title, v.area, v.effective_status,
    case when m.address then 'Same address'
         when m.title then 'Same title and area'
         when m.project and m.owner then 'Same project and owner phone'
         else 'Same project, category, size and floor' end
  from public.properties_view v
  cross join lateral (select
    length(public.normalize_text(p_address)) >= 10
      and public.normalize_text(v.full_address) = public.normalize_text(p_address) as address,
    public.normalize_text(v.title) = public.normalize_text(p_title)
      and public.normalize_text(v.area) = public.normalize_text(p_area) as title,
    public.normalize_text(p_project) <> ''
      and public.normalize_text(v.project_name) = public.normalize_text(p_project) as project,
    coalesce(public.normalize_phone(v.owner_phone) = public.normalize_phone(p_owner_phone), false) as owner,
    v.category = p_category
      and coalesce(abs(v.built_up_sqft - p_built_up) <= p_built_up * 0.01, false)
      and public.normalize_text(p_floor) <> ''
      and public.normalize_text(v.floor_level) = public.normalize_text(p_floor) as unit
  ) m
  where (p_exclude is null or v.id <> p_exclude)
    and (m.address or m.title or (m.project and (m.owner or m.unit)))
  order by m.address desc, v.created_at desc
  limit 5
$$;

-- Swap the main photo in one statement so the one-main index always holds.
create function public.set_main_image(p_image uuid) returns void
language plpgsql set search_path = '' as $$
declare pid uuid;
begin
  select property_id into pid from public.property_images where id = p_image;
  if pid is null then raise exception 'Photo not found' using errcode = 'P0002'; end if;
  update public.property_images set is_main = false where property_id = pid and is_main;
  update public.property_images set is_main = true where id = p_image;
end $$;

revoke execute on function public.dashboard_stats(), public.task_counts(), public.property_filter_options(),
  public.report_data(date, date), public.set_main_image(uuid),
  public.find_duplicate_properties(text,text,text,text,text,numeric,text,text,uuid) from public, anon;
grant execute on function public.dashboard_stats(), public.task_counts(), public.property_filter_options(),
  public.report_data(date, date), public.set_main_image(uuid),
  public.find_duplicate_properties(text,text,text,text,text,numeric,text,text,uuid) to authenticated;
