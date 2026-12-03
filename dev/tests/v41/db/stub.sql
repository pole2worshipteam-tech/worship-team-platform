\i ../../v40/db/stub.sql
alter table public.services add column service_date date, add column ministry_id uuid, add column communion boolean, add column status text default 'published';
alter table public.team_settings add column conti jsonb;
create or replace function public.has_communion(p_service uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.ministry_id is null and coalesce(s.communion, extract(day from s.service_date) <= 7) from public.services s where s.id = p_service), false); $$;
create or replace function public.communion_on(p_date date) returns boolean language sql stable security definer set search_path = public as $$
  with d as (select (coalesce(p_date, current_date) + ((7 - extract(dow from coalesce(p_date, current_date))::int) % 7))::date as sun)
  select coalesce((select coalesce(s.communion, extract(day from s.service_date) <= 7) from public.services s, d where s.service_date = d.sun and s.ministry_id is null limit 1), extract(day from (select sun from d)) <= 7); $$;
create or replace function public.proc_on(p_date date) returns json language sql stable security definer set search_path = public as $$ select public.proc_list(p_date, public.communion_on(p_date)); $$;
create or replace function public.conti_target(p_service uuid) returns int language sql stable security definer set search_path = public as $$
  select case when s.ministry_id is null then case when public.has_communion(s.id) then coalesce((ts.conti ->> 'rt_first')::int, 1200) else coalesce((ts.conti ->> 'rt_other')::int, 1500) end end
  from public.services s left join public.team_settings ts on ts.id = 1 where s.id = p_service; $$;
create or replace function public.conti_one(p_service uuid) returns json language sql stable security definer set search_path = public as $$
  select case when not public.is_member() then null else (
    select json_build_object(
      'id', s.id, 'date', s.service_date,
      'communion', public.has_communion(s.id), 'communion_set', s.communion,
      'target_sec', public.conti_target(s.id),
      'proc', public.proc_list(s.service_date, public.has_communion(s.id))
    ) from public.services s where s.id = p_service) end; $$;
delete from public.services;
insert into public.services (id, service_date, ministry_id, communion) values
  ('00000000-0000-0000-0000-00000000aa01', '2026-12-06', null, null),   -- 첫째 주 → 성찬식
  ('00000000-0000-0000-0000-00000000aa02', '2026-12-13', null, null),
  ('00000000-0000-0000-0000-00000000aa03', '2026-12-20', null, true),   -- 덮어써서 켬
  ('00000000-0000-0000-0000-00000000aa04', '2027-01-03', null, false),  -- 첫째 주인데 끔
  ('00000000-0000-0000-0000-00000000aa05', '2026-12-05', '00000000-0000-0000-0000-0000000000ff', null);  -- 사역
