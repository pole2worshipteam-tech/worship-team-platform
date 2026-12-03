\set ON_ERROR_STOP 0
create or replace function pg_temp.as(p int) returns void language sql as $$ select set_config('t.uid', '00000000-0000-0000-0000-00000000000' || p, false); $$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return 'ok'; exception when others then return 'ERR ' || sqlerrm; end $$;
grant execute on all functions in schema pg_temp to authenticated;
-- 0) 옮겨 둔 대표 영상
select '옮김 1 ' || refs::text from public.medleys where id = 1;
select '옮김 2 ' || refs::text from public.medleys where id = 2;
set role authenticated;
-- 1) 권한: 팀원은 못 바꿈 · 인도자 · 리더는 됨
select pg_temp.as(3); select '팀원 ' || pg_temp.try($q$select public.set_medley_refs(1, '[[["BBBBBBBBBBB",0,"x"]]]')$q$);
select pg_temp.as(2); select '인도자 같은 대표 + 곡마다 ' || pg_temp.try($q$select public.set_medley_refs(1, '[[["AAAAAAAAAAA",31,"  전체 버전  "],["CCCCCCCCCCC",0,null]],[["DDDDDDDDDDD","12",""]]]')$q$);
reset role;
select '1 저장 ' || refs::text || ' · 대표 ' || ref_yt || ' ' || ref_start || '~' || coalesce(ref_end::text, '끝') from public.medleys where id = 1;
set role authenticated;
select pg_temp.as(1); select '리더 대표 바꿈 ' || pg_temp.try($q$select public.set_medley_refs(1, '[[["EEEEEEEEEEE",5,""]]]')$q$);
reset role;
select '1 대표 ' || ref_yt || ' ' || ref_start || '~' || coalesce(ref_end::text, '끝') || ' · ' || refs::text from public.medleys where id = 1;
set role authenticated;
-- 2) 막는 것: 곡 수보다 많은 자리 · 잘못된 주소 · 7개 · 배열 아님 · 없는 메들리
select pg_temp.as(2);
select '자리 많음 ' || pg_temp.try($q$select public.set_medley_refs(2, '[[],[],[]]')$q$);
select '주소 ' || pg_temp.try($q$select public.set_medley_refs(2, '[[["bad",0,""]]]')$q$);
select '7개 ' || pg_temp.try($q$select public.set_medley_refs(2, '[[["AAAAAAAAAAA",0,""],["AAAAAAAAAAA",0,""],["AAAAAAAAAAA",0,""],["AAAAAAAAAAA",0,""],["AAAAAAAAAAA",0,""],["AAAAAAAAAAA",0,""],["AAAAAAAAAAA",0,""]]]')$q$);
select '배열 아님 ' || pg_temp.try($q$select public.set_medley_refs(2, '{"a":1}')$q$);
select '없는 메들리 ' || pg_temp.try($q$select public.set_medley_refs(99, '[]')$q$);
-- 3) 대표 없는 메들리: 뒤 곡만 → ref_yt 그대로(없음) · 빈 목록 저장
select '뒤 곡만 ' || pg_temp.try($q$select public.set_medley_refs(2, '[[],[["FFFFFFFFFFF",0,"원키"]]]')$q$);
reset role;
select '2 ' || refs::text || ' · 대표 ' || coalesce(ref_yt, '없음') from public.medleys where id = 2;
set role authenticated;
-- 4) 목록에 refs가 나와요 · 팀원도 읽음
select pg_temp.as(3);
select '목록 ' || string_agg((x ->> 'id') || ':' || (x -> 'refs')::text, ' | ' order by x ->> 'id') from json_array_elements(public.medley_list()) x;
