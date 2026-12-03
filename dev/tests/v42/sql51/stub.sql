-- 4.2.11 메들리 레퍼런스 시험용 최소 틀 (auth.uid() = 세션 설정 't.uid')
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $$;
grant usage on schema auth to authenticated, anon;
create table public.members (id uuid primary key, name text, role text default 'member', is_active boolean default true);
insert into members values ('00000000-0000-0000-0000-000000000001','리더','admin',true), ('00000000-0000-0000-0000-000000000002','인도자','member',true), ('00000000-0000-0000-0000-000000000003','팀원','member',true);
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from members where id = auth.uid() and role = 'admin' and is_active) $$;
create function public.is_member() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from members where id = auth.uid() and is_active) $$;
create function public.can_add_song() returns boolean language sql stable security definer set search_path = public as $$ select public.is_admin() or auth.uid() = '00000000-0000-0000-0000-000000000002' $$;
create table public.songs (id bigint primary key, title text, team_bpm int, team_meter text);
insert into songs values (1, '곡가', null, null), (2, '곡나', null, null), (3, '곡다', null, null);
create table public.medleys (id bigint generated always as identity primary key, title text not null, norm text not null unique, ref_yt text check (ref_yt ~ '^[A-Za-z0-9_-]{11}$'),
  ref_start int, ref_end int, team_sec int, memo text, from_song text, created_by uuid, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.medley_songs (medley_id bigint references medleys(id) on delete cascade, ord int, song_id bigint, key text);
create table public.setlists (id bigint primary key, status text, service_date date);
create table public.setlist_items (setlist_id bigint, medley_id bigint);
create table public.sheet_versions (id bigint primary key, medley_id bigint);
insert into medleys (title, norm, ref_yt, ref_start, ref_end) values ('가+나', 'a', 'AAAAAAAAAAA', 30, 200), ('나+다', 'b', null, null, null);
insert into medley_songs values (1, 1, 1, 'G'), (1, 2, 2, 'A'), (2, 1, 2, null), (2, 2, 3, null);
