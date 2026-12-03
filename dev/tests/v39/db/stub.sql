create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
create table public.positions (code text primary key, name text not null, kind text not null check (kind in ('leader','vocal','band')), max_count int not null, sort_order int not null);
insert into public.positions values ('leader','인도자','leader',1,1),('singer','싱어','vocal',4,2),('key_main','메인건반','band',1,3),('bass','베이스기타','band',1,6),('acoustic','어쿠스틱','band',1,8);
create table public.members (id uuid primary key references auth.users(id), name text not null, role text not null default 'member', is_active boolean default true, main_position text);
alter table public.members add column if not exists role_title text check (role_title in ('team_lead', 'singer_lead', 'band_lead', 'treasurer'));
create unique index members_one_role_title on public.members (role_title) where role_title is not null;
create table public.forecast_heirs (role_title text not null check (role_title in ('team_lead', 'singer_lead', 'band_lead', 'treasurer')), member_id uuid not null references public.members(id) on delete cascade, rank smallint not null default 1, primary key (role_title, member_id));
create table public.forecast_exits (id bigint generated always as identity primary key, member_id uuid not null unique references public.members(id) on delete cascade,
  scenario text not null check (scenario in ('opt', 'pess')), reason text not null check (reason in ('military', 'abroad', 'move', 'etc')), out_term smallint not null, back_term smallint);
create table public.team_settings (id int primary key, rec_order text[]);
insert into public.team_settings values (1, '{skill}');
create function public.is_member() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.members where id = auth.uid() and is_active) $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.members where id = auth.uid() and role='admin' and is_active) $$;
create table public.team_meetings (id uuid primary key default gen_random_uuid(), meeting_date date not null, meeting_status text default 'yes');
create table public.attendance (meeting_id uuid references public.team_meetings(id), member_id uuid references public.members(id), kind text not null default 'meeting', status text not null, reason_tag text, reason text check (length(reason) <= 200), self_reported_at timestamptz, primary key (meeting_id, member_id, kind));
alter table public.attendance add constraint attendance_reason_tag_check check (reason_tag in ('직장', '학업·시험', '가족 일정', '건강', '여행·지방', '교회 다른 섬김'));
create table public.practice_attendance (practice_id uuid, member_id uuid, status text not null check (status in ('present','late','absent')),
  reason_tag text check (reason_tag in ('직장', '학업·시험', '가족 일정', '건강', '여행·지방', '교회 다른 섬김')), reason text check (length(reason) <= 200), primary key (practice_id, member_id));
create table public.availability (member_id uuid, date date, kind text, available boolean not null, maybe boolean not null default false, reason_tag text, reason text, primary key (member_id, date, kind));
alter table public.availability add constraint availability_maybe_check check (
  not (available and maybe)
  and (reason_tag is null or reason_tag in ('직장', '학업·시험', '가족 일정', '건강', '여행·지방', '교회 다른 섬김'))
  and (reason is null or length(reason) <= 200)
  and (not available or (reason_tag is null and reason is null)));
create function public.meeting_report_until(p_date date) returns timestamptz language sql immutable as $$ select (p_date + time '12:00') at time zone 'Asia/Seoul'; $$;
create or replace function public.report_meeting_absence(p_date date, p_tag text, p_reason text)
returns json language plpgsql security definer set search_path = public as $$
declare tm public.team_meetings; txt text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into tm from public.team_meetings where meeting_date = p_date;
  if p_tag is not null and p_tag not in ('직장', '학업·시험', '가족 일정', '건강', '여행·지방', '교회 다른 섬김') then
    raise exception '알 수 없는 사유예요.';
  end if;
  insert into public.attendance (meeting_id, member_id, kind, status, reason_tag, reason, self_reported_at)
  values (tm.id, auth.uid(), 'meeting', 'absent', p_tag, txt, now());
  return json_build_object('ok', true);
end; $$;
revoke all on function public.report_meeting_absence(date, text, text) from public, anon;
grant execute on function public.report_meeting_absence(date, text, text) to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.members (id, name, role, role_title) values ('00000000-0000-0000-0000-000000000001','A','admin','team_lead'),('00000000-0000-0000-0000-000000000002','B','member',null);
insert into public.forecast_heirs values ('singer_lead','00000000-0000-0000-0000-000000000002',1);
insert into public.forecast_exits (member_id, scenario, reason, out_term) values ('00000000-0000-0000-0000-000000000002','opt','military',21);
insert into public.team_meetings (meeting_date) values ('2026-11-21');
