-- 결과 줄: trig 표 수(057 21 + 059 16 = 37) · 리더가 곡 · 콘티를 고침 → actor 리더 · 팀원 읽기(setlists 보임 · songs 안 보임) · 팀원 표 함수
\set ON_ERROR_STOP 0
select 'trig', count(distinct event_object_table) from information_schema.triggers where trigger_name = 'live_touch';
select 'trig-worship', string_agg(event_object_table, ',' order by event_object_table) from (select distinct event_object_table from information_schema.triggers where trigger_name = 'live_touch'
  and event_object_table in ('setlists','setlist_items','applied_songs','applied_meta','service_extras','worship_proc','cue_sheets','occasions','proc_kinds','sheet_versions','part_sheets','songs','song_refs','song_aliases','medleys','medley_songs')) x;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select set_config('request.jwt.claim.role','authenticated',false);
insert into songs(title) values ('시험곡 059');
insert into setlists(service_date) values ('2026-12-06');
select 'lead', tbl, actor = '00000000-0000-0000-0000-0000000000a1' from live_changes where tbl in ('songs', 'setlists') order by tbl;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
select 'member-sees', string_agg(tbl, ',' order by tbl) from live_changes;
reset role;
select 'member-table', public.live_member_table('setlist_items'), public.live_member_table('songs'), public.live_member_table('services');
