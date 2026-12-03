\i stub.sql
create table public.team_meetings2 (id int);
create table public.attendance (meeting_id uuid, member_id uuid, kind text not null default 'meeting' check (kind in ('practice', 'meeting', 'rehearsal')), status text not null);
