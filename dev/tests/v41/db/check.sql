\set ON_ERROR_STOP 0
set request.uid = '00000000-0000-0000-0000-000000000001';
select service_date, ministry_id is not null as min, occasions, public.occasions_of(id), public.has_communion(id), public.conti_target(id) from services order by 1;
select code, rule, occasion from proc_kinds order by sort_order;
select public.conti_one('00000000-0000-0000-0000-00000000aa01')::jsonb - 'proc' as one, json_array_length(public.conti_one('00000000-0000-0000-0000-00000000aa01')->'proc') n1, json_array_length(public.conti_one('00000000-0000-0000-0000-00000000aa02')->'proc') n2;
select public.occasions_on('2026-12-02') as wk1, public.occasions_on('2026-12-09') as wk2, public.occasions_on('2027-02-01') as feb_no_service;
select json_array_length(public.proc_on('2026-12-02')) on1, json_array_length(public.proc_on('2026-12-09')) on2;
-- 주기 규칙
select d, public.rule_hits('{"type":"monthly","weeks":[-1]}', d) last_wk, public.rule_hits('{"type":"every","n":2,"from":"2026-12-06"}', d) every2,
       public.rule_hits('{"type":"monthly","weeks":[1],"months":[1,4,7,10]}', d) qtr, public.rule_hits('{"type":"dates","dates":["2026-12-27"]}', d) dt
  from (values ('2026-11-29'::date), ('2026-12-06'), ('2026-12-13'), ('2026-12-20'), ('2026-12-27'), ('2027-01-03')) v(d);
-- 켜고 끄기
select public.set_occasion('00000000-0000-0000-0000-00000000aa02', 'communion', true) on_, (select occasions from services where id = '00000000-0000-0000-0000-00000000aa02') ov, (select communion from services where id = '00000000-0000-0000-0000-00000000aa02') legacy;
select public.set_occasion('00000000-0000-0000-0000-00000000aa02', 'communion', false) off_back_to_auto, (select occasions from services where id = '00000000-0000-0000-0000-00000000aa02') ov;
select public.set_communion('00000000-0000-0000-0000-00000000aa01', false) legacy_off, (select occasions from services where id = '00000000-0000-0000-0000-00000000aa01') ov;
select public.set_occasion('00000000-0000-0000-0000-00000000aa05', 'communion', true);
-- 새 특별순서 · 진행곡 연결
insert into occasions (code, name, rule, sort_order) values ('o_send', '파송식', '{"type":"monthly","weeks":[-1],"months":[12]}', 2);
insert into occasions (code, name, rule) values ('o_bad', '잘못', '{"type":"monthly","weeks":[7]}');
insert into proc_kinds (code, name, tag, rule, occasion, sort_order) values ('k_send', '파송찬양', '파송', 'occasion', 'o_send', 7);
insert into proc_kinds (code, name, rule) values ('k_bad', '규칙 없음', 'occasion');
insert into worship_proc (kind, title, start_date) values ('k_send', '파송곡', '2026-01-01');
select service_date, public.occasions_of(id), json_array_length(public.conti_one(id)->'proc') nproc from services where ministry_id is null order by 1;
delete from occasions where code = 'o_send';
select code, rule, occasion, active from proc_kinds where code = 'k_send';
select proname from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'extract\(day from [a-z_.]+\) <= 7';
