-- 4.2.9.1 함수 시험용 최소 틀 (auth.uid() = 세션 설정 값)
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table public.positions (code text primary key, name text, kind text);
insert into positions values ('leader','인도자','leader'),('singer','싱어','vocal'),('key_main','메인건반','band'),('drum','드럼','band');
create table public.members (id uuid primary key, name text, role text default 'member', is_active boolean default true, main_position text references positions(code));
create table public.member_extra_positions (member_id uuid references members(id), position_code text references positions(code), primary key (member_id, position_code));
create table public.services (id uuid primary key, service_date date, ministry_id int, status text default 'draft');
create table public.assignments (id serial primary key, service_id uuid references services(id), member_id uuid references members(id), position_code text references positions(code), is_band_master boolean default false);
create table public.team_settings (id int primary key, features jsonb not null default '{}');
insert into team_settings values (1, '{}');
create function public.is_admin() returns boolean language sql stable as $$ select exists (select 1 from members where id = auth.uid() and role = 'admin' and is_active) $$;
create function public.is_member() returns boolean language sql stable as $$ select exists (select 1 from members where id = auth.uid() and is_active) $$;
create function public.can_edit_conti(p_service uuid) returns boolean language sql stable as $$
  select public.is_admin() or exists (select 1 from assignments a where a.service_id = p_service and a.member_id = auth.uid() and (a.position_code = 'leader' or a.is_band_master)) $$;
-- 022 원래 is_band_of · can_edit_sheets (049가 덮어씀)
create function public.is_band_of(p_service uuid) returns boolean language sql stable as $$ select false $$;
create function public.can_edit_sheets(p_service uuid) returns boolean language sql stable as $$ select public.can_edit_conti(p_service) or public.is_band_of(p_service) $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $$;
-- 사람: 리더(admin) · 인도(leader) · 건반(band) · 싱어(vocal, 추가 드럼) · 싱어2 · 쉬는 건반
insert into members values
 ('00000000-0000-0000-0000-000000000001','리더','admin',true,'singer'),
 ('00000000-0000-0000-0000-000000000002','인도','member',true,'leader'),
 ('00000000-0000-0000-0000-000000000003','건반','member',true,'key_main'),
 ('00000000-0000-0000-0000-000000000004','싱어드럼','member',true,'singer'),
 ('00000000-0000-0000-0000-000000000005','싱어','member',true,'singer'),
 ('00000000-0000-0000-0000-000000000006','쉬는건반','member',false,'key_main');
insert into member_extra_positions values ('00000000-0000-0000-0000-000000000004','drum');
-- 예배: W = 주일(인도만 배치) · M = 사역(건반만 배치) · L = 예전에 배치된 주일(싱어2가 배치)
insert into services values ('00000000-0000-0000-0000-00000000000a', current_date + 7, null, 'published'),
 ('00000000-0000-0000-0000-00000000000b', current_date + 9, 1, 'published'),
 ('00000000-0000-0000-0000-00000000000c', current_date + 14, null, 'published');
insert into assignments (service_id, member_id, position_code) values
 ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000002','leader'),
 ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000003','key_main'),
 ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-000000000005','singer');
