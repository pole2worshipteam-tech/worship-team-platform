-- 결과 줄: trig 표 수 · pub · lead services(고친 사람 = 리더) · lead attendance · 팀원 읽기(services 보임 · attendance 안 보임) · 팀원이 고침 → actor 팀원 · anon 0 · 서비스(비어 있는 uid) actor 빔
\set ON_ERROR_STOP 0
select 'trig', count(distinct event_object_table) from information_schema.triggers where trigger_name = 'live_touch';
select 'pub', count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'live_changes';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select set_config('request.jwt.claim.role','authenticated',false);
insert into services(service_date) values ('2026-12-06');
insert into team_meetings(meeting_date) values ('2026-12-05') on conflict do nothing;
insert into availability_months(month, is_open) values ('2026-12-01', true) on conflict do nothing;
select 'lead', tbl, actor = '00000000-0000-0000-0000-0000000000a1' from live_changes where tbl in ('services', 'team_meetings') order by tbl;
set role authenticated;
select 'admin-sees', count(*) from live_changes;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
select 'member-sees', string_agg(tbl, ',' order by tbl) from live_changes;
insert into availability(member_id, date, kind, available) values ('00000000-0000-0000-0000-0000000000b1', '2026-12-06', 'sunday', true);
reset role;
select 'avail', actor = '00000000-0000-0000-0000-0000000000b1' from live_changes where tbl = 'availability';
set role anon;
select 'anon(권한 없음 오류가 맞아요)', count(*) from live_changes;
reset role;
select set_config('request.jwt.claim.sub','',false);
update services set label = 'x' where service_date = '2026-12-06';
select 'server', actor is null from live_changes where tbl = 'services';
