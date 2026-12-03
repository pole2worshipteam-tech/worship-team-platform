\i stub.sql
create table public.team_meetings (id uuid primary key default gen_random_uuid(), meeting_date date unique, meeting_status text default 'tbd');
create table public.attendance (meeting_id uuid references public.team_meetings(id) on delete cascade, member_id uuid, kind text not null default 'meeting' check (kind in ('practice', 'meeting', 'rehearsal')), status text not null, primary key (meeting_id, member_id, kind));
insert into public.team_meetings (id, meeting_date) values ('00000000-0000-0000-0000-0000000000a1', '2026-11-21');
