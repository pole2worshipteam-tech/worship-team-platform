\set ON_ERROR_STOP 0
select worship_dow, worship_name from team_settings;
-- 기본(주일): 지금과 같게
select prayer_week('2026-11-25 10:00+09') pw_wed, prayer_week('2026-11-21 10:00+09') pw_sat, occasions_on('2026-11-25') occ;
select decide_practice('2026-11-21', 'confirm') sat_ok;
select decide_practice('2026-11-20', 'confirm') fri_bad;
insert into services (id, service_date) values ('00000000-0000-0000-0000-00000000bb01', '2026-12-09');   -- 수요일 → 막힘
insert into team_meetings (meeting_date) values ('2026-11-24');   -- 화요일 → 막힘
-- 기록이 있으니 예배 요일 바꾸기 막힘
update team_settings set worship_dow = 3 where id = 1;
-- 기록을 다 지우면 (새 팀) 바꿀 수 있어요
delete from attendance; delete from activity_days; delete from team_meetings; delete from availability; delete from services where ministry_id is null;
update team_settings set worship_dow = 3, worship_name = '수요일' where id = 1;
update team_settings set worship_name = '수요 예배' where id = 1;
select worship_dow, worship_name from team_settings;
insert into services (id, service_date) values ('00000000-0000-0000-0000-00000000bb02', '2026-12-09');   -- 수요일 OK
insert into services (id, service_date) values ('00000000-0000-0000-0000-00000000bb03', '2026-12-06');   -- 일요일 막힘
insert into team_meetings (meeting_date) values ('2026-12-08');   -- 화요일 OK
insert into team_meetings (meeting_date) values ('2026-12-05');   -- 토요일 막힘
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-12-08', 'sat_practice', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-12-09', 'sunday', true);
insert into availability (member_id, date, kind, available) values ('00000000-0000-0000-0000-000000000001', '2026-12-06', 'sunday', true);
select kind, date from availability order by date;
select prayer_week('2026-12-10 10:00+09') pw_thu, decide_practice('2026-12-08', 'confirm') tue_ok, occasions_on('2026-12-10') occ_next;
select decide_practice('2026-12-05', 'confirm') sat_bad;
