\i stub3.sql
create table public.availability (
  member_id uuid not null, date date not null,
  kind text not null check (kind in ('sat_practice', 'sunday')),
  available boolean not null, maybe boolean not null default false, note text,
  primary key (member_id, date, kind),
  check ((kind = 'sat_practice' and extract(isodow from date) = 6) or (kind = 'sunday' and extract(isodow from date) = 7)));
create function public.availability_month(d date, k text) returns date language sql immutable as $$
  select date_trunc('month', case when k = 'sat_practice' then d + 1 else d end)::date; $$;
create function public.meeting_report_until(p_date date) returns timestamptz language sql immutable as $$ select (p_date + time '12:00') at time zone 'Asia/Seoul'; $$;
