\set ON_ERROR_STOP 0
select 'occ', code, rt_sec from occasions order by sort_order;
select 'first', conti_target('00000000-0000-0000-0000-00000000c001');
select 'plain', conti_target('00000000-0000-0000-0000-00000000c002');
-- 특별순서 하나 더: 파송식(1100) — 셋째 주에 성찬식 + 파송식을 넣으면 짧은 값
insert into occasions(code, name, rule, sort_order, rt_sec) values ('send', '파송식', '{"type":"monthly","weeks":[5]}', 2, 1100);
update services set occasions = '{"communion": true, "send": true}' where id = '00000000-0000-0000-0000-00000000c003';
select 'both', conti_target('00000000-0000-0000-0000-00000000c003');
-- 파송식 RT를 비우면 → 성찬식 값
update occasions set rt_sec = null where code = 'send';
select 'send-null', conti_target('00000000-0000-0000-0000-00000000c003');
-- 파송식만 (RT 없음) → 나머지 주일
update services set occasions = '{"communion": false, "send": true}' where id = '00000000-0000-0000-0000-00000000c003';
select 'only-null', conti_target('00000000-0000-0000-0000-00000000c003');
-- 예배마다 정한 값이 먼저
insert into setlists(service_id, service_date, target_sec) values ('00000000-0000-0000-0000-00000000c001', '2026-12-06', 999);
select 'own', conti_target('00000000-0000-0000-0000-00000000c001');
-- 다시 돌려도 성찬식 값을 덮어쓰지 않음
update occasions set rt_sec = 1250 where code = 'communion';
