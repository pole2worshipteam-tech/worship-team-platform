do $$ begin create role anon; exception when duplicate_object then null; end $$; do $$ begin create role authenticated; exception when duplicate_object then null; end $$; do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table public.members (id uuid primary key, name text, role text default 'member', is_active boolean default true);
create function public.is_member() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.members where id = auth.uid() and is_active) $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.members where id = auth.uid() and role='admin') $$;
create table public.team_settings (id int primary key);
insert into public.team_settings values (1);
create table public.worship_proc (id bigint generated always as identity primary key,
  kind text not null check (kind in ('blessing', 'communion', 'communion2', 'offering', 'benediction', 'entrance')),
  title text not null, key text, path text, pages smallint, images text[], start_date date not null, removed boolean not null default false, bpm smallint, meter text);
create table public.backup_live (id int primary key,
  now_ref text check (now_ref ~ '^(b:[0-9]+|p:(blessing|communion|communion2|offering|benediction|entrance))$'),
  next_ref text check (next_ref ~ '^(b:[0-9]+|p:(blessing|communion|communion2|offering|benediction|entrance))$'));
create or replace function public.flow_ok(p text[]) returns boolean language sql immutable as $$
  select p is null or (cardinality(p) <= 40
    and not exists (select 1 from unnest(p) x where x !~ '^(conti|blessing|entrance|applied|backup|communion|communion2|offering|benediction|x:[0-9]{1,12})$')
    and (select count(distinct x) from unnest(p) x) = cardinality(p)); $$;
create table public.services (id uuid primary key default gen_random_uuid(), flow text[]);
alter table public.services add constraint services_flow_check check (public.flow_ok(flow));
create or replace function public.proc_list(p_date date, p_communion boolean) returns json language sql stable security definer set search_path = public as $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(json_build_object('id', w.id, 'kind', w.kind, 'title', w.title) order by array_position(array['blessing', 'communion', 'communion2', 'offering', 'benediction', 'entrance'], w.kind))
      from (select distinct on (kind) * from public.worship_proc where start_date <= coalesce(p_date, current_date) order by kind, start_date desc, id desc) w
     where not w.removed and (coalesce(p_communion, false) or w.kind not in ('communion', 'communion2'))), '[]'::json) end; $$;
insert into public.members values ('00000000-0000-0000-0000-000000000001', 'A', 'admin', true);
insert into public.worship_proc (kind, title, start_date) values ('blessing','축복곡','2026-01-01'),('communion','성찬곡','2026-01-01'),('offering','봉헌곡','2026-01-01'),('benediction','축도곡','2026-01-01'),('entrance','등단곡','2026-01-01'),('offering','새 봉헌곡','2026-11-01');
insert into public.backup_live values (1, 'p:benediction', 'b:3');
insert into public.services (flow) values (array['conti','blessing','x:5','benediction']);
