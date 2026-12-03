-- 사람마다 할 수 있는 것 (결과 한 줄씩 — 오류는 'ERR'로)
\set ON_ERROR_STOP 0
create or replace function pg_temp.as(p int) returns void language sql as $$ select set_config('t.uid', '00000000-0000-0000-0000-00000000000' || p, false); $$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return 'ok' || n; exception when others then return 'ERR'; end $$;
create or replace function pg_temp.cnt(q text) returns text language plpgsql as $$
declare n int; begin execute 'select count(*) from (' || q || ') x' into n; return n::text; exception when others then return 'ERR'; end $$;
grant execute on all functions in schema pg_temp to authenticated;
set role authenticated;
-- 1) 에이가 다짐을 씀 · 비도 씀 · 수습 · 교역자 · 쉬는 사람은 못 씀 · 500자 넘으면 막힘
select pg_temp.as(3); select '에이 쓰기 ' || pg_temp.try($q$select public.pledge_new('  콘티 이틀 안에 다 듣기  ')$q$);
select pg_temp.as(4); select '비 쓰기 ' || pg_temp.try($q$select public.pledge_new('앞자리에서 예배하기')$q$);
select pg_temp.as(5); select '수습 쓰기 ' || pg_temp.try($q$select public.pledge_new('x')$q$);
select pg_temp.as(2); select '교역자 쓰기 ' || pg_temp.try($q$select public.pledge_new('x')$q$);
select pg_temp.as(6); select '쉬는 사람 쓰기 ' || pg_temp.try($q$select public.pledge_new('x')$q$);
select pg_temp.as(3); select '501자 ' || pg_temp.try($q$select public.pledge_new(repeat('가', 501))$q$) || ' · 빈 글 ' || pg_temp.try($q$select public.pledge_new('   ')$q$);
select '직접 넣기 ' || pg_temp.try($q$insert into public.pledges (member_id, body) values ('00000000-0000-0000-0000-000000000003', 'x')$q$);
-- 2) 보기: 에이는 자기 것만 · 비 것은 0 · 리더 · 교역자는 모두
select '에이가 보는 다짐 ' || pg_temp.cnt('select * from public.pledges') || ' · 비 것 ' || pg_temp.cnt($q$select * from public.pledges where member_id = '00000000-0000-0000-0000-000000000004'$q$);
select pg_temp.as(1); select '리더가 보는 다짐 ' || pg_temp.cnt('select * from public.pledges');
select pg_temp.as(2); select '교역자가 보는 다짐 ' || pg_temp.cnt('select * from public.pledges');
-- 3) 고치기: 에이는 자기 지금 다짐 내용만 · 끝난 날 · 사람은 못 바꿈 · 비 것은 0줄 · 리더는 0줄
select pg_temp.as(3); select '에이 고치기 ' || pg_temp.try($q$update public.pledges set body = '콘티 이틀 안에 다 듣고 가사 묵상' where member_id = auth.uid()$q$);
select '에이 끝난 날 바꾸기 ' || pg_temp.try($q$update public.pledges set ended_at = now() where member_id = auth.uid()$q$);
select '에이 사람 바꾸기 ' || pg_temp.try($q$update public.pledges set member_id = '00000000-0000-0000-0000-000000000004' where member_id = auth.uid()$q$);
select '에이가 비 것 고치기 ' || pg_temp.try($q$update public.pledges set body = 'x' where member_id = '00000000-0000-0000-0000-000000000004'$q$);
select '에이 지우기 ' || pg_temp.try($q$delete from public.pledges where member_id = auth.uid()$q$);
select pg_temp.as(1); select '리더 고치기 ' || pg_temp.try($q$update public.pledges set body = 'x'$q$);
-- 4) 새 다짐: 지금 다짐은 1개 · 지난 다짐 1개 · 지난 다짐은 못 고침
select pg_temp.as(3); select '에이 새 다짐 ' || pg_temp.try($q$select public.pledge_new('주일 10분 일찍 와서 기도')$q$);
select '에이 지금 ' || pg_temp.cnt('select * from public.pledges where member_id = auth.uid() and ended_at is null') || ' · 지난 ' || pg_temp.cnt('select * from public.pledges where member_id = auth.uid() and ended_at is not null');
select '지금 내용 ' || (select body from public.pledges where member_id = auth.uid() and ended_at is null);
select '지난 내용 ' || (select body from public.pledges where member_id = auth.uid() and ended_at is not null);
select '지난 다짐 고치기 ' || pg_temp.try($q$update public.pledges set body = 'x' where member_id = auth.uid() and ended_at is not null$q$);
-- 5) 면담 기록: 리더 · 교역자만 · 본인 포함 팀원은 못 봄 · 쓴 사람 자동
select pg_temp.as(1); select '리더 면담 남기기 ' || pg_temp.try($q$insert into public.pledge_talks (member_id, kind, body, author_id) values ('00000000-0000-0000-0000-000000000003', 'quarter', '아침 기도는 잘 지킴', '00000000-0000-0000-0000-000000000004')$q$);
select '쓴 사람 ' || (select m.name from public.pledge_talks t join public.members m on m.id = t.author_id limit 1);
select '종류 틀림 ' || pg_temp.try($q$insert into public.pledge_talks (member_id, kind, body) values ('00000000-0000-0000-0000-000000000003', 'x', 'y')$q$);
select pg_temp.as(2); select '교역자가 보는 면담 ' || pg_temp.cnt('select * from public.pledge_talks') || ' · 교역자 남기기 ' || pg_temp.try($q$insert into public.pledge_talks (member_id, kind, body) values ('00000000-0000-0000-0000-000000000004', 'etc', 'MT 뒤 짧게')$q$);
select pg_temp.as(3); select '에이가 보는 면담 ' || pg_temp.cnt('select * from public.pledge_talks') || ' · 에이 남기기 ' || pg_temp.try($q$insert into public.pledge_talks (member_id, kind, body) values ('00000000-0000-0000-0000-000000000003', 'etc', 'x')$q$);
select '에이 면담 지우기 ' || pg_temp.try('delete from public.pledge_talks');
select pg_temp.as(1); select '리더 면담 고치기(사람 바꾸기 무시) ' || pg_temp.try($q$update public.pledge_talks set body = '아침 기도 잘 지킴 · 가사 묵상은 토요일', member_id = '00000000-0000-0000-0000-000000000004' where kind = 'quarter'$q$)
  || ' → ' || (select m.name from public.pledge_talks t join public.members m on m.id = t.member_id where kind = 'quarter');
-- 6) 탈퇴: 에이를 지우면 다짐 · 면담 기록도 같이
reset role;
delete from public.members where id = '00000000-0000-0000-0000-000000000003';
select '탈퇴 뒤 에이 다짐 ' || (select count(*) from public.pledges where member_id = '00000000-0000-0000-0000-000000000003') || ' · 면담 ' || (select count(*) from public.pledge_talks where member_id = '00000000-0000-0000-0000-000000000003') || ' · 남은 다짐 ' || (select count(*) from public.pledges);
