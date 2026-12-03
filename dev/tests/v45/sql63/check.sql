-- 첫 관리자 · 팀원 계정
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'a@x.org'), ('00000000-0000-0000-0000-0000000000b2', 'b@x.org');
insert into public.members (id, name, email, main_position, status, role, is_active, must_change_password, is_owner)
  values ('00000000-0000-0000-0000-0000000000a1', '관리자', 'a@x.org', 'leader', 'active', 'admin', true, false, true);
create temp table res (k text, v text);
grant all on res to authenticated;
create or replace function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('role', 'authenticated', false), set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;
\set f '{"format":"worship-team-settings","version":1,"tables":{"team_settings":{"worship_dow":3,"worship_name":"수요일","features":{"people.gift":false}},"positions":[{"code":"leader","name":"인도","kind":"leader","max_count":2,"sort_order":1,"base_count":1},{"code":"singer","name":"싱어","kind":"vocal","max_count":6,"sort_order":2,"base_count":4},{"code":"p_violin","name":"바이올린","kind":"band","max_count":1,"sort_order":9,"base_count":1}],"role_titles":[{"code":"t_x","name":"음향팀장","sort_order":1}]}}'
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select case when public.settings_fresh() then 'ok  새 설치 = settings_fresh' else 'BAD settings_fresh' end;
select case when (public.import_settings(:'f'::jsonb) ->> 'positions')::int = 3 then 'ok  가져오기 (관리자 · RLS 아래)' else 'BAD 가져오기' end;
reset role;
select case when (select worship_dow = 3 and worship_name = '수요일' and features = '{"people.gift": false}' from public.team_settings) then 'ok  팀 설정 · 예배 요일' else 'BAD 팀 설정 ' || (select row_to_json(t)::text from public.team_settings t) end;
select case when (select string_agg(code || ':' || active, ',' order by code) from public.positions) = 'acoustic:false,bass:false,drum:false,e_guitar:false,key_main:false,key_second:false,leader:true,p_violin:true,singer:true' then 'ok  포지션 더함 · 빠진 것은 숨김(지우지 않음)' else 'BAD 포지션 ' || (select string_agg(code || ':' || active, ',' order by code) from public.positions) end;
select case when (select string_agg(code, ',') from public.role_titles) = 't_x' then 'ok  직책 = 파일 것만' else 'BAD 직책' end;
select case when (select count(*) from public.postings) = 1 and (select count(*) from public.pledge_versions) = 1 then 'ok  파일에 없는 공고 · 서약서는 그대로' else 'BAD 공고 · 서약서' end;
-- 형식 · 판 · 관리자 아님 · 멤버 2명
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
do $$ begin perform public.import_settings('{"format":"x","version":1}'); raise exception 'no'; exception when others then if sqlerrm like '%설정 파일이 아니%' then insert into res values ('fmt', 'ok'); end if; end $$;
do $$ begin perform public.import_settings('{"format":"worship-team-settings","version":9}'); raise exception 'no'; exception when others then if sqlerrm like '%판%' then insert into res values ('ver', 'ok'); end if; end $$;
reset role;
insert into public.members (id, name, email, main_position, status, role, is_active, must_change_password) values ('00000000-0000-0000-0000-0000000000b2', '팀원', 'b@x.org', 'singer', 'active', 'member', true, false);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
do $$ begin perform public.import_settings('{"format":"worship-team-settings","version":1,"tables":{}}'); raise exception 'no'; exception when others then if sqlerrm like '%새로 설치%' then insert into res values ('fresh', 'ok'); end if; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
do $$ begin perform public.import_settings('{"format":"worship-team-settings","version":1,"tables":{}}'); raise exception 'no'; exception when others then if sqlerrm like '%리더십만%' then insert into res values ('admin', 'ok'); end if; end $$;
do $$ begin perform public._settings_put('positions', array['code'], '[]', 'delete'); raise exception 'no'; exception when insufficient_privilege then insert into res values ('inner', 'ok'); end $$;
reset role;
select case when (select string_agg(k, ',' order by k) from res) = 'admin,fmt,fresh,inner,ver' then 'ok  거절: 형식 · 판 · 멤버 2명 · 관리자 아님 · 안쪽 함수는 직접 못 부름' else 'BAD 거절 ' || coalesce((select string_agg(k, ',' order by k) from res), '없음') end;
set role anon;
do $$ begin perform public.settings_fresh(); raise exception 'no'; exception when insufficient_privilege then null; end $$;
reset role;
select 'ok  로그인 없이는 settings_fresh도 못 부름';
