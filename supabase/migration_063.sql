-- =====================================================================
--  migration_063 — 4.5.1.3 설정 파일 가져오기 (앱 빌더 · 설정 › 데이터)
--  · import_settings(p jsonb): 설정 파일(형식 worship-team-settings · 판 1)을 한 번에 넣어요
--    전부 들어가거나 하나도 안 들어가요(함수 하나 = 트랜잭션 하나)
--  · 새 설치에서만: 멤버 1명 이하 · 지원서 0건 (2026-12-03 사용자 결정) — 아니면 오류
--  · 관리자만. settings_fresh()는 화면이 '가져오기' 단추를 켤지 볼 때 써요
--  · 표마다 넣는 방법
--      팀 설정(team_settings)            파일에 있는 칸만 고침 (id · updated_at 빼고)
--      포지션(positions)                 같은 코드는 고치고, 파일에 없는 것은 숨김(active = false — 첫 관리자가 쓰는 포지션일 수 있어요)
--      직책 · 정기 활동 · 특별순서 · 예배 순서 종류   같은 코드는 고치고, 파일에 없는 것은 지움
--      알림 설정 · 안내 문구 · 평가 항목   같은 코드는 고치고 나머지는 그대로(앱이 코드를 알아요)
--      서약서(pledge_versions)           모두 지우고 파일 것을 새로 넣음 (쓰는 판 하나)
--      공고 · 전형 · 질문 · 단계 평가표     공고를 모두 지우고(아래 표는 함께 지워져요) 파일 것을 넣음
--  여러 번 실행해도 괜찮아요.
-- =====================================================================

create or replace function public.settings_fresh() returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.members) <= 1 and not exists (select 1 from public.applications)
$$;

-- 표 하나 넣기 (내부용) — 칸 = 파일 줄에 있는 칸 ∩ 표 칸 (만든 · 고친 시각 · 늘 새로 매기는 번호는 빼요)
--   p_missing: 'keep' 그대로 · 'delete' 지움 · 'hide' active = false
create or replace function public._settings_put(p_tbl text, p_pk text[], p_rows jsonb, p_missing text) returns integer
language plpgsql security definer set search_path = public as $$
declare cols text[]; collist text; upd text; pkl text; n integer := 0; cmp text;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then return 0; end if;
  select array_agg(quote_ident(c.column_name) order by c.ordinal_position) into cols
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = p_tbl
     and c.column_name not in ('created_at', 'updated_at')
     and c.is_generated = 'NEVER' and c.identity_generation is null
     and exists (select 1 from jsonb_array_elements(p_rows) r where r ? c.column_name);
  if cols is null then return 0; end if;
  collist := array_to_string(cols, ', ');
  pkl := (select string_agg(quote_ident(k), ', ') from unnest(p_pk) k);
  cmp := (select string_agg(format('t.%1$I = r.%1$I', k), ' and ') from unnest(p_pk) k);
  if p_missing = 'delete' then
    execute format('delete from public.%I t where not exists (select 1 from jsonb_populate_recordset(null::public.%I, $1) r where %s)', p_tbl, p_tbl, cmp) using p_rows;
  elsif p_missing = 'hide' then
    execute format('update public.%I t set active = false where not exists (select 1 from jsonb_populate_recordset(null::public.%I, $1) r where %s)', p_tbl, p_tbl, cmp) using p_rows;
  end if;
  upd := (select string_agg(format('%1$s = excluded.%1$s', c), ', ') from unnest(cols) c where not (trim(both '"' from c) = any (p_pk)));
  execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do %s',
    p_tbl, collist, collist, p_tbl, pkl, coalesce('update set ' || upd, 'nothing')) using p_rows;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.import_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t jsonb; cols text; out jsonb := '{}'::jsonb; n integer;
begin
  if not public.is_admin() then raise exception '리더십만 설정을 가져올 수 있어요'; end if;
  if not public.settings_fresh() then raise exception '새로 설치한 사이트에서만 가져올 수 있어요 (멤버 1명 · 지원서 0건일 때)'; end if;
  if p is null or p->>'format' is distinct from 'worship-team-settings' then raise exception '설정 파일이 아니에요'; end if;
  if coalesce((p->>'version')::int, 0) <> 1 then raise exception '이 사이트가 모르는 설정 파일 판이에요 (판 %)', p->>'version'; end if;
  t := coalesce(p->'tables', '{}'::jsonb);

  -- 1) 팀 설정 — 파일에 있는 칸만
  if jsonb_typeof(t->'team_settings') = 'object' then
    select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
      from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = 'team_settings' and c.column_name not in ('id', 'updated_at')
       and (t->'team_settings') ? c.column_name;
    if cols is not null then
      execute format('update public.team_settings s set (%s) = (select %s from jsonb_populate_record(s, $1)), updated_at = now() where id = 1', cols, cols) using t->'team_settings';
    end if;
    out := out || jsonb_build_object('team_settings', 1);
  end if;
  -- 2) 목록 표 (바깥 키 순서: 특별순서 → 예배 순서 종류)
  out := out || jsonb_build_object('occasions', public._settings_put('occasions', array['code'], t->'occasions', 'delete'));
  out := out || jsonb_build_object('proc_kinds', public._settings_put('proc_kinds', array['code'], t->'proc_kinds', 'delete'));
  out := out || jsonb_build_object('positions', public._settings_put('positions', array['code'], t->'positions', 'hide'));
  out := out || jsonb_build_object('role_titles', public._settings_put('role_titles', array['code'], t->'role_titles', 'delete'));
  out := out || jsonb_build_object('activity_types', public._settings_put('activity_types', array['code'], t->'activity_types', 'delete'));
  out := out || jsonb_build_object('notify_settings', public._settings_put('notify_settings', array['kind'], t->'notify_settings', 'keep'));
  out := out || jsonb_build_object('message_templates', public._settings_put('message_templates', array['code'], t->'message_templates', 'keep'));
  out := out || jsonb_build_object('eval_items', public._settings_put('eval_items', array['code'], t->'eval_items', 'keep'));
  -- 3) 서약서 — 새로
  if jsonb_typeof(t->'pledge_versions') = 'array' and jsonb_array_length(t->'pledge_versions') > 0 then
    delete from public.pledge_versions;
    insert into public.pledge_versions (title, content, is_active)
      select r->>'title', r->>'content', coalesce((r->>'is_active')::boolean, true) from jsonb_array_elements(t->'pledge_versions') r;
    get diagnostics n = row_count; out := out || jsonb_build_object('pledge_versions', n);
  end if;
  -- 4) 공고 · 전형 · 질문 · 단계 평가표 — 새로 (지원서가 0건이라 안전)
  if jsonb_typeof(t->'postings') = 'array' then
    delete from public.postings;
    out := out || jsonb_build_object('postings', public._settings_put('postings', array['id'], t->'postings', 'keep'));
    out := out || jsonb_build_object('posting_stages', public._settings_put('posting_stages', array['id'], t->'posting_stages', 'keep'));
    out := out || jsonb_build_object('posting_questions', public._settings_put('posting_questions', array['id'], t->'posting_questions', 'keep'));
    out := out || jsonb_build_object('stage_eval_items', public._settings_put('stage_eval_items', array['stage_id', 'code'], t->'stage_eval_items', 'keep'));
  end if;
  return out;
end $$;

revoke all on function public.settings_fresh() from public, anon;
revoke all on function public._settings_put(text, text[], jsonb, text) from public, anon, authenticated;
revoke all on function public.import_settings(jsonb) from public, anon;
grant execute on function public.settings_fresh() to authenticated, service_role;
grant execute on function public.import_settings(jsonb) to authenticated, service_role;
grant execute on function public._settings_put(text, text[], jsonb, text) to service_role;
-- 확인: select public.settings_fresh();
