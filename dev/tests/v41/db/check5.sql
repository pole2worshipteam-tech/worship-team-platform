\set ON_ERROR_STOP 0
select meeting_report_until('2026-11-21') at time zone 'Asia/Seoul' as before_sat;
update activity_types set offset_days = -3 where code = 'practice';
update activity_types set offset_days = 0 where code = 'meeting';
update activity_types set offset_days = -1 where code = 'rehearsal';
update activity_types set active = false where code = 'practice';
select code, offset_days from activity_types where code in ('practice', 'meeting', 'rehearsal') order by code;
select meeting_report_until('2026-11-21') at time zone 'Asia/Seoul' as after_sun;
