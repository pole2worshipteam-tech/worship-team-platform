-- 결과 줄: old f · new t · m1 공유 바꿈 t(=false) · upd 그대로 t · owner(팀원2 것을 팀원1이 대신 올림 → 팀원2가 바꿈) ok · other 오류 · admin ok · rows share 칸 · playlist 칸 · bad id 오류
\set ON_ERROR_STOP 0
select 'old', share from prayers where body = '예전 기도';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
select set_config('request.jwt.claim.role','authenticated',false);
insert into prayers(member_id, author_id, body) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b1','새 기도');
insert into prayers(member_id, author_id, body) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','대신 올린 기도');
select 'new', share from prayers where body = '새 기도';
update prayers set updated_at = '2020-01-01' where body = '새 기도';
select 'm1', prayer_share((select id from prayers where body = '새 기도'), false);
select 'upd', share, updated_at = '2020-01-01' from prayers where body = '새 기도';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',false);
select 'owner', prayer_share((select id from prayers where body = '대신 올린 기도'), false);
select 'other', prayer_share((select id from prayers where body = '새 기도'), true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select 'admin', prayer_share((select id from prayers where body = '새 기도'), true);
select 'rows', body, share from prayer_rows(null) order by id;
insert into setlists(service_date, source) values ('2026-12-06', 'platform');
update setlists set playlist_id = 'PLabcdefghij_-12', playlist_sig = 'x' where service_date = '2026-12-06';
select 'playlist', playlist_id from setlists where service_date = '2026-12-06';
update setlists set playlist_id = 'bad id!' where service_date = '2026-12-06';
