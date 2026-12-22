-- IKHWAN ARIF PROPERTY OS: core schema
-- Conventions
--   * every business row carries user_id; RLS (next migration) keys on it
--   * child tables use composite foreign keys (id, user_id) so a row can never
--     point at another account's record, even though FK checks bypass RLS
--   * status lists are CHECK constraints: extending one is a one-line migration
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- helpers
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Identity columns are fixed once a row exists.
create function public.protect_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id;
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  return new;
end $$;

create function public.protect_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.code := old.code;
  return new;
end $$;

-- PROP-0001 ... PROP-9999, PROP-10000 (never truncates)
create function public.make_code(prefix text, n bigint) returns text
language sql immutable set search_path = '' as $$
  select prefix || '-' || lpad(n::text, greatest(4, length(n::text)), '0')
$$;

-- 012-345 6789, +60 12 345 6789 and 60123456789 all become 60123456789
create function public.normalize_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when d = '' then null
    when d like '00%' then substr(d, 3)
    when d like '0%' then '6' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) s
$$;

create function public.normalize_text(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]', '', 'g')
$$;

create function public.kl_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kuala_Lumpur')::date
$$;

-- ---------------------------------------------------------------- users
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 120),
  email text,
  phone text check (length(phone) <= 30),
  agency_name text check (length(agency_name) <= 120),
  ren_number text check (length(ren_number) <= 40),
  loan_margin numeric(5,2) not null default 90 check (loan_margin between 1 and 100),
  loan_interest_rate numeric(5,2) not null default 4.00 check (loan_interest_rate between 0 and 30),
  loan_tenure_years int not null default 35 check (loan_tenure_years between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger users_updated before update on public.users
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- properties
create sequence public.property_code_seq;
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  code text not null unique default public.make_code('PROP', nextval('public.property_code_seq')),

  title text not null check (length(btrim(title)) between 3 and 200),
  property_type text not null default 'Residential'
    check (property_type in ('Residential','Commercial','Land')),
  category text not null check (category in ('Apartment','Condominium','Serviced Apartment','Flat',
    'Terrace House','Semi-D','Bungalow','Townhouse','Studio','Land','Shop House','Other')),
  market_segment text not null default 'Subsale' check (market_segment in ('Subsale','New Development')),
  transaction_type text not null check (transaction_type in ('For Sale','For Rent','For Sale / Rent')),
  property_status text not null default 'Available'
    check (property_status in ('Available','Pending','Reserved','Sold','Rented','Withdrawn','Expired')),
  listing_status text not null default 'Active' check (listing_status in ('Draft','Active','Inactive')),

  full_address text check (length(full_address) <= 500),
  project_name text check (length(project_name) <= 200),
  building_name text check (length(building_name) <= 200),
  street text check (length(street) <= 200),
  area text not null check (length(area) between 1 and 120),
  city text check (length(city) <= 120),
  state text not null check (state in ('Kuala Lumpur','Selangor','Negeri Sembilan','Putrajaya','Johor',
    'Kedah','Kelantan','Labuan','Melaka','Pahang','Perak','Perlis','Pulau Pinang','Sabah','Sarawak','Terengganu')),
  postcode text check (postcode ~ '^[0-9]{5}$'),

  built_up_sqft numeric(12,2) check (built_up_sqft > 0),
  land_sqft numeric(14,2) check (land_sqft > 0),
  bedrooms int check (bedrooms between 0 and 50),
  bathrooms int check (bathrooms between 0 and 50),
  parking int check (parking between 0 and 100),
  furnishing text check (furnishing in ('Unfurnished','Partially Furnished','Fully Furnished')),
  condition text check (condition in ('New','Excellent','Good','Fair','Needs Renovation')),
  tenure text check (tenure in ('Freehold','Leasehold')),
  title_type text check (title_type in ('Strata Title','Individual Title','Master Title')),
  floor_level text check (length(floor_level) <= 30),
  maintenance_fee numeric(12,2) check (maintenance_fee >= 0),

  asking_price numeric(14,2) check (asking_price > 0),
  expected_price numeric(14,2) check (expected_price > 0),
  market_value numeric(14,2) check (market_value > 0),
  rental_price numeric(12,2) check (rental_price > 0),
  monthly_installment numeric(12,2) check (monthly_installment >= 0),

  owner_name text check (length(owner_name) <= 160),
  owner_phone text check (length(owner_phone) <= 30),
  owner_email text check (length(owner_email) <= 200),
  ownership_verification text not null default 'Not Verified'
    check (ownership_verification in ('Not Verified','In Progress','Verified')),

  description text check (length(description) <= 8000),
  video_url text check (video_url ~* '^https?://'),
  maps_url text check (maps_url ~* '^https?://'),
  marketing_notes text check (length(marketing_notes) <= 4000),
  listing_source text check (length(listing_source) <= 60),

  is_favourite boolean not null default false,
  date_added date not null default public.kl_today(),
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- price used for filtering and sorting: sale price, or rent for rental-only
  list_price numeric(14,2) generated always as
    (case when transaction_type = 'For Rent' then rental_price else asking_price end) stored,
  search_text text generated always as (lower(
    code || ' ' || title || ' ' || coalesce(project_name,'') || ' ' || coalesce(building_name,'') || ' ' ||
    coalesce(full_address,'') || ' ' || coalesce(street,'') || ' ' || area || ' ' || coalesce(city,'') || ' ' ||
    state || ' ' || coalesce(postcode,''))) stored,

  unique (id, user_id),
  check (transaction_type = 'For Rent' or asking_price is not null),
  check (transaction_type = 'For Sale' or rental_price is not null),
  check (expiry_date is null or expiry_date >= date_added)
);
create index properties_user_created on public.properties (user_id, created_at desc);
create index properties_user_price on public.properties (user_id, list_price);
create index properties_user_status on public.properties (user_id, property_status);
create index properties_user_location on public.properties (user_id, state, area);
create index properties_user_category on public.properties (user_id, category, transaction_type);
create index properties_expiry on public.properties (user_id, expiry_date) where expiry_date is not null;
create index properties_search on public.properties using gin (search_text extensions.gin_trgm_ops);

-- ---------------------------------------------------------------- property_images
create table public.property_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  property_id uuid not null,
  storage_path text not null unique,
  is_main boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete cascade,
  -- files live at <user>/<property>/<file>, matching the storage policies
  check (storage_path like user_id::text || '/' || property_id::text || '/%')
);
create index property_images_property on public.property_images (property_id, sort_order);
create unique index property_images_one_main on public.property_images (property_id) where is_main;

-- ---------------------------------------------------------------- leads
create sequence public.lead_code_seq;
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  code text not null unique default public.make_code('LEAD', nextval('public.lead_code_seq')),

  full_name text not null check (length(btrim(full_name)) between 2 and 160),
  phone text not null check (length(phone) <= 30),
  whatsapp text check (length(whatsapp) <= 30),
  email text check (length(email) <= 200),
  category text not null check (category in ('Owner','Buyer','Tenant')),
  preferred_contact text not null default 'WhatsApp'
    check (preferred_contact in ('WhatsApp','Phone Call','SMS','Email')),
  source text not null default 'Other' check (source in ('Facebook Ads','Facebook Marketplace','PropertyGuru',
    'iProperty','Mudah','Referral','Website','Walk-in','WhatsApp','Other')),
  classification text not null default 'Warm' check (classification in ('Hot','Warm','Cold')),
  status text not null default 'New' check (status in ('New','Contacted','Qualified','Viewing Arranged',
    'Negotiation','Converted','Lost','Follow-Up Required')),
  converted_at timestamptz,
  remarks text check (length(remarks) <= 4000),

  -- buyer and tenant requirements
  preferred_location text check (length(preferred_location) <= 300),
  preferred_property_type text,
  budget_min numeric(14,2) check (budget_min >= 0),
  budget_max numeric(14,2) check (budget_max >= 0),
  preferred_bedrooms int check (preferred_bedrooms between 0 and 50),
  preferred_bathrooms int check (preferred_bathrooms between 0 and 50),
  financing_status text check (financing_status in ('Not Started','Checking Eligibility','Pre-Approved',
    'Loan Approved','Loan Rejected','Cash Buyer')),
  loan_eligibility numeric(14,2) check (loan_eligibility >= 0),
  purchase_timeline text check (purchase_timeline in ('Immediate','Within 1 Month','1-3 Months','3-6 Months',
    '6-12 Months','Over 12 Months','Just Exploring')),
  move_in_date date,
  rental_duration_months int check (rental_duration_months between 1 and 240),
  furnishing_preference text check (furnishing_preference in ('Unfurnished','Partially Furnished','Fully Furnished','Any')),

  -- owner information
  owner_property_address text check (length(owner_property_address) <= 500),
  owner_property_type text,
  owner_asking_price numeric(14,2) check (owner_asking_price >= 0),
  owner_outstanding_loan numeric(14,2) check (owner_outstanding_loan >= 0),
  owner_expected_price numeric(14,2) check (owner_expected_price >= 0),
  owner_reason text check (length(owner_reason) <= 500),
  owner_urgency text check (owner_urgency in ('High','Medium','Low')),
  owner_appointment_at timestamptz,
  owner_valuation_notes text check (length(owner_valuation_notes) <= 4000),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  phone_normalized text generated always as (public.normalize_phone(phone)) stored,
  search_text text generated always as (lower(
    code || ' ' || full_name || ' ' || phone || ' ' || coalesce(public.normalize_phone(phone),'') || ' ' ||
    coalesce(whatsapp,'') || ' ' || coalesce(public.normalize_phone(whatsapp),'') || ' ' || coalesce(email,'') || ' ' ||
    coalesce(preferred_location,'') || ' ' || coalesce(owner_property_address,''))) stored,

  unique (id, user_id),
  check (budget_min is null or budget_max is null or budget_min <= budget_max),
  check (public.normalize_phone(phone) is not null)
);
-- One person may be both an owner and a buyer, but never the same category twice.
create unique index leads_unique_contact on public.leads (user_id, phone_normalized, category);
create index leads_user_created on public.leads (user_id, created_at desc);
create index leads_user_status on public.leads (user_id, status);
create index leads_user_filters on public.leads (user_id, category, classification, source);
create index leads_search on public.leads using gin (search_text extensions.gin_trgm_ops);

-- ---------------------------------------------------------------- lead_notes
create table public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  lead_id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade
);
create index lead_notes_lead on public.lead_notes (lead_id, created_at desc);

-- ---------------------------------------------------------------- lead_activities
create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  lead_id uuid not null,
  property_id uuid,
  activity_type text not null check (activity_type in ('Call','WhatsApp','SMS','Email','Meeting','Viewing',
    'Lead Created','Status Changed','Priority Changed','Note Added','Property Linked','Property Unlinked',
    'Follow-Up Scheduled','Follow-Up Completed')),
  direction text check (direction in ('Outgoing','Incoming')),
  summary text not null check (length(btrim(summary)) between 1 and 4000),
  is_system boolean not null default false,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade,
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete set null (property_id)
);
create index lead_activities_lead on public.lead_activities (lead_id, occurred_at desc);
create index lead_activities_recent on public.lead_activities (user_id, occurred_at desc);
create index lead_activities_property on public.lead_activities (property_id);

-- ---------------------------------------------------------------- follow_up_tasks
create sequence public.task_code_seq;
create table public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  code text not null unique default public.make_code('TASK', nextval('public.task_code_seq')),
  lead_id uuid,
  property_id uuid,
  title text not null check (length(btrim(title)) between 2 and 200),
  description text check (length(description) <= 4000),
  due_at timestamptz not null,
  priority text not null default 'Medium' check (priority in ('High','Medium','Low')),
  -- 'Overdue' is derived in follow_up_tasks_view, so it is always current
  status text not null default 'Pending' check (status in ('Pending','Completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade,
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete set null (property_id)
);
create index tasks_user_due on public.follow_up_tasks (user_id, status, due_at);
create index tasks_lead on public.follow_up_tasks (lead_id, due_at);
create index tasks_property on public.follow_up_tasks (property_id);

-- ---------------------------------------------------------------- calendar_events
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  lead_id uuid,
  property_id uuid,
  title text not null check (length(btrim(title)) between 2 and 200),
  event_type text not null check (event_type in ('Owner Appointment','Buyer Viewing','Property Inspection','Follow-Up','Other')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text check (length(location) <= 300),
  notes text check (length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete set null (lead_id),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete set null (property_id)
);
create index events_user_start on public.calendar_events (user_id, starts_at);
create index events_lead on public.calendar_events (lead_id);
create index events_property on public.calendar_events (property_id);

-- ---------------------------------------------------------------- property_lead_relationships
create table public.property_lead_relationships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  property_id uuid not null,
  lead_id uuid not null,
  relationship_type text not null default 'Interested'
    check (relationship_type in ('Owner','Interested','Viewing','Offer Made','Closed','Not Interested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, lead_id),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete cascade,
  foreign key (lead_id, user_id) references public.leads (id, user_id) on delete cascade
);
create index plr_lead on public.property_lead_relationships (lead_id);
create index plr_user on public.property_lead_relationships (user_id);

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  foreach t in array array['properties','property_images','leads','lead_notes','lead_activities',
    'follow_up_tasks','calendar_events','property_lead_relationships'] loop
    execute format('create trigger %1$s_updated before update on public.%1$I for each row execute function public.set_updated_at()', t);
    execute format('create trigger %1$s_identity before update on public.%1$I for each row execute function public.protect_identity()', t);
  end loop;
  foreach t in array array['properties','leads','follow_up_tasks'] loop
    execute format('create trigger %1$s_code before update on public.%1$I for each row execute function public.protect_code()', t);
  end loop;
end $$;

create function public.stamp_lead_conversion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'Converted' then
    new.converted_at := null;
  elsif tg_op = 'INSERT' or old.status <> 'Converted' then
    new.converted_at := now();
  else
    new.converted_at := old.converted_at;
  end if;
  return new;
end $$;
create trigger leads_conversion before insert or update on public.leads
  for each row execute function public.stamp_lead_conversion();

create function public.stamp_task_completion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'Completed' then
    new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status <> 'Completed' then
    new.completed_at := now();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end $$;
create trigger tasks_completion before insert or update on public.follow_up_tasks
  for each row execute function public.stamp_task_completion();

-- Automatic lead timeline
create function public.log_lead_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.lead_activities (user_id, lead_id, activity_type, summary, is_system)
    values (new.user_id, new.id, 'Lead Created', new.category || ' lead added from ' || new.source, true);
    return null;
  end if;
  if new.status <> old.status then
    insert into public.lead_activities (user_id, lead_id, activity_type, summary, is_system)
    values (new.user_id, new.id, 'Status Changed', old.status || ' → ' || new.status, true);
  end if;
  if new.classification <> old.classification then
    insert into public.lead_activities (user_id, lead_id, activity_type, summary, is_system)
    values (new.user_id, new.id, 'Priority Changed', old.classification || ' → ' || new.classification, true);
  end if;
  return null;
end $$;
create trigger leads_log after insert or update on public.leads
  for each row execute function public.log_lead_change();

create function public.log_note() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.lead_activities (user_id, lead_id, activity_type, summary, is_system)
  values (new.user_id, new.lead_id, 'Note Added', left(new.body, 200), true);
  return null;
end $$;
create trigger lead_notes_log after insert on public.lead_notes
  for each row execute function public.log_note();

create function public.log_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.lead_id is null then return null; end if;
  if tg_op = 'INSERT' then
    insert into public.lead_activities (user_id, lead_id, property_id, activity_type, summary, is_system)
    values (new.user_id, new.lead_id, new.property_id, 'Follow-Up Scheduled',
      new.title || ' (due ' || to_char(new.due_at at time zone 'Asia/Kuala_Lumpur', 'DD Mon YYYY, HH12:MI AM') || ')', true);
  elsif new.status = 'Completed' and old.status <> 'Completed' then
    insert into public.lead_activities (user_id, lead_id, property_id, activity_type, summary, is_system)
    values (new.user_id, new.lead_id, new.property_id, 'Follow-Up Completed', new.title, true);
  end if;
  return null;
end $$;
create trigger tasks_log after insert or update on public.follow_up_tasks
  for each row execute function public.log_task();

create function public.log_link() returns trigger
language plpgsql set search_path = '' as $$
declare
  r public.property_lead_relationships;
  label text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select p.code || ' ' || p.title into label from public.properties p where p.id = r.property_id;
  -- both sides must still exist (skip while either record is itself being deleted)
  if label is null or not exists (select 1 from public.leads l where l.id = r.lead_id) then return null; end if;
  if tg_op = 'UPDATE' and new.relationship_type = old.relationship_type then return null; end if;
  insert into public.lead_activities (user_id, lead_id, property_id, activity_type, summary, is_system)
  values (r.user_id, r.lead_id, r.property_id,
    case when tg_op = 'DELETE' then 'Property Unlinked' else 'Property Linked' end,
    label || case when tg_op = 'DELETE' then '' else ' (' || r.relationship_type || ')' end, true);
  return null;
end $$;
create trigger plr_log after insert or update or delete on public.property_lead_relationships
  for each row execute function public.log_link();

-- ---------------------------------------------------------------- derived views
create view public.properties_view with (security_invoker = true) as
select p.*,
  case when p.property_status in ('Available','Pending') and p.expiry_date < public.kl_today()
       then 'Expired' else p.property_status end as effective_status,
  case when p.property_status in ('Sold','Rented') then 'Closed'
       when p.property_status = 'Withdrawn' then 'Inactive'
       when p.property_status = 'Expired'
         or (p.property_status in ('Available','Pending') and p.expiry_date < public.kl_today()) then 'Expired'
       else p.listing_status end as effective_listing_status,
  (select i.storage_path from public.property_images i
    where i.property_id = p.id order by i.is_main desc, i.sort_order, i.created_at limit 1) as main_image_path
from public.properties p;

create view public.follow_up_tasks_view with (security_invoker = true) as
select t.*,
  (t.due_at at time zone 'Asia/Kuala_Lumpur')::date as due_date,
  case when t.status = 'Pending' and (t.due_at at time zone 'Asia/Kuala_Lumpur')::date < public.kl_today()
       then 'Overdue' else t.status end as effective_status,
  l.full_name as lead_name, l.code as lead_code, l.phone as lead_phone, l.whatsapp as lead_whatsapp,
  p.title as property_title, p.code as property_code
from public.follow_up_tasks t
left join public.leads l on l.id = t.lead_id
left join public.properties p on p.id = t.property_id;

create view public.leads_view with (security_invoker = true) as
select l.*,
  n.next_follow_up_at,
  c.last_contact_at,
  (l.status not in ('Converted','Lost') and (l.status = 'Follow-Up Required'
    or (n.next_follow_up_at at time zone 'Asia/Kuala_Lumpur')::date <= public.kl_today())) is true as needs_follow_up
from public.leads l
left join lateral (select min(t.due_at) as next_follow_up_at from public.follow_up_tasks t
  where t.lead_id = l.id and t.status = 'Pending') n on true
left join lateral (select max(a.occurred_at) as last_contact_at from public.lead_activities a
  where a.lead_id = l.id and not a.is_system) c on true;
