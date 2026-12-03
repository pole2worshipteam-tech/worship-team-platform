-- 4.2.10 다짐 시험용 최소 틀 (auth.uid() = 세션 설정 't.uid', 정책은 authenticated 역할로 시험)
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select 'authenticated'::text $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $$;
grant usage on schema auth to authenticated, anon;
create table public.members (id uuid primary key, name text, role text default 'member', status text default 'active', is_active boolean default true);
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from members where id = auth.uid() and role = 'admin' and is_active) $$;
grant execute on function public.is_admin() to authenticated;
grant select on public.members to authenticated;
insert into members values
 ('00000000-0000-0000-0000-000000000001','리더','admin','active',true),
 ('00000000-0000-0000-0000-000000000002','교역자','admin','pastor',true),
 ('00000000-0000-0000-0000-000000000003','에이','member','active',true),
 ('00000000-0000-0000-0000-000000000004','비','member','active',true),
 ('00000000-0000-0000-0000-000000000005','수습','member','trainee',true),
 ('00000000-0000-0000-0000-000000000006','쉬는','member','active',false);
