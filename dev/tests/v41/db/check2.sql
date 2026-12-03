\set ON_ERROR_STOP 0
select code, name, short, offset_days, target, has_status, asks_response, serve_required, streak, self_report, time_vote from activity_types order by sort_order;
select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.attendance'::regclass and contype in ('c', 'f');
insert into attendance (meeting_id, member_id, kind, status) values (null, '00000000-0000-0000-0000-000000000001', 'nope', 'present');
update activity_types set name = '주말 연습', short = '연습' where code = 'practice';
update activity_types set name = '<b>x</b>' where code = 'practice';
update activity_types set offset_days = -2 where code = 'practice';
update activity_types set active = false where code = 'meeting';
delete from activity_types where code = 'rehearsal';
insert into activity_types (code, name, offset_days) values ('k_wed', '수요 연습', -4);
insert into activity_types (code, name, offset_days) values ('k_bad', '잘못', 3);
select code, name from activity_types order by sort_order;
