\set ON_ERROR_STOP 0
select code, name, short from role_titles order by sort_order;
select reason_tags, remove_reasons, streak_limit, jsonb_array_length(exit_reasons) from team_settings;
select code, short_name from positions order by sort_order;
select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint where pg_get_constraintdef(oid) ~ '교회 다른 섬김|team_lead|military|reason_tag';
select proname from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%교회 다른 섬김%' and proname <> 'reason_tag_list';
-- 새 사유 허용, 21자 거부
insert into practice_attendance values (gen_random_uuid(), gen_random_uuid(), 'absent', '새 사유', null);
insert into practice_attendance values (gen_random_uuid(), gen_random_uuid(), 'absent', repeat('가',21), null);
insert into availability values (gen_random_uuid(), '2026-11-21','sunday', false, true, '아무 사유', null);
insert into availability values (gen_random_uuid(), '2026-11-22','sunday', true, true, null, null);
-- 직책: 없는 코드 거부, 새 코드 허용, 맡은 직책 지우기 거부
update members set role_title = 'nope' where name = 'B';
insert into role_titles (code, name) values ('worship_mc', '예배MC팀장');
update members set role_title = 'worship_mc' where name = 'B';
delete from role_titles where code = 'team_lead';
delete from role_titles where code = 'singer_lead';
select count(*) as heirs_after_delete from forecast_heirs;
-- 이탈 사유 코드
insert into forecast_exits (member_id, scenario, reason, out_term) values ('00000000-0000-0000-0000-000000000001','opt','r_abc1',21);
update forecast_exits set reason = 'Bad Code' where reason = 'r_abc1';
-- 설정 검사
update team_settings set reason_tags = '{}' where id = 1;
update team_settings set reason_tags = '{a,a}' where id = 1;
update team_settings set exit_reasons = '[{"code":"x","label":"엑스","back":9}]' where id = 1;
update team_settings set exit_reasons = '[{"code":"x","label":"엑스","back":1,"away":"없음"}]' where id = 1;
update team_settings set streak_limit = 1 where id = 1;
-- RPC: 목록 따라 검사
set request.uid = '00000000-0000-0000-0000-000000000002';
select report_meeting_absence('2026-11-21', '목록에 없음', null);
reset request.uid;
update team_settings set reason_tags = '{직장,목록에 새로}' where id = 1;
set request.uid = '00000000-0000-0000-0000-000000000002';
select report_meeting_absence('2026-11-21', '목록에 새로', null);
select has_function_privilege('authenticated', 'public.report_meeting_absence(date,text,text)', 'execute') auth_exec, has_function_privilege('anon', 'public.report_meeting_absence(date,text,text)', 'execute') anon_exec;
