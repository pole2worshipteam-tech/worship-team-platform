\set ON_ERROR_STOP 0
select code, name, tag, rule from proc_kinds order by sort_order;
select flow_default from team_settings;
select conrelid::regclass, conname from pg_constraint where pg_get_constraintdef(oid) like '%benediction%';
set request.uid = '00000000-0000-0000-0000-000000000001';
select proc_list('2026-11-20', false) as not_communion;
select proc_list('2026-11-20', true) as communion;
reset request.uid;
-- 새 종류 · 순서 · 진행 칸
insert into proc_kinds (code, name, tag, rule, sort_order) values ('k_welcome', '환영송', '환영', 'always', 0);
insert into worship_proc (kind, title, start_date) values ('k_welcome', '환영곡', '2026-11-01');
insert into worship_proc (kind, title, start_date) values ('nope', 'x', '2026-11-01');
update backup_live set now_ref = 'p:k_welcome';
update backup_live set now_ref = 'p:Bad!';
insert into services (flow) values (array['conti','k_welcome','x:9']);
insert into services (flow) values (array['conti','Bad Key']);
update team_settings set flow_default = array['applied','backup'];
update team_settings set flow_default = array['conti','conti'];
-- 안 쓰는 종류는 빠짐 · 지난 기록 있는 종류 지우기는 막힘
update proc_kinds set active = false where code = 'blessing';
delete from proc_kinds where code = 'offering';
insert into proc_kinds (code, name) values ('conti', '본 콘티');
set request.uid = '00000000-0000-0000-0000-000000000001';
select proc_list('2026-11-20', false) as after;
