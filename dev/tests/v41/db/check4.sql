\set ON_ERROR_STOP 0
-- 새 활동: 수요(−4) 격주 11/22 기준, 응답 받기
insert into activity_types (code, name, offset_days, rule, target, asks_response, serve_required, sort_order) values ('k_w', '수요 연습', -4, '{"type":"every","n":2,"from":"2026-11-22"}', 'lineup', true, true, 4);
insert into activity_types (code, name, offset_days, serve_required) values ('k_bad', '배치만', -2, true);
insert into activity_types (code, name, offset_days, streak) values ('k_bad2', '연속', -2, true);
insert into activity_types (code, name, offset_days) values ('k_no', '응답 안 받음', -2);
-- 기본 두 가지 그대로
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-28', 'sat_practice', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-29', 'sunday', true);
-- 새 활동: 11/18(수, 11/22 주) 맞음 · 11/25(수, 11/29 주 — 격주 아님) · 11/19(목) · 응답 안 받는 활동 · 없는 code
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-18', 'k_w', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-25', 'k_w', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-19', 'k_w', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-20', 'k_no', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-11-20', 'zzz', true);
select kind, date from availability order by date, kind;
-- 달: 12/2(수) 응답은 12/6 주 → 12월, 11/28 토 연습 → 11/29 → 11월, 11/29 → 11월
select availability_month('2026-12-02', 'k_w') m_w, availability_month('2026-11-28', 'sat_practice') m_sat, availability_month('2026-10-28', 'k_w') m_w2;
-- 응답 끄면 새 응답 막음
update activity_types set asks_response = false where code = 'k_w';
update activity_types set asks_response = false, serve_required = false where code = 'k_w';
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000002', '2026-11-18', 'k_w', true);
-- 지우면 응답도
delete from activity_types where code = 'k_w';
select count(*) answers_after_delete from availability where kind = 'k_w';
