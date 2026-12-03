-- 결과 줄: 칸 셋 · 우리 팀 권한 그대로(cue: 인도 · 메인 / metro: 인도 · 드럼) · 사람별 can_cue · can_metro · 권한 바꾸면 따라감 · 더하기 · 숨기기
\set ON_ERROR_STOP 0
select 'flags', string_agg(code || ':' || can_cue::int || can_metro::int || active::int, ' ' order by sort_order) from positions;
create or replace function pg_temp.who(uid text) returns text language plpgsql as $$
declare r text; begin
  perform set_config('request.jwt.claim.sub', uid, false);
  select public.can_cue('00000000-0000-0000-0000-00000000c001')::int || '' || public.can_control_metro('00000000-0000-0000-0000-00000000c001')::int into r; return r; end $$;
select 'key_main', pg_temp.who('00000000-0000-0000-0000-0000000000b1');
select 'drum', pg_temp.who('00000000-0000-0000-0000-0000000000b2');
select 'singer', pg_temp.who('00000000-0000-0000-0000-0000000000b3');
select 'admin', pg_temp.who('00000000-0000-0000-0000-0000000000a1');
update positions set can_cue = true where code = 'singer';
update positions set can_metro = false where code = 'drum';
select 'singer-after', pg_temp.who('00000000-0000-0000-0000-0000000000b3');
select 'drum-after', pg_temp.who('00000000-0000-0000-0000-0000000000b2');
update assignments set is_band_master = true where position_code = 'drum';
select 'drum-bm', pg_temp.who('00000000-0000-0000-0000-0000000000b2');
-- 관리자가 화면에서 더하기 · 숨기기 (RLS)
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select set_config('request.jwt.claim.role','authenticated',false);
set role authenticated;
insert into positions(code, name, kind, base_count, max_count, sort_order) values ('p_test', '바이올린', 'band', 1, 1, 9);
update positions set active = false where code = 'p_test';
select 'admin-add-hide', count(*) from positions where code = 'p_test' and not active;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3',false);
insert into positions(code, name, kind, base_count, max_count, sort_order) values ('p_x', '해킹', 'band', 1, 1, 10);
reset role;
select 'member-add(0이 맞아요)', count(*) from positions where code = 'p_x';
select 'metro-msg', position('메트로놈 권한이 있는 포지션' in prosrc) > 0 from pg_proc where proname = 'metro_set';
