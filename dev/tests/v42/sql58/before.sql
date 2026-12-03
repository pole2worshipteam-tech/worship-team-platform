-- 058 전: 목표 RT 설정 (성찬식 주일 1300초 · 나머지 1500초) · 주일 셋
insert into team_settings(id) values (1) on conflict do nothing;
update team_settings set conti = '{"rt_first":1300,"rt_other":1500,"deadline_dow":3}' where id = 1;
insert into services(id, service_date) values
 ('00000000-0000-0000-0000-00000000c001','2026-12-06'),   -- 첫째 주 → 성찬식
 ('00000000-0000-0000-0000-00000000c002','2026-12-13'),   -- 둘째 주 → 없음
 ('00000000-0000-0000-0000-00000000c003','2026-12-20');
