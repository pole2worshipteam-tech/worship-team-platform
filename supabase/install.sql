-- =====================================================================
--  새로 설치 — 한 파일 (4.3.6 · migration_064까지 합친 것 · dev/install/build.py가 만들어요 — 손으로 고치지 마세요)
--  Supabase 새 프로젝트의 SQL Editor에 이 파일 전체를 붙여넣고 한 번 실행하세요 (빈 프로젝트에만 · 다시 돌리지 않아요)
--  · 표 · 함수 · 권한은 제품 4개 것이 모두 들어가요 — 어느 제품을 쓸지는 assets/config.js PRODUCTS에서 골라요 (안 쓰는 제품 표는 비어 있을 뿐)
--  · 처음 값은 제품별로 나눠 적었어요. 공동체 이름 · 서약서 · 안내 문구는 중립 글이에요 — 설치 뒤 관리 화면에서 바꿔요
--  · 이미 운영 중인 DB에는 이 파일이 아니라 migration_0NN.sql을 차례로 돌려요
--  · 예약 알림(cron)은 supabase/cron_012.sql을 따로 (사이트 주소 · 비밀 키가 필요해요)
-- =====================================================================
--
-- PostgreSQL database dump
--

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

--
-- Name: _settings_put(text, text[], jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._settings_put(p_tbl text, p_pk text[], p_rows jsonb, p_missing text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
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
end $_$;

--
-- Name: activity_days_clear(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activity_days_clear() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  new.updated_at := now();
  if new.cancelled or new.status = 'no' then
    delete from public.attendance where meeting_id = new.meeting_id and kind = new.kind;
  end if;
  return new;
end $$;

--
-- Name: activity_types_drop_answers(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activity_types_drop_answers() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from public.availability where kind = old.code;
  return old;
end $$;

--
-- Name: activity_types_keep(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activity_types_keep() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare base boolean;
begin
  if tg_op = 'DELETE' then
    if old.code in ('practice', 'meeting', 'rehearsal') then raise exception '기본 활동은 지울 수 없어요'; end if;
    return old;
  end if;
  base := new.code in ('practice', 'meeting', 'rehearsal');
  if tg_op = 'UPDATE' and old.code in ('practice', 'meeting', 'rehearsal') and (new.code <> old.code or not new.active) then
    raise exception '기본 활동의 코드 · 켜고 끄기는 바꿀 수 없어요';
  end if;
  if new.code = 'rehearsal' and new.offset_days <> 0 then raise exception '리허설은 예배 당일이에요'; end if;
  if tg_op = 'UPDATE' and new.code <> old.code then raise exception '활동 코드는 바꿀 수 없어요'; end if;
  if not base and (new.streak or new.self_report or new.time_vote) then
    raise exception '연속 결석 · 미리 알리기 · 시간 투표는 기본 활동에만 있어요';
  end if;
  if not base and new.serve_required and not new.asks_response then
    raise exception '가능해야 배치는 섬김 응답을 받는 활동만 켤 수 있어요';
  end if;
  return new;
end $$;

--
-- Name: add_medley_original(bigint, text, text, text, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_medley_original(p_medley bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare first_song bigint; sid bigint;
begin
  if not public.can_upload_sheet() then raise exception '악보는 리더십 · 인도자 · 밴드 마스터만 올릴 수 있어요.'; end if;
  select song_id into first_song from public.medley_songs where medley_id = p_medley order by ord limit 1;
  if first_song is null then raise exception '메들리를 찾을 수 없어요.'; end if;
  if p_path !~ ('^originals/' || first_song || '/[0-9a-f-]{36}\.pdf$') then raise exception '악보 파일 경로가 올바르지 않아요.'; end if;
  insert into public.sheet_versions (song_id, medley_id, kind, name, key, pages, path, size_bytes, thumb, created_by)
  values (first_song, p_medley, 'original', left(coalesce(nullif(trim(p_name), ''), '원본 ' || coalesce(p_key, '')), 60), nullif(trim(p_key), ''), p_pages, p_path, p_size, p_thumb, auth.uid())
  returning id into sid;
  return sid;
end;
$_$;

--
-- Name: add_original_sheet(bigint, text, text, text, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_original_sheet(p_song bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare sid bigint;
begin
  if not public.can_upload_sheet() then raise exception '악보는 리더십 · 인도자 · 밴드 마스터만 올릴 수 있어요.'; end if;
  if p_path !~ ('^originals/' || p_song || '/[0-9a-f-]{36}\.pdf$') then raise exception '악보 파일 경로가 올바르지 않아요.'; end if;
  insert into public.sheet_versions (song_id, kind, name, key, pages, path, size_bytes, thumb, created_by)
  values (p_song, 'original', left(coalesce(nullif(trim(p_name), ''), '원본 ' || coalesce(p_key, '')), 60), nullif(trim(p_key), ''), p_pages, p_path, p_size, p_thumb, auth.uid())
  returning id into sid;
  return sid;
end;
$_$;

--
-- Name: add_song(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_song(p_title text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare t text := trim(coalesce(p_title, '')); n text; sid bigint;
begin
  if not (public.is_admin() or exists (
      select 1 from public.assignments a join public.services s on s.id = a.service_id
       where a.member_id = auth.uid() and (a.position_code = 'leader' or a.is_band_master) and s.service_date >= current_date - 14)) then
    raise exception '곡은 리더십 · 인도자 · 밴드 마스터만 더할 수 있어요.';
  end if;
  if length(t) < 1 or length(t) > 80 then raise exception '곡 이름을 1~80자로 적어 주세요.'; end if;
  n := lower(regexp_replace(t, '\s', '', 'g'));
  select id into sid from public.songs where norm = n;
  if sid is null then insert into public.songs (title) values (t) returning id into sid; end if;
  return sid;
end;
$$;

--
-- Name: add_song_sheet(uuid, bigint, bigint, text, text, text, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_song_sheet(p_service uuid, p_song bigint, p_medley bigint, p_name text, p_key text, p_path text, p_pages integer, p_size integer, p_thumb text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare v public.sheet_versions; sl public.setlists; who text;
begin
  select * into sl from public.setlists where service_id = p_service;
  if not coalesce(public.can_edit_conti(p_service) or (public.can_edit_sheets(p_service) and sl.status = 'published'), false) then
    raise exception '이 예배에 악보를 더할 수 있는 사람이 아니에요. (인도자 · 밴드 마스터 · 리더십 · 올라온 콘티면 그 예배 밴드)';
  end if;
  if not exists (select 1 from public.songs where id = p_song) then raise exception '곡을 찾을 수 없어요.'; end if;
  if coalesce(p_path, '') !~ ('^sheets/' || p_song || '/[0-9a-f-]{36}\.pdf$') then raise exception '악보 파일 경로가 올바르지 않아요.'; end if;
  if p_pages is null or p_pages < 1 or p_pages > 40 then raise exception '악보는 40쪽까지예요.'; end if;
  if p_medley is not null and not exists (select 1 from public.medleys where id = p_medley) then raise exception '메들리를 찾을 수 없어요.'; end if;
  insert into public.sheet_versions (song_id, medley_id, kind, name, key, pages, path, size_bytes, thumb, created_by, setlist_id, added_for)
  values (p_song, p_medley, 'sheet', left(coalesce(nullif(trim(p_name), ''), '악보'), 60), nullif(left(trim(coalesce(p_key, '')), 12), ''),
          p_pages, p_path, nullif(p_size, 0), case when length(p_thumb) <= 60000 then p_thumb end, auth.uid(), sl.id, p_service)
  returning * into v;
  who := (select name from public.members where id = auth.uid());
  return json_build_object('id', v.id, 'song_id', v.song_id, 'medley_id', v.medley_id, 'kind', v.kind, 'name', v.name, 'key', v.key,
    'pages', v.pages, 'path', v.path, 'size_bytes', v.size_bytes, 'thumb', v.thumb, 'created_at', v.created_at, 'base_id', null,
    'by', who, 'from_date', (select service_date from public.services where id = p_service), 'from_leaders', sl.leaders,
    'ink', 0, 'used', 0, 'added', true);
end;
$_$;

--
-- Name: advance_application(uuid, text, text, timestamp with time zone, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.advance_application(p_id uuid, p_to text, p_reason text DEFAULT NULL::text, p_interview_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_interview_place text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare a public.applications;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있습니다.'; end if;
  select * into a from public.applications where id = p_id for update;
  if a.id is null then raise exception '지원서를 찾을 수 없습니다.'; end if;

  perform set_config('app.stage_change', 'on', true);
  if a.stage = 'applied' and p_to = 'interview' then
    update public.applications
       set stage = 'interview', interview_at = p_interview_at, interview_place = p_interview_place
     where id = a.id;

  elsif a.stage = 'trainee' and p_to = 'member' then
    update public.members set status = 'active' where id = a.user_id;
    update public.applications set stage = 'member', converted_at = now() where id = a.id;

  elsif a.stage in ('applied', 'interview', 'trainee') and p_to = 'closed' then
    if p_reason is null or p_reason !~ '^[a-z0-9_]{1,40}$' then raise exception '종료 사유를 골라 주세요.'; end if;
    if a.stage = 'trainee' and a.user_id is not null then
      update public.members set is_active = false where id = a.user_id;
    end if;
    update public.applications
       set stage = 'closed', closed_reason = p_reason, closed_from = a.stage,
           interview_result = case when a.stage = 'interview' and p_reason not in ('not_selected', 'withdrawn')
                                   then p_reason else interview_result end
     where id = a.id;

  else
    raise exception '이 단계로는 이동할 수 없습니다.';
  end if;
  perform set_config('app.stage_change', '', true);
end;
$_$;

--
-- Name: applications_before_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.applications_before_insert() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  v public.pledge_versions;
  p public.postings;
  q public.posting_questions;
  val text;
  dup text;
begin
  -- 공고: 없으면(예전 신청서 화면) 그 포지션을 받는 공고로
  if new.posting_id is null then
    select * into p from public.postings
     where status = 'open' and new.applied_position = any(positions)
     order by sort_order, created_at limit 1;
    if p.id is null then raise exception '지금 모집 중인 포지션이 아닙니다.'; end if;
    new.posting_id := p.id;
  else
    select * into p from public.postings where id = new.posting_id;
    if p.id is null or p.status <> 'open' then raise exception '지금 받는 공고가 아니에요.'; end if;
    if not (new.applied_position = any(p.positions)) then raise exception '지금 모집 중인 포지션이 아닙니다.'; end if;
  end if;

  -- 같은 연락처로 받는 중인 공고에 끝나지 않은 지원서
  select x.title into dup
    from public.applications a join public.postings x on x.id = a.posting_id
   where x.status = 'open' and a.stage <> 'closed'
     and regexp_replace(a.phone, '\D', '', 'g') = regexp_replace(new.phone, '\D', '', 'g')
   limit 1;
  if dup is not null then raise exception '이미 지원한 연락처예요: %', dup; end if;

  -- 답: 공고의 질문에 있는 것만 남기고, 필수 질문은 꼭
  new.answers := coalesce((select jsonb_object_agg(k, new.answers -> k)
                             from jsonb_object_keys(coalesce(new.answers, '{}'::jsonb)) k
                            where exists (select 1 from public.posting_questions qq
                                           where qq.posting_id = p.id and qq.id::text = k and qq.field is null and qq.hidden_at is null)), '{}'::jsonb);
  for q in select * from public.posting_questions
            where posting_id = p.id and hidden_at is null and required
              and (positions is null or cardinality(positions) = 0 or new.applied_position = any(positions)) loop
    val := case when q.field is not null then to_jsonb(new) ->> q.field else new.answers ->> q.id::text end;
    if q.kind = 'agree' then
      if val is distinct from 'true' then raise exception '꼭 동의해야 하는 항목을 모두 확인해 주세요.'; end if;
    elsif val is null or btrim(val) = '' or val = '[]' then
      raise exception '필수 질문에 답해 주세요: %', q.label;
    end if;
  end loop;

  select * into v from public.pledge_versions where is_active limit 1;
  if v.id is null then
    raise exception '활성화된 서약서가 없습니다.';
  end if;

  -- 취소 코드 → 해시만
  new.cancel_hash := case when new.cancel_code ~ '^[0-9]{6}$'
    then encode(sha256(convert_to(new.id::text || ':' || new.cancel_code, 'UTF8')), 'hex') end;
  new.cancel_code := null;
  new.cancel_fails := 0;

  new.stage_id := (select id from public.posting_stages where posting_id = p.id and kind = 'doc' and hidden_at is null order by sort_order limit 1);
  new.pledge_version_id := v.id;
  new.pledge_title      := v.title;
  new.pledge_content    := v.content;
  new.pledged_at        := now();
  new.created_at        := now();
  new.stage             := 'applied';
  new.stage_changed_at  := now();
  new.closed_reason     := null;
  new.closed_from       := null;
  new.interview_at      := null;
  new.interview_place   := null;
  new.interview_result  := null;
  new.interview_condition := null;
  new.trainee_start     := null;
  new.converted_at      := null;
  new.admin_memo        := null;
  new.reviewed_at       := null;
  new.user_id           := null;
  return new;
end;
$_$;

--
-- Name: applications_follow_stage(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.applications_follow_stage() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.stage is distinct from old.stage and new.posting_id is not null and new.stage <> 'closed'
     and new.stage_id is not distinct from old.stage_id then
    new.stage_id := (select id from public.posting_stages
                      where posting_id = new.posting_id and hidden_at is null
                        and kind = case new.stage when 'applied' then 'doc' when 'interview' then 'eval' when 'trainee' then 'trainee' else 'final' end
                      order by sort_order limit 1);
  end if;
  new.cancel_code := null;
  return new;
end; $$;

--
-- Name: applications_guard_stage(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.applications_guard_stage() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if (new.stage is distinct from old.stage
      or new.closed_reason is distinct from old.closed_reason
      or (new.user_id is distinct from old.user_id and new.user_id is not null)
      or new.converted_at is distinct from old.converted_at)
     and coalesce(current_setting('app.stage_change', true), '') <> 'on' then
    raise exception '지원 단계는 단계 이동 기능으로만 바꿀 수 있습니다.';
  end if;
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
  end if;
  return new;
end;
$$;

--
-- Name: applications_lock_pledge(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.applications_lock_pledge() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.pledge_version_id is distinct from old.pledge_version_id
     or new.pledge_title   is distinct from old.pledge_title
     or new.pledge_content is distinct from old.pledge_content
     or new.pledged_at     is distinct from old.pledged_at then
    raise exception '서약 기록은 수정할 수 없습니다.';
  end if;
  return new;
end;
$$;

--
-- Name: applied_bpm_fill(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.applied_bpm_fill() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r record;
begin
  if new.bpm is null then
    select a.bpm, a.meter into r from public.applied_songs a
     where a.norm = lower(regexp_replace(new.title, '[\s\(\)\[\]·.,!?''"-]', '', 'g')) and a.bpm is not null
     order by a.updated_at desc, a.id desc limit 1;
    if r.bpm is not null then new.bpm := r.bpm; new.meter := coalesce(r.meter, '4/4'); end if;
  end if;
  return new;
end;
$$;

--
-- Name: applied_meta_touch(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.applied_meta_touch() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare sid uuid := coalesce(new.service_id, old.service_id);
begin
  if tg_op = 'UPDATE' and new.images is not distinct from old.images and new.title is not distinct from old.title
     and new.key is not distinct from old.key and new.note is not distinct from old.note then return null; end if;
  update public.applied_meta set edited_at = now(), edited_by = left((select name from public.members where id = auth.uid()), 30)
   where service_id = sid and notified_at is not null and notified_at < now() - interval '10 minutes';
  return null;
end;
$$;

--
-- Name: assignments_validate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.assignments_validate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  p public.positions;
  m public.members;
  g public.guests;
begin
  select * into p from public.positions where code = new.position_code;

  if new.slot > p.max_count then
    raise exception '% 자리는 최대 %명입니다.', p.name, p.max_count;
  end if;
  if new.is_singer_leader and p.kind <> 'vocal' then
    raise exception '싱어 리더는 싱어 중에서만 지정할 수 있습니다.';
  end if;
  if new.is_band_master and p.kind <> 'band' then
    raise exception '밴드 마스터는 세션 중에서만 지정할 수 있습니다.';
  end if;

  if new.guest_id is not null then
    select * into g from public.guests where id = new.guest_id;
    if not (new.position_code = any (g.positions)) then
      raise exception '이 객원은 % 포지션이 지정되어 있지 않습니다.', p.name;
    end if;
    new.member_id := null;
    new.is_guest := true;
    new.former_name := g.name;
    return new;
  end if;

  if new.member_id is null then
    if tg_op = 'INSERT' then raise exception '배치할 멤버가 없습니다.'; end if;
    return new;
  end if;

  select * into m from public.members where id = new.member_id;
  if m.id is null or not m.is_active or m.status not in ('active', 'mc', 'pastor') then
    raise exception '활동 중인 정식 팀원만 배치할 수 있습니다.';
  end if;
  if m.status = 'active'
     and m.main_position is distinct from new.position_code
     and not exists (select 1 from public.member_extra_positions e
                     where e.member_id = new.member_id and e.position_code = new.position_code) then
    raise exception '해당 멤버는 % 포지션이 지정되어 있지 않습니다.', p.name;
  end if;
  new.is_guest := false;
  return new;
end;
$$;

--
-- Name: attendance_activity_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.attendance_activity_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if new.kind not in ('practice', 'meeting', 'rehearsal') and exists (
       select 1 from public.activity_days d where d.meeting_id = new.meeting_id and d.kind = new.kind and (d.cancelled or d.status = 'no')) then
    raise exception '이 주는 그 활동이 없어요. 활동 여부를 먼저 바꿔 주세요.';
  end if;
  return new;
end $$;

--
-- Name: attendance_practice_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.attendance_practice_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if new.kind = 'practice' and exists (select 1 from public.team_meetings where id = new.meeting_id and practice_cancelled) then
    raise exception '이 주는 토요 연습이 취소됐어요. 리허설 출석만 적어 주세요.';
  end if;
  return new;
end;
$$;

--
-- Name: attendance_self_report_clear(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.attendance_self_report_clear() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.status <> 'absent' then new.self_reported_at := null; end if;
  return new;
end;
$$;

--
-- Name: attendance_validate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.attendance_validate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare st text;
begin
  if new.kind = 'meeting' then
    select meeting_status into st from public.team_meetings where id = new.meeting_id;
    if st = 'no' then
      raise exception '팀모임이 없는 날이에요. 팀모임 여부를 먼저 바꿔 주세요.';
    end if;
    if st = 'tbd' then
      update public.team_meetings set meeting_status = 'yes' where id = new.meeting_id;
    end if;
  end if;
  new.reason := nullif(trim(new.reason), '');
  if new.status = 'absent' then
    if new.reason_tag is null and new.reason is null then
      raise exception '결석 사유를 적어 주세요.';
    end if;
  else
    new.reason_tag := null;
    new.reason := null;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

--
-- Name: audit_forget_application(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_forget_application() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from public.audit_log where app_ref = old.id;
  return null;
end;
$$;

--
-- Name: audit_forget_member(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_forget_member() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare who uuid := auth.uid();
begin
  delete from public.audit_log where member_ref = old.id;
  insert into public.audit_log (actor, actor_name, tbl, op, row_key, label, old_row)
  values (who, (select name from public.members where id = who), 'members', 'DELETE',
          jsonb_build_object('id', old.id), old.name, jsonb_build_object('name', old.name, 'main_position', old.main_position));
  return null;
end;
$$;

--
-- Name: audit_mine_last(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_mine_last() RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when public.is_admin() then coalesce((select max(id) from public.audit_log where actor = auth.uid()), 0) end
$$;

--
-- Name: audit_mine_since(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_mine_since(p_after bigint) RETURNS TABLE(id bigint, tbl text, op text, label text, ok boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select a.id, a.tbl, a.op, a.label, public.audit_undo_ok(a.tbl, a.op, a.changed)
    from public.audit_log a
   where public.is_admin() and a.actor = auth.uid() and a.id > coalesce(p_after, 0)
     and a.at > now() - interval '2 minutes' and a.restored_at is null
   order by a.id
   limit 200
$$;

--
-- Name: audit_row(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_row() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  keys    text[] := string_to_array(nullif(tg_argv[0], ''), ',');
  mcol    text := nullif(tg_argv[1], '');
  acol    text := nullif(tg_argv[2], '');
  skip    text[] := coalesce(string_to_array(nullif(tg_argv[3], ''), ','), '{}') || array['updated_at', 'created_at'];
  o jsonb; n jsonb; r jsonb; k text;
  ch text[] := '{}'; oc jsonb := '{}'; nc jsonb := '{}';
  parents text[] := coalesce(string_to_array(nullif(tg_argv[4], ''), ','), '{}');
  pc text; pcol text; ptbl text; pv text; alive boolean;
  mref uuid; aref uuid; lbl text; who uuid := auth.uid(); whon text;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  r := coalesce(n, o);
  -- 연쇄 삭제 · 연쇄로 비워진 칸: 부모 줄이 이미 없으면 건너뜀
  if tg_op <> 'INSERT' then
    foreach pc in array parents loop
      pcol := split_part(pc, ':', 1); ptbl := split_part(pc, ':', 2); pv := o ->> pcol;
      if pv is null or (tg_op = 'UPDATE' and n ->> pcol is not null) then continue; end if;
      execute format('select exists (select 1 from public.%I where id::text = $1)', ptbl) into alive using pv;
      if not alive then return null; end if;
    end loop;
  end if;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k <> all (skip) and (n -> k) is distinct from (o -> k) then
        ch := ch || k; oc := oc || jsonb_build_object(k, o -> k); nc := nc || jsonb_build_object(k, n -> k);
      end if;
    end loop;
    if cardinality(ch) = 0 then return null; end if;
  end if;
  if mcol is not null then mref := nullif(r ->> mcol, '')::uuid; end if;
  if acol is not null then aref := nullif(r ->> acol, '')::uuid; end if;
  -- 대상 이름
  if mref is not null then
    select name into lbl from public.members where id = mref;
    if lbl is null and tg_table_name = 'members' then lbl := r ->> 'name'; end if;
  end if;
  if lbl is null and aref is not null then select name into lbl from public.applications where id = aref; end if;
  if lbl is null and tg_table_name = 'assignments' then lbl := r ->> 'former_name'; end if;
  if lbl is null and tg_table_name in ('ministries', 'guests') then lbl := r ->> 'name'; end if;
  -- 날짜 붙이기
  if tg_table_name = 'assignments' then
    lbl := concat_ws(' · ', lbl, (select to_char(service_date, 'FMMM/FMDD') from public.services where id = (r ->> 'service_id')::uuid));
  elsif tg_table_name = 'attendance' then
    lbl := concat_ws(' · ', lbl, (select to_char(meeting_date, 'FMMM/FMDD') from public.team_meetings where id = (r ->> 'meeting_id')::uuid));
  elsif tg_table_name = 'services' then
    lbl := concat_ws(' · ', (select name from public.ministries where id = (r ->> 'ministry_id')::uuid), to_char((r ->> 'service_date')::date, 'FMMM/FMDD'));
  elsif tg_table_name = 'team_meetings' then
    lbl := to_char((r ->> 'meeting_date')::date, 'FMMM/FMDD');
  elsif tg_table_name = 'trainee_weeks' then
    lbl := concat_ws(' · ', lbl, (r ->> 'week') || '주차');
  elsif tg_table_name = 'positions' then
    lbl := r ->> 'name';
  end if;
  if who is not null then select name into whon from public.members where id = who; end if;
  insert into public.audit_log (actor, actor_name, tbl, op, row_key, member_ref, app_ref, label, old_row, new_row, changed)
  values (who, whon, tg_table_name, tg_op,
          coalesce((select jsonb_object_agg(x, r -> x) from unnest(keys) x), '{}'::jsonb),
          mref, aref, lbl,
          case tg_op when 'UPDATE' then oc when 'DELETE' then o end,
          case tg_op when 'UPDATE' then nc when 'INSERT' then n end,
          case when tg_op = 'UPDATE' then ch end);
  return null;
end;
$_$;

--
-- Name: audit_undo_ok(text, text, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_undo_ok(p_tbl text, p_op text, p_changed text[] DEFAULT NULL::text[]) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$
  select case p_op
    when 'UPDATE' then p_tbl <> 'reset' and coalesce(cardinality(p_changed), 0) > 0
    when 'DELETE' then p_tbl = any (array['member_notes', 'member_skills', 'member_extra_positions', 'interview_evaluations', 'trainee_postpones',
                                         'attendance', 'practice_attendance', 'assignments', 'forecast_exits', 'forecast_heirs', 'proc_kinds', 'message_templates'])
    when 'INSERT' then p_tbl = any (array['member_notes', 'member_skills', 'member_extra_positions', 'trainee_postpones', 'attendance', 'practice_attendance',
                                         'assignments', 'forecast_exits', 'forecast_heirs', 'role_titles', 'occasions', 'proc_kinds', 'activity_types',
                                         'message_templates', 'notify_settings'])
    else false end
$$;

--
-- Name: availability_kind_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.availability_kind_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare t record;
begin
  if new.kind = 'sat_practice' then
    if not public.is_week_row(new.date) then raise exception '연습 응답 날짜가 맞지 않아요'; end if;
    return new;
  end if;
  if new.kind = 'sunday' then
    if not public.is_worship_day(new.date) then raise exception '예배 요일이 아니에요'; end if;
    return new;
  end if;
  select * into t from public.activity_types where code = new.kind;
  if t is null or not t.active or not t.asks_response or t.code in ('practice', 'meeting', 'rehearsal') then
    raise exception '섬김 응답을 받지 않는 활동이에요';
  end if;
  if not public.is_worship_day(new.date - t.offset_days) or not public.rule_hits(t.rule, new.date - t.offset_days) then
    raise exception '그 날짜엔 % 없어요', t.name;
  end if;
  return new;
end $$;

--
-- Name: availability_month(date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.availability_month(d date, k text) RETURNS date
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  select date_trunc('month', case
    when k = 'sat_practice' then d + 1
    when k = 'sunday' then d
    else d - coalesce((select offset_days from public.activity_types where code = k), 0) end)::date;
$$;

--
-- Name: backup_add_custom(text, text, text, text[], integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_add_custom(p_title text, p_key text, p_code text, p_images text[], p_topic integer DEFAULT NULL::integer) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare c text := lower(trim(coalesce(p_code, ''))); r public.backup_songs; n int; k text := nullif(lower(trim(coalesce(p_key, ''))), '');
begin
  if not public.can_lead_backup() then raise exception '이번 주 인도자 · 리더십만 곡을 더할 수 있어요.'; end if;
  if length(trim(coalesce(p_title, ''))) < 1 then raise exception '곡 이름을 적어 주세요.'; end if;
  if not public.paths_ok(p_images, 'backup/') then raise exception '악보 이미지를 1~12장 올려 주세요.'; end if;
  if k is not null and k !~ '^[a-g]$' then raise exception '키를 다시 골라 주세요.'; end if;
  if p_topic is not null and (p_topic < 0 or p_topic > 9) then raise exception '주제를 다시 골라 주세요.'; end if;
  if c = '' then
    select coalesce(max(substring(code from 2)::int), 0) + 1 into n from public.backup_songs where book_id is null and code ~ '^x[0-9]{1,5}$';
    c := 'x' || n;
  end if;
  if c !~ '^[a-z0-9+]{1,6}$' then raise exception '코드는 영문 소문자 · 숫자 6자까지예요.'; end if;
  if exists (select 1 from public.backup_songs s left join public.backup_books b on b.id = s.book_id
              where s.code = c and not s.hidden and (s.book_id is null or b.active)) then raise exception '이미 있는 코드예요 (%).', c; end if;
  insert into public.backup_songs (book_id, code, title, key, topic, pages, images, created_by)
  values (null, c, trim(p_title), k, p_topic, cardinality(p_images), p_images, auth.uid())
  returning * into r;
  return row_to_json(r);
end;
$_$;

--
-- Name: backup_book_save(text, text, integer, integer, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_book_save(p_label text, p_path text, p_pages integer, p_size integer, p_topics jsonb, p_songs jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare bid bigint; s jsonb; n int := 0;
begin
  if not public.is_admin() then raise exception '악보집은 리더십만 올릴 수 있어요.'; end if;
  update public.backup_books set active = false where active;
  insert into public.backup_books (label, path, pages, size_bytes, topics, active, created_by)
  values (trim(p_label), p_path, p_pages, p_size, coalesce(p_topics, '{}'::jsonb), true, auth.uid())
  returning id into bid;
  for s in select * from jsonb_array_elements(coalesce(p_songs, '[]'::jsonb)) loop
    insert into public.backup_songs (book_id, code, title, key, topic, page, pages, created_by)
    values (bid, lower(trim(s ->> 'code')), trim(s ->> 'title'), nullif(lower(trim(coalesce(s ->> 'key', ''))), ''), nullif(s ->> 'topic', '')::int,
            (s ->> 'page')::int, greatest(1, coalesce(nullif(s ->> 'pages', '')::int, 1)), auth.uid())
    on conflict (book_id, code) where book_id is not null do update set title = excluded.title, page = excluded.page;
    n := n + 1;
  end loop;
  update public.backup_live l set
    candidates = array(select coalesce((select ns.id from public.backup_songs os join public.backup_songs ns on ns.code = os.code and ns.book_id = bid where os.id = x and os.book_id is not null), x)
                         from unnest(l.candidates) x),
    pub_candidates = array(select coalesce((select ns.id from public.backup_songs os join public.backup_songs ns on ns.code = os.code and ns.book_id = bid where os.id = x and os.book_id is not null), x)
                             from unnest(l.pub_candidates) x),
    seq = seq + 1 where id = 1;
  return json_build_object('id', bid, 'songs', n);
end;
$$;

--
-- Name: backup_code_used(text, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_code_used(p_code text, p_except bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.backup_songs s left join public.backup_books b on b.id = s.book_id
                  where s.code = p_code and s.id <> coalesce(p_except, 0) and not s.hidden and (s.book_id is null or b.active));
$$;

--
-- Name: backup_confirm(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_confirm() RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare L public.backup_live; conf boolean; sid uuid; added text[] := '{}'; removed text[] := '{}'; reorder boolean := false; kind text;
begin
  if not public.can_lead_backup() then raise exception '백업찬양은 이번 주 인도자 · 리더십만 확정할 수 있어요.'; end if;
  select * into L from public.backup_live where id = 1 for update;
  if L.id is null or cardinality(L.candidates) = 0 then raise exception '후보를 먼저 골라 주세요.'; end if;
  conf := public.backup_confirmed();
  sid := case when conf then L.service_id else public.backup_service_pick() end;
  if sid is null then raise exception '다가오는 예배를 찾을 수 없어요.'; end if;
  if conf then
    if L.candidates = L.pub_candidates then raise exception '확정한 뒤로 바뀐 후보가 없어요.'; end if;
    added := array(select s.code || ' ' || s.title from unnest(L.candidates) with ordinality x(id, n) join public.backup_songs s on s.id = x.id
                    where not (x.id = any (L.pub_candidates)) order by x.n);
    removed := array(select s.code || ' ' || s.title from unnest(L.pub_candidates) with ordinality x(id, n) join public.backup_songs s on s.id = x.id
                      where not (x.id = any (L.candidates)) order by x.n);
    reorder := cardinality(added) = 0 and cardinality(removed) = 0;
    kind := 'edit';
  else
    kind := 'confirm';
  end if;
  update public.backup_live
     set service_id = sid, pub_candidates = L.candidates, confirmed_at = now(), confirmed_by = auth.uid(), pub_ver = pub_ver + 1,
         pub_changes = jsonb_build_object('kind', kind, 'added', to_jsonb(added), 'removed', to_jsonb(removed), 'reorder', reorder),
         seq = seq + 1, updated_at = now()
   where id = 1;
  return public.backup_state_live();
end;
$$;

--
-- Name: backup_confirmed(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_confirmed() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.backup_live l join public.services s on s.id = l.service_id
                  where l.id = 1 and l.confirmed_at is not null and s.service_date >= public.kst_today() - 1);
$$;

--
-- Name: backup_counts(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_counts() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare j jsonb; so bigint;
begin
  j := jsonb_build_object(
    'members', (select count(*) from public.members),
    'auth_users', (select count(*) from auth.users),
    'applications', (select count(*) from public.applications),
    'services', (select count(*) from public.services),
    'assignments', (select count(*) from public.assignments),
    'attendance', (select count(*) from public.attendance),
    'setlists', (select count(*) from public.setlists),
    'setlist_items', (select count(*) from public.setlist_items),
    'songs', (select count(*) from public.songs),
    'sheet_versions', (select count(*) from public.sheet_versions),
    'prayers', (select count(*) from public.prayers),
    'notifications', (select count(*) from public.notifications));
  if to_regclass('storage.objects') is not null then
    execute $q$select count(*) from storage.objects where bucket_id = 'sheets'$q$ into so;
    j := j || jsonb_build_object('storage_objects', so);
  end if;
  return j;
end;
$_$;

--
-- Name: backup_counts_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_counts_admin() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when public.is_admin() then public.backup_counts() end;
$$;

--
-- Name: backup_ctx_service(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_ctx_service() RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(
    (select l.service_id from public.backup_live l join public.services s on s.id = l.service_id
      where l.id = 1 and s.service_date >= public.kst_today() - 1),
    (select s.id from public.services s where s.ministry_id is null and s.service_date >= public.kst_today()
      order by s.service_date limit 1));
$$;

--
-- Name: backup_delete_custom(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_delete_custom(p_id bigint) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare o public.backup_songs; L public.backup_live;
begin
  if not public.can_lead_backup() then raise exception '이번 주 인도자 · 리더십만 곡을 지울 수 있어요.'; end if;
  select * into o from public.backup_songs where id = p_id for update;
  if o.id is null or o.book_id is not null then raise exception '직접 더한 곡을 찾을 수 없어요. 새로고침해 주세요.'; end if;
  select * into L from public.backup_live where id = 1 for update;
  if L.active and (o.id = any (L.candidates) or L.now_ref = 'b:' || o.id or L.next_ref = 'b:' || o.id) then
    raise exception '기도회 중인 후보예요. 먼저 후보에서 빼 주세요.';
  end if;
  if L.id is not null and (o.id = any (L.candidates) or o.id = any (L.pub_candidates)) then
    update public.backup_live set candidates = array_remove(candidates, o.id), pub_candidates = array_remove(pub_candidates, o.id),
           seq = seq + 1, updated_at = now() where id = 1;
  end if;
  delete from public.ink_extra where target = 'b:' || o.code and ver = 'c' || o.id;
  if not public.backup_code_used(o.code, o.id) then delete from public.backup_bpm where code = o.code; end if;
  delete from public.backup_songs where id = o.id;
  return public.backup_state_live();
end;
$$;

--
-- Name: backup_edit_custom(bigint, text, text, integer, text, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_edit_custom(p_id bigint, p_title text, p_key text, p_topic integer, p_code text, p_images text[] DEFAULT NULL::text[]) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare o public.backup_songs; r public.backup_songs; c text := lower(trim(coalesce(p_code, '')));
        k text := nullif(lower(trim(coalesce(p_key, ''))), ''); imgs text[];
begin
  if not public.can_lead_backup() then raise exception '이번 주 인도자 · 리더십만 곡을 고칠 수 있어요.'; end if;
  select * into o from public.backup_songs where id = p_id for update;
  if o.id is null or o.book_id is not null then raise exception '직접 더한 곡을 찾을 수 없어요. 새로고침해 주세요.'; end if;
  if length(trim(coalesce(p_title, ''))) < 1 then raise exception '곡 이름을 적어 주세요.'; end if;
  if length(trim(p_title)) > 80 then raise exception '곡 이름은 80자까지예요.'; end if;
  if k is not null and k !~ '^[a-g]$' then raise exception '키를 다시 골라 주세요.'; end if;
  if p_topic is not null and (p_topic < 0 or p_topic > 9) then raise exception '주제를 다시 골라 주세요.'; end if;
  if c = '' then c := o.code; end if;
  if c !~ '^[a-z0-9+]{1,6}$' then raise exception '코드는 영문 소문자 · 숫자 6자까지예요.'; end if;
  if c <> o.code and public.backup_code_used(c, o.id) then raise exception '이미 있는 코드예요 (%).', c; end if;
  imgs := coalesce(p_images, o.images);
  if not public.paths_ok(imgs, 'backup/') then raise exception '악보 사진은 1~12장이에요.'; end if;

  update public.backup_songs set title = trim(p_title), key = k, topic = p_topic, code = c, images = imgs, pages = cardinality(imgs)
   where id = o.id returning * into r;

  -- 사진이 바뀐 쪽의 공유 필기는 지워요 (같은 사진이 같은 자리에 남은 쪽은 그대로)
  if imgs is distinct from o.images then
    delete from public.ink_extra x where x.target = 'b:' || o.code and x.ver = 'c' || o.id
       and (x.page > cardinality(imgs) or imgs[x.page] is distinct from o.images[x.page]);
  end if;
  -- 코드가 바뀌면 공유 필기 · BPM을 새 코드로 (BPM은 옛 코드를 다른 곡이 안 쓰고 새 코드에 아직 없을 때만)
  if c <> o.code then
    update public.ink_extra set target = 'b:' || c where target = 'b:' || o.code and ver = 'c' || o.id;
    if not public.backup_code_used(o.code, o.id) and not exists (select 1 from public.backup_bpm where code = c) then
      update public.backup_bpm set code = c where code = o.code;
    end if;
  end if;
  return row_to_json(r);
end;
$_$;

--
-- Name: backup_service_pick(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_service_pick() RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(
    (select s.id from public.assignments a join public.services s on s.id = a.service_id
      where a.member_id = auth.uid() and a.position_code = 'leader'
        and s.service_date between public.kst_today() - 1 and public.kst_today() + 7
      order by s.service_date, s.start_time nulls first, s.sort_order limit 1),
    (select s.id from public.services s where s.ministry_id is null and s.service_date >= public.kst_today()
      order by s.service_date limit 1));
$$;

--
-- Name: backup_state_live(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_state_live() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else (
    select json_build_object('active', l.active, 'leader_id', l.leader_id, 'leader', m.name,
                             'candidates', case when z.lead or l.active then l.candidates when z.conf then l.pub_candidates else '{}'::bigint[] end,
                             'pub_candidates', case when z.lead then (case when z.conf then l.pub_candidates else '{}'::bigint[] end) end,
                             'confirmed', z.conf, 'confirmed_at', case when z.conf then l.confirmed_at end,
                             'confirmed_by', case when z.conf then (select name from public.members where id = l.confirmed_by) end,
                             'pub_ver', l.pub_ver,
                             'now', l.now_ref, 'next', l.next_ref, 'seq', l.seq, 'started_at', l.started_at, 'updated_at', l.updated_at,
                             'can_lead', z.lead,
                             'service_id', z.sid, 'service_date', (select service_date from public.services where id = z.sid),
                             'service_name', (select case when s.ministry_id is null then to_char(s.service_date, 'FMMM/FMDD') || ' 주일'
                                                          else coalesce(mi.name, '사역') || coalesce(' ' || s.label, '') end
                                                from public.services s left join public.ministries mi on mi.id = s.ministry_id where s.id = z.sid),
                             'can_ink', z.sid is not null and public.can_edit_sheets(z.sid),
                             'can_ink_all', z.sid is not null and public.can_edit_conti(z.sid),
                             'can_pen', z.sid is not null and public.can_ink_sheets(z.sid))
      from public.backup_live l
      left join public.members m on m.id = l.leader_id
      cross join lateral (select public.can_lead_backup() as lead, public.backup_ctx_service() as sid, public.backup_confirmed() as conf) z
     where l.id = 1) end;
$$;

--
-- Name: backup_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_status() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_admin() then null else json_build_object(
    'backups', coalesce((select json_agg(row_to_json(b) order by b.at desc) from (select id, at, ok, size_bytes, note, counts, files, artifact from public.backup_log where kind = 'backup' order by at desc limit 8) b), '[]'::json),
    'restores', coalesce((select json_agg(row_to_json(b) order by b.at desc) from (select id, at, ok, note, counts, files, artifact, source_at from public.backup_log where kind = 'restore' order by at desc limit 4) b), '[]'::json),
    'now', public.backup_counts_admin()) end;
$$;

--
-- Name: backup_update(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.backup_update(p jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare L public.backup_live; c bigint[];
begin
  if not public.can_lead_backup() then raise exception '백업찬양은 이번 주 인도자 · 리더십만 진행할 수 있어요.'; end if;
  select * into L from public.backup_live where id = 1 for update;
  if L.id is null then insert into public.backup_live (id) values (1) returning * into L; end if;
  if p ? 'candidates' then
    c := array(select (x)::bigint from jsonb_array_elements_text(coalesce(p -> 'candidates', '[]'::jsonb)) x);
    if cardinality(c) > 16 then raise exception '후보는 16곡까지예요.'; end if;
    if exists (select 1 from unnest(c) x where not exists (select 1 from public.backup_songs s where s.id = x and not s.hidden)) then
      raise exception '곡을 찾을 수 없어요. 새로고침해 주세요.';
    end if;
    L.candidates := c;
  end if;
  if p ? 'now' then L.now_ref := nullif(p ->> 'now', ''); end if;
  if p ? 'next' then L.next_ref := nullif(p ->> 'next', ''); end if;
  if p ? 'active' then
    if (p ->> 'active')::boolean and not L.active then
      L.started_at := now();
      if not public.backup_confirmed() then L.service_id := public.backup_service_pick(); end if;
    end if;
    L.active := (p ->> 'active')::boolean;
    if not L.active then
      L.now_ref := null; L.next_ref := null;
      L.confirmed_at := null; L.confirmed_by := null; L.pub_candidates := '{}'; L.pub_changes := null; L.service_id := null;
    end if;
  end if;
  update public.backup_live set active = L.active, leader_id = auth.uid(), candidates = L.candidates, now_ref = L.now_ref, next_ref = L.next_ref,
         seq = seq + 1, started_at = L.started_at, updated_at = now(),
         service_id = L.service_id, confirmed_at = L.confirmed_at, confirmed_by = L.confirmed_by, pub_candidates = L.pub_candidates, pub_changes = L.pub_changes
   where id = 1 returning * into L;
  return public.backup_state_live();
end;
$$;

--
-- Name: can_add_song(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_add_song() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_admin() or exists (
    select 1 from public.assignments a join public.services s on s.id = a.service_id
     where a.member_id = auth.uid() and (a.position_code = 'leader' or a.is_band_master) and s.service_date >= current_date - 14);
$$;

--
-- Name: can_control_metro(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_control_metro(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.assignments a left join public.positions p on p.code = a.position_code
                  where a.service_id = p_service and a.member_id = auth.uid()
                    and (coalesce(p.can_metro, false) or a.is_band_master));
$$;

--
-- Name: can_cue(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_cue(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_admin()
      or exists (select 1 from public.assignments a join public.positions p on p.code = a.position_code
                  where a.service_id = p_service and a.member_id = auth.uid() and p.can_cue);
$$;

--
-- Name: can_edit_conti(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_edit_conti(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_admin() or exists (
    select 1 from public.assignments a
     where a.service_id = p_service and a.member_id = auth.uid()
       and (a.position_code = 'leader' or a.is_band_master));
$$;

--
-- Name: can_edit_sheets(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_edit_sheets(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select public.can_edit_conti(p_service) or public.is_band_of(p_service); $$;

--
-- Name: can_ink_sheets(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_ink_sheets(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.can_edit_sheets(p_service)
      or exists (select 1 from public.assignments a where a.service_id = p_service and a.member_id = auth.uid())
      or (public.serve_off() and public.is_member() and public.is_worship_service(p_service));
$$;

--
-- Name: can_lead_backup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_lead_backup() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_admin() or exists (
    select 1 from public.assignments a join public.services s on s.id = a.service_id
     where a.member_id = auth.uid() and a.position_code = 'leader'
       and s.service_date between current_date - 1 and current_date + 7);
$$;

--
-- Name: can_upload_object(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_upload_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
  select case
    when p_name ~ '^(sheets|originals)/' then public.can_upload_sheet()
    when p_name ~ '^(book|proc)/' then public.is_admin()
    when p_name ~ '^backup/' then public.can_lead_backup()
    when p_name ~ '^applied/[0-9a-f-]{36}/' then public.is_admin() or public.can_edit_conti(substring(p_name from 9 for 36)::uuid)
    when p_name ~ '^extra/[0-9a-f-]{36}/' then public.can_edit_conti(substring(p_name from 7 for 36)::uuid)
    when p_name ~ '^parts/[px]?[0-9]+/[0-9a-f-]{36}\.pdf$' then public.is_member() and cardinality(public.my_parts()) > 0
    when p_name ~ '^cue/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg)$' then public.can_cue(substring(p_name from 5 for 36)::uuid)
    when p_name ~ '^mine/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg)$' then public.is_member() and substring(p_name from 6 for 36) = auth.uid()::text
    else false end;
$_$;

--
-- Name: can_upload_sheet(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_upload_sheet() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_admin() or exists (
    select 1 from public.assignments a join public.services s on s.id = a.service_id join public.positions p on p.code = a.position_code
     where a.member_id = auth.uid() and (a.position_code = 'leader' or a.is_band_master or p.kind = 'band')
       and s.service_date >= current_date - 14)
    or (public.serve_off() and public.is_band_member());
$$;

--
-- Name: cancel_application(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_application(p_phone text, p_code text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare a public.applications; hit public.applications; ptitle text; ph text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(ph) < 9 or coalesce(p_code, '') !~ '^[0-9]{6}$' then return json_build_object('ok', false, 'error', '연락처와 6자리 취소 코드를 확인해 주세요.'); end if;
  for a in select * from public.applications
            where regexp_replace(phone, '\D', '', 'g') = ph and stage in ('applied', 'interview') and cancel_hash is not null
            for update loop
    if a.cancel_fails >= 5 then continue; end if;
    if a.cancel_hash = encode(sha256(convert_to(a.id::text || ':' || p_code, 'UTF8')), 'hex') then hit := a; exit; end if;
  end loop;
  if hit.id is null then
    update public.applications set cancel_fails = cancel_fails + 1
     where regexp_replace(phone, '\D', '', 'g') = ph and stage in ('applied', 'interview') and cancel_hash is not null and cancel_fails < 5;
    -- 틀린 횟수가 남도록 오류를 던지지 않고 돌려줘요
    if exists (select 1 from public.applications where regexp_replace(phone, '\D', '', 'g') = ph and stage in ('applied', 'interview') and cancel_fails >= 5) then
      return json_build_object('ok', false, 'error', '코드를 여러 번 틀려서 잠겼어요. 찬양팀 리더십에게 말해 주세요.');
    end if;
    return json_build_object('ok', false, 'error', '연락처나 취소 코드가 맞지 않아요.');
  end if;
  select title into ptitle from public.postings where id = hit.posting_id;
  delete from public.applications where id = hit.id;
  insert into public.audit_log (tbl, op, label, row_key)
    values ('applications', 'DELETE', '지원자가 취소함 · ' || hit.name || coalesce(' · ' || ptitle, ''), jsonb_build_object('by', 'applicant'));
  return json_build_object('ok', true, 'posting', ptitle);
end; $_$;

--
-- Name: cancel_meeting_absence(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cancel_meeting_absence(p_date date) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare tm public.team_meetings;
begin
  if not public.is_member() then raise exception '로그인한 팀원만 할 수 있어요.'; end if;
  select * into tm from public.team_meetings where meeting_date = p_date;
  if tm.id is null then raise exception '팀모임을 찾을 수 없어요.'; end if;
  if now() >= public.meeting_report_until(p_date) then
    raise exception '취소는 팀모임 날 낮 12시까지예요. 리더에게 직접 알려 주세요.';
  end if;
  delete from public.attendance
   where meeting_id = tm.id and member_id = auth.uid() and kind = 'meeting' and self_reported_at is not null;
  return json_build_object('ok', true);
end;
$$;

--
-- Name: claim_notify(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_notify(p_key text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into public.notify_sent (key, sent_at, done, claimed_at) values (p_key, now(), false, now())
  on conflict (key) do nothing;
  if found then return true; end if;
  update public.notify_sent set claimed_at = now()
   where key = p_key and not done and claimed_at < now() - interval '10 minutes';
  return found;
end;
$$;

--
-- Name: close_poll(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.close_poll(p_poll bigint) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_admin() then raise exception '리더십만 마감할 수 있어요.'; end if;
  update public.polls set closed_at = now() where id = p_poll and closed_at is null and deadline > now();
  return public.poll_view(p_poll);
end;
$$;

--
-- Name: communion_on(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.communion_on(p_date date) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select cardinality(public.occasions_on(p_date)) > 0; $$;

--
-- Name: conti_deadline(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conti_deadline(p_service uuid) RETURNS timestamp with time zone
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(sl.deadline,
    case when s.ministry_id is null then
      ((s.service_date - ((7 - coalesce((ts.conti ->> 'deadline_dow')::int, 3)) % 7))
        + make_time(coalesce((ts.conti ->> 'deadline_hour')::int, 22), 0, 0)) at time zone 'Asia/Seoul'
    else ((s.service_date - coalesce((ts.conti ->> 'min_days')::int, 3)) + time '22:00') at time zone 'Asia/Seoul' end)
  from public.services s
  left join public.setlists sl on sl.service_id = s.id
  left join public.team_settings ts on ts.id = 1
  where s.id = p_service;
$$;

--
-- Name: conti_one(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conti_one(p_service uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else (
    select json_build_object(
      'id', s.id, 'date', s.service_date, 'ministry_id', s.ministry_id, 'ministry_name', mi.name, 'label', s.label,
      'start_time', s.start_time, 'end_time', s.end_time, 'published', s.status = 'published',
      'communion', public.has_communion(s.id), 'communion_set', s.communion, 'occasions', to_json(public.occasions_of(s.id)), 'occasions_set', s.occasions,
      'entrance', public.has_entrance(s.id), 'entrance_set', s.entrance_on,
      'flow', s.flow, 'flow_at', s.flow_at, 'flow_by', s.flow_by,
      'can_edit', public.can_edit_conti(s.id), 'can_edit_sheets', public.can_edit_sheets(s.id),
      'can_ink', public.can_ink_sheets(s.id), 'can_cue', public.can_cue(s.id),
      'cue', (select json_build_object('id', q.id, 'path', q.path, 'pages', q.pages, 'images', q.images, 'by_name', q.by_name, 'updated_at', q.updated_at)
        from public.cue_sheets q where q.service_id = s.id),
      'can_applied', public.is_admin() or public.can_edit_conti(s.id),
      'can_metro', public.can_control_metro(s.id),
      'past', s.service_date < (now() at time zone 'Asia/Seoul')::date,
      'deadline', public.conti_deadline(s.id), 'target_sec', public.conti_target(s.id),
      'practice_cancelled', s.ministry_id is null and coalesce((select practice_cancelled from public.team_meetings where meeting_date = s.service_date - 1), false),
      'lineup', coalesce((select json_agg(json_build_object('pos', a.position_code, 'slot', a.slot, 'member_id', a.member_id,
          'name', coalesce(m.name, g.name, a.former_name), 'guest', a.is_guest, 'sl', a.is_singer_leader, 'bm', a.is_band_master)
          order by p.sort_order, a.slot)
        from public.assignments a join public.positions p on p.code = a.position_code
        left join public.members m on m.id = a.member_id left join public.guests g on g.id = a.guest_id
        where a.service_id = s.id), '[]'::json),
      'applied', coalesce((select json_agg(json_build_object('id', x.id, 'ord', x.ord, 'title', x.title, 'key', x.key, 'note', x.note, 'images', x.images, 'norm', x.norm,
          'bpm', x.bpm, 'meter', x.meter) order by x.ord, x.id)
        from public.applied_songs x where x.service_id = s.id), '[]'::json),
      'applied_meta', (select json_build_object('notified_at', am.notified_at, 'edited_at', am.edited_at, 'edited_by', am.edited_by)
        from public.applied_meta am where am.service_id = s.id),
      'extras', coalesce((select json_agg(json_build_object('id', x.id, 'title', x.title, 'memo', x.memo, 'key', x.key, 'path', x.path, 'pages', x.pages,
          'images', x.images, 'bpm', x.bpm, 'meter', x.meter, 'updated_at', x.updated_at) order by x.id)
        from public.service_extras x where x.service_id = s.id), '[]'::json),
      'proc', public.proc_list_occ(s.service_date, public.occasions_of(s.id)),
      'setlist', (select json_build_object('id', sl.id, 'status', sl.status, 'version', sl.version, 'published_at', sl.published_at,
          'updated_at', sl.updated_at, 'target_sec', sl.target_sec, 'deadline', sl.deadline, 'pages', sl.pages, 'changes', sl.changes,
          'sheet_changes', sl.sheet_changes,
          'leaders', sl.leaders, 'updated_by', (select name from public.members where id = sl.updated_by),
          'items', coalesce((select json_agg(json_build_object('ord', i.ord, 'song_id', i.song_id, 'title', so.title, 'main_key', so.main_key,
              'team_sec', so.team_sec, 'team_bpm', so.team_bpm, 'team_meter', so.team_meter, 'bpm', i.bpm, 'meter', i.meter,
              'key', i.key, 'diff_key', i.diff_key, 'medley', i.medley, 'join_prev', i.join_prev, 'medley_id', i.medley_id, 'medley_title', md.title,
              'medley_ref', case when md.ref_yt is not null then json_build_array(md.ref_yt, coalesce(md.ref_start, 0)) end,
              'refs', i.refs, 'duration_sec', i.duration_sec, 'duration_src', i.duration_src,
              'memo', i.memo, 'sheet_id', i.sheet_id, 'sheet_name', sv.name, 'sheet_pages', sv.pages, 'sheet_path', sv.path, 'sheet_kind', sv.kind,
              'sheet_base', coalesce(sv.base_id, sv.id),
              'page_from', i.page_from, 'page_to', i.page_to) order by i.ord)
            from public.setlist_items i join public.songs so on so.id = i.song_id left join public.sheet_versions sv on sv.id = i.sheet_id
            left join public.medleys md on md.id = i.medley_id
            where i.setlist_id = sl.id), '[]'::json))
        from public.setlists sl where sl.service_id = s.id and (sl.status = 'published' or public.can_edit_conti(s.id)))
    ) from public.services s left join public.ministries mi on mi.id = s.ministry_id
    where s.id = p_service and (s.status = 'published' or public.is_admin())
  ) end;
$$;

--
-- Name: conti_share_links(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conti_share_links(p_service uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.can_edit_conti(p_service) then null else coalesce((
    select json_agg(json_build_object('id', l.id, 'label', l.label, 'token', l.token) order by l.created_at)
      from public.share_links l where l.active), '[]'::json) end;
$$;

--
-- Name: conti_target(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conti_target(p_service uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(sl.target_sec,
    case when s.ministry_id is null then
      coalesce((select min(o.rt_sec) from public.occasions o where o.code = any (public.occasions_of(s.id)) and o.rt_sec is not null),
               (ts.conti ->> 'rt_other')::int, 1500) end)
  from public.services s
  left join public.setlists sl on sl.service_id = s.id
  left join public.team_settings ts on ts.id = 1
  where s.id = p_service;
$$;

--
-- Name: conti_week(date, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.conti_week(p_from date, p_to date) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(public.conti_one(s.id) order by s.service_date, s.start_time nulls first, s.sort_order)
      from public.services s
     where s.service_date between p_from and least(p_to, p_from + 120)
       and (s.status = 'published' or public.is_admin())), '[]'::json) end;
$$;

--
-- Name: convert_plus_song(bigint, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.convert_plus_song(p_song bigint, p_parts jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  s public.songs; m public.medleys; p jsonb; k int := 0; ids bigint[] := '{}'; pid bigint; t text; n int;
  slid bigint; rows_ jsonb; r jsonb; o int; keys_ text[]; nrow int := 0; moved int := 0; r_yt text; r_st int; r_en int;
begin
  if not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  select * into s from public.songs where id = p_song for update;
  if s.id is null then raise exception '곡을 찾을 수 없어요.'; end if;
  n := jsonb_array_length(coalesce(p_parts, '[]'::jsonb));
  if n < 2 or n > 8 then raise exception '나눈 곡을 2~8곡 골라 주세요.'; end if;
  for p in select * from jsonb_array_elements(p_parts) loop
    k := k + 1;
    pid := nullif(p ->> 'song_id', '')::bigint;
    if pid is null then
      t := trim(coalesce(p ->> 'title', ''));
      if t = '' or length(t) > 80 then raise exception '%번째 곡 이름을 확인해 주세요.', k; end if;
      select id into pid from public.songs where norm = lower(regexp_replace(t, '\s', '', 'g')) and id <> s.id;
      if pid is null then insert into public.songs (title) values (t) returning id into pid; end if;
    elsif pid = s.id or not exists (select 1 from public.songs where id = pid) then raise exception '%번째 곡을 다시 골라 주세요.', k;
    end if;
    ids := ids || pid;
  end loop;
  if exists (select 1 from public.medleys where norm = s.norm) then raise exception '같은 이름의 메들리가 이미 있어요.'; end if;

  select r2.youtube_id, r2.start_sec, r2.end_sec into r_yt, r_st, r_en from public.song_refs r2 where r2.song_id = s.id order by r2.updated_at desc limit 1;
  insert into public.medleys (title, norm, team_sec, memo, from_song, ref_yt, ref_start, ref_end)
  values (s.title, '', s.team_sec, s.memo, s.title, r_yt, r_st, r_en) returning * into m;
  -- 키: 곡 라이브러리의 '주로 부른 키'가 곡 수만큼 나뉘면 곡마다
  keys_ := case when s.main_key is not null and cardinality(string_to_array(s.main_key, '-')) = n then string_to_array(s.main_key, '-') end;
  for k in 1..n loop
    insert into public.medley_songs (medley_id, ord, song_id, key) values (m.id, k, ids[k], case when keys_ is not null then keys_[k] else s.main_key end);
  end loop;
  -- 레퍼런스가 없으면 콘티 기록에서 가장 최근 것
  if m.ref_yt is null then
    update public.medleys set ref_yt = x.yt, ref_start = x.st from (
      select i.refs -> 0 ->> 0 yt, coalesce((i.refs -> 0 ->> 1)::int, 0) st from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id
       where i.song_id = s.id and jsonb_array_length(i.refs) > 0 and coalesce(i.refs -> 0 ->> 0, '') ~ '^[A-Za-z0-9_-]{11}$' order by sl.service_date desc limit 1) x
     where id = m.id;
  end if;

  -- 악보 · 내 메모 → 메들리 (파일은 그대로, 첫 곡 아래)
  update public.sheet_versions set song_id = ids[1], medley_id = m.id where song_id = s.id;
  update public.sheet_notes set song_id = ids[1] where song_id = s.id;
  delete from public.song_refs where song_id = s.id;

  -- 부른 기록: 콘티마다 곡을 나눠 다시 넣음
  for slid in select distinct setlist_id from public.setlist_items where song_id = s.id loop
    select jsonb_agg(to_jsonb(i) order by i.ord) into rows_ from public.setlist_items i where i.setlist_id = slid;
    if jsonb_array_length(rows_) + (n - 1) * (select count(*) from jsonb_array_elements(rows_) x where (x ->> 'song_id')::bigint = s.id) > 30 then
      raise exception '곡이 30곡을 넘는 콘티가 있어서 나눌 수 없어요.';
    end if;
    delete from public.setlist_items where setlist_id = slid;
    o := 0;
    for r in select * from jsonb_array_elements(rows_) loop
      if (r ->> 'song_id')::bigint <> s.id then
        o := o + 1;
        insert into public.setlist_items (setlist_id, ord, song_id, key, medley, refs, sheet_id, page_from, page_to, duration_sec, duration_src, memo, bpm, meter, diff_key, join_prev, medley_id) select setlist_id, ord, song_id, key, medley, refs, sheet_id, page_from, page_to, duration_sec, duration_src, memo, bpm, meter, diff_key, join_prev, medley_id from jsonb_populate_record(null::public.setlist_items, r || jsonb_build_object('ord', o));
      else
        keys_ := case when r ->> 'key' is not null and cardinality(string_to_array(r ->> 'key', '-')) = n then string_to_array(r ->> 'key', '-') end;
        for k in 1..n loop
          o := o + 1;
          insert into public.setlist_items (setlist_id, ord, song_id, key, medley, refs, sheet_id, page_from, page_to, duration_sec, duration_src, memo, bpm, meter, diff_key, join_prev, medley_id) select setlist_id, ord, song_id, key, medley, refs, sheet_id, page_from, page_to, duration_sec, duration_src, memo, bpm, meter, diff_key, join_prev, medley_id from jsonb_populate_record(null::public.setlist_items, r || jsonb_build_object(
            'ord', o, 'song_id', ids[k], 'medley', true, 'join_prev', k > 1, 'medley_id', m.id,
            'key', case when keys_ is not null then keys_[k] else r ->> 'key' end,
            'refs', case when k = 1 then r -> 'refs' else '[]'::jsonb end,
            'duration_sec', case when k = 1 then r -> 'duration_sec' else '0'::jsonb end,
            'duration_src', case when k = 1 then r -> 'duration_src' else '"medley"'::jsonb end,
            'sheet_id', case when k = 1 then r -> 'sheet_id' else 'null'::jsonb end,
            'page_from', case when k = 1 then r -> 'page_from' else 'null'::jsonb end,
            'page_to', case when k = 1 then r -> 'page_to' else 'null'::jsonb end,
            'memo', case when k = 1 then r -> 'memo' else 'null'::jsonb end,
            'bpm', case when k = 1 then r -> 'bpm' else 'null'::jsonb end,
            'meter', case when k = 1 then r -> 'meter' else 'null'::jsonb end));
          nrow := nrow + 1;
        end loop;
        moved := moved + 1;
      end if;
    end loop;
  end loop;
  -- 메들리 안의 곡 (다른 메들리에 이 곡이 들어 있으면)
  if exists (select 1 from public.medley_songs where song_id = s.id) then raise exception '이 곡이 다른 메들리에 들어 있어요. 그 메들리에서 먼저 빼 주세요.'; end if;
  delete from public.songs where id = s.id;
  return json_build_object('medley_id', m.id, 'title', m.title, 'songs', to_jsonb(ids), 'contis', moved, 'rows', nrow);
end;
$_$;

--
-- Name: cue_ink_cleanup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cue_ink_cleanup() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'DELETE' or new.path is distinct from old.path or new.images is distinct from old.images then
    delete from public.ink_extra where target = 'q:' || old.id;
  end if;
  return null;
end;
$$;

--
-- Name: cue_sheets_touch(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cue_sheets_touch() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.updated_at := now();
  new.by_id := auth.uid();
  new.by_name := left((select name from public.members where id = auth.uid()), 30);
  if tg_op = 'UPDATE' and new.service_id <> old.service_id then raise exception '다른 예배로 옮길 수 없어요.'; end if;
  return new;
end;
$$;

--
-- Name: decide_practice(date, text, time without time zone, time without time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decide_practice(p_date date, p_decision text, p_sun_start time without time zone DEFAULT NULL::time without time zone, p_sun_end time without time zone DEFAULT NULL::time without time zone) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v public.practice_votes; tm public.team_meetings; s public.services; removed int := 0;
begin
  if not public.is_admin() then raise exception '리더십만 정할 수 있어요.'; end if;
  if not public.is_week_row(p_date) then raise exception '그 주 날짜(예배 전날)를 골라 주세요.'; end if;
  if p_decision not in ('confirm', 'revert', 'cancel', 'restore') then raise exception '알 수 없는 결정이에요.'; end if;
  insert into public.team_meetings (meeting_date) values (p_date) on conflict (meeting_date) do nothing;
  select * into tm from public.team_meetings where meeting_date = p_date for update;
  select * into v from public.practice_votes where meeting_date = p_date for update;

  if p_decision in ('confirm', 'revert') and v.meeting_date is null then raise exception '이 토요일엔 시간 변경 투표가 없어요.'; end if;

  if p_decision = 'confirm' then
    update public.practice_votes set state = 'confirmed', decided_at = now(), decided_by = auth.uid() where meeting_date = p_date;
    update public.team_meetings set practice_cancelled = false where id = tm.id;
  elsif p_decision = 'revert' then
    update public.team_meetings set practice_start = v.prev_start, practice_end = v.prev_end, practice_cancelled = false where id = tm.id;
    update public.practice_votes set state = 'reverted', decided_at = now(), decided_by = auth.uid() where meeting_date = p_date;
  elsif p_decision = 'cancel' then
    if p_sun_start is not null and (p_sun_end is null or p_sun_end <= p_sun_start) then raise exception '주일 끝나는 시간이 시작보다 늦어야 해요.'; end if;
    delete from public.attendance where meeting_id = tm.id and kind = 'practice';
    get diagnostics removed = row_count;
    update public.team_meetings set practice_cancelled = true where id = tm.id;
    if v.meeting_date is null then
      insert into public.practice_votes (meeting_date, prev_start, prev_end, new_start, new_end, state, decided_at, decided_by, created_by)
      values (p_date, tm.practice_start, tm.practice_end, tm.practice_start, tm.practice_end, 'cancelled', now(), auth.uid(), auth.uid());
    else
      update public.practice_votes set state = 'cancelled', decided_at = now(), decided_by = auth.uid() where meeting_date = p_date;
    end if;
    if p_sun_start is not null then
      select * into s from public.services where service_date = p_date + 1 and ministry_id is null limit 1;
      if s.id is null then
        insert into public.services (service_date, start_time, end_time) values (p_date + 1, p_sun_start, p_sun_end);
      else
        update public.services set start_time = p_sun_start, end_time = p_sun_end where id = s.id;
      end if;
    end if;
  else -- restore
    update public.team_meetings set practice_cancelled = false where id = tm.id;
    if v.meeting_date is not null and v.state = 'cancelled' then
      update public.practice_votes set state = case when v.poll_id is null then 'reverted' else 'confirmed' end, decided_at = now(), decided_by = auth.uid() where meeting_date = p_date;
    end if;
  end if;
  -- 결정하면 투표는 마감
  if v.poll_id is not null and p_decision <> 'restore' then
    update public.polls set closed_at = now() where id = v.poll_id and closed_at is null and deadline > now();
  end if;
  return json_build_object('date', p_date, 'decision', p_decision, 'removed', removed);
end;
$$;

--
-- Name: delete_medley(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_medley(p_id bigint) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_admin() then raise exception '메들리 지우기는 리더십만 할 수 있어요.'; end if;
  update public.sheet_versions set medley_id = null where medley_id = p_id;
  delete from public.medleys where id = p_id;
  return json_build_object('ok', true);
end;
$$;

--
-- Name: delete_sheet(bigint, uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_sheet(p_id bigint, p_service uuid DEFAULT NULL::uuid, p_dry boolean DEFAULT false) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v public.sheet_versions;
  uses json;
  n_notes int;
  n_ink int;
  who text;
  sls bigint[];
  other_path boolean;
  vers json;
begin
  select * into v from public.sheet_versions where id = p_id for update;
  if v.id is null then raise exception '악보를 찾을 수 없어요. 이미 지워졌을 수 있어요.'; end if;

  -- coalesce: 올린 사람(created_by)이 비어 있으면 비교가 NULL이 되어 막히지 않는 것을 막아요
  if not coalesce(
    public.is_admin()
    or v.created_by = auth.uid()
    or (v.added_for is not null and public.can_edit_conti(v.added_for))
    or exists (select 1 from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id
                where i.sheet_id = v.id and sl.service_id is not null and public.can_edit_conti(sl.service_id))
    or (p_service is not null and public.can_edit_conti(p_service) and exists (
          select 1 from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id
           where sl.service_id = p_service and (i.song_id = v.song_id or (v.medley_id is not null and i.medley_id = v.medley_id))))
  , false) then
    raise exception '리더십 · 올린 사람 · 그 예배 인도자나 밴드 마스터만 지울 수 있어요.';
  end if;

  -- 쓰인 콘티 (날짜 · 올라옴 여부)
  select coalesce(json_agg(json_build_object('date', x.service_date, 'published', x.status = 'published') order by x.service_date desc), '[]'::json)
    into uses
    from (select distinct sl.id, sl.service_date, sl.status from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id where i.sheet_id = v.id) x;
  select count(*) into n_notes from public.sheet_notes where key = 's:' || v.id;
  select count(*) into n_ink from public.sheet_ink where sheet_id = v.id;

  if p_dry then
    return json_build_object('id', v.id, 'name', v.name, 'kind', v.kind, 'uses', uses, 'notes', n_notes, 'ink', n_ink);
  end if;

  -- 쓰인 콘티에서 빼기 (그 곡은 악보 없이 · 쪽 범위도 비움)
  select coalesce(array_agg(distinct i.setlist_id), '{}') into sls from public.setlist_items i where i.sheet_id = v.id;
  update public.setlist_items set sheet_id = null, page_from = null, page_to = null where sheet_id = v.id;
  who := (select name from public.members where id = auth.uid());
  if array_length(sls, 1) > 0 then
    update public.setlists set
      version = version + case when status = 'published' then 1 else 0 end,
      notified_version = notified_version + case when status = 'published' then 1 else 0 end,   -- 악보만 바뀌면 알림 없음
      sheet_told = case when sheet_told is null then null else array(select unnest(sheet_told) except select song_id from public.setlist_items where setlist_id = setlists.id and sheet_id is null and page_from is null) end,
      sheet_changes = case when status = 'published' then jsonb_build_object('at', now(), 'by', who) else sheet_changes end,
      updated_at = now(), updated_by = auth.uid()
     where id = any (sls);
  end if;

  -- 콘티 쓰기 화면이 열려 있으면 이 버전으로 이어서 저장해요 (동시 수정 보호에 걸리지 않게)
  select coalesce(json_object_agg(sl.service_id, sl.version), '{}'::json) into vers
    from public.setlists sl where sl.id = any (sls) and sl.service_id is not null;

  delete from public.sheet_notes where key = 's:' || v.id;   -- 내 메모 (공유 필기 sheet_ink는 FK로 함께 지워져요)
  delete from public.sheet_versions where id = v.id;
  -- 필기본은 같은 파일을 'path#꼬리'로 같이 써요 → '#' 앞(파일)이 같으면 남겨요
  other_path := exists (select 1 from public.sheet_versions where split_part(path, '#', 1) = split_part(v.path, '#', 1));
  return json_build_object('deleted', true, 'uses', uses, 'notes', n_notes, 'ink', n_ink, 'versions', vers,
    'path', case when other_path then null else split_part(v.path, '#', 1) end);   -- 같은 PDF를 쓰는 악보(필기본 등)가 있으면 파일은 남겨요
end;
$$;

--
-- Name: demo_set_stage(uuid, text, text, timestamp with time zone, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.demo_set_stage(p_id uuid, p_stage text, p_reason text DEFAULT NULL::text, p_interview_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_place text DEFAULT NULL::text, p_changed_at timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform set_config('app.stage_change', 'on', true);
  update public.applications
     set stage = p_stage,
         closed_reason = case when p_stage = 'closed' then p_reason end,
         closed_from = case when p_stage = 'closed' then 'interview' end,
         interview_at = coalesce(p_interview_at, interview_at),
         interview_place = coalesce(p_place, interview_place)
   where id = p_id;
  perform set_config('app.stage_change', '', true);
  if p_changed_at is not null then
    update public.applications set stage_changed_at = p_changed_at where id = p_id;
  end if;
end;
$$;

--
-- Name: edit_sheet(bigint, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.edit_sheet(p_id bigint, p_name text, p_delete boolean DEFAULT false) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v public.sheet_versions;
begin
  select * into v from public.sheet_versions where id = p_id for update;
  if v.id is null then raise exception '악보를 찾을 수 없어요.'; end if;
  if not coalesce(public.is_admin() or v.created_by = auth.uid(), false) then raise exception '리더십이나 올린 사람만 고칠 수 있어요.'; end if;
  if p_delete then
    if exists (select 1 from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id where i.sheet_id = v.id and sl.status = 'published') then
      raise exception '올라온 콘티에 쓰인 악보라 지울 수 없어요. (기록에 남아요)';
    end if;
    delete from public.sheet_versions where id = v.id;
    return json_build_object('deleted', true, 'path', case when exists (select 1 from public.sheet_versions where split_part(path, '#', 1) = split_part(v.path, '#', 1)) then null else split_part(v.path, '#', 1) end);
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception '이름을 적어 주세요.'; end if;
  update public.sheet_versions set name = left(trim(p_name), 60) where id = v.id;
  return json_build_object('ok', true);
end;
$$;

--
-- Name: exit_reasons_ok(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.exit_reasons_ok(j jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $_$
  select j is null or (
    jsonb_typeof(j) = 'array' and jsonb_array_length(j) between 1 and 10
    and not exists (
      select 1 from jsonb_array_elements(j) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(e ->> 'code', '') !~ '^[a-z][a-z0-9_]{0,29}$'
          or length(trim(coalesce(e ->> 'label', ''))) not between 1 and 12
          or (e ? 'back' and jsonb_typeof(e -> 'back') <> 'null' and (jsonb_typeof(e -> 'back') <> 'number' or (e ->> 'back')::numeric not in (1, 2, 3, 4, 5, 6)))
          or (e ? 'away' and jsonb_typeof(e -> 'away') <> 'null' and length(trim(e ->> 'away')) not between 1 and 4)
          or (e ? 'away_label' and jsonb_typeof(e -> 'away_label') <> 'null' and length(trim(e ->> 'away_label')) not between 1 and 12))
    and jsonb_array_length(j) = (select count(distinct e ->> 'code') from jsonb_array_elements(j) e));
$_$;

--
-- Name: flow_default_ok(text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.flow_default_ok(p text[]) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $_$
  select p is null or (cardinality(p) between 1 and 30
    and not exists (select 1 from unnest(p) x where x !~ '^[a-z][a-z0-9_]{0,29}$')
    and (select count(distinct x) from unnest(p) x) = cardinality(p)
    and p @> array['conti']);
$_$;

--
-- Name: flow_ok(text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.flow_ok(p text[]) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $_$
  select p is null or (cardinality(p) <= 40
    and not exists (select 1 from unnest(p) x where x !~ '^([a-z][a-z0-9_]{0,29}|x:[0-9]{1,12})$')
    and (select count(distinct x) from unnest(p) x) = cardinality(p));
$_$;

--
-- Name: forecast_heirs_limit(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.forecast_heirs_limit() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if (select count(*) from public.forecast_heirs where role_title = new.role_title and member_id <> new.member_id) >= 2 then
    raise exception '승계 후보는 직책마다 2명까지예요.';
  end if;
  return new;
end;
$$;

--
-- Name: guests_validate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guests_validate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if cardinality(new.positions) = 0 then
    raise exception '객원 포지션을 하나 이상 골라 주세요.';
  end if;
  if exists (select 1 from unnest(new.positions) c where c not in (select code from public.positions)) then
    raise exception '알 수 없는 포지션이 있어요.';
  end if;
  return new;
end;
$$;

--
-- Name: has_communion(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_communion(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select cardinality(public.occasions_of(p_service)) > 0; $$;

--
-- Name: has_entrance(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_entrance(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select coalesce(s.entrance_on, s.ministry_id is not null) from public.services s where s.id = p_service), false);
$$;

--
-- Name: has_part(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_part(p_part text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select p_part = any (public.my_parts()); $$;

--
-- Name: history_bundle(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.history_bundle() RETURNS json
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else json_build_object(
    'songs', coalesce((select json_agg(json_build_object('id', s.id, 'title', s.title, 'main_key', s.main_key, 'memo', s.memo, 'bpm', s.team_bpm, 'meter', s.team_meter) order by s.id) from public.songs s), '[]'::json),
    'medleys', coalesce((select json_agg(json_build_object('id', m.id, 'title', m.title, 'songs', (select json_agg(x.song_id order by x.ord) from public.medley_songs x where x.medley_id = m.id)) order by m.id) from public.medleys m), '[]'::json),
    'setlists', coalesce((select json_agg(json_build_object(
        'd', sl.service_date, 'leaders', sl.leaders, 'note', coalesce(sl.note, ''), 'sid', sl.service_id,
        'e', case when sl.service_id is not null then public.can_edit_conti(sl.service_id) end,
        'es', case when sl.service_id is not null then public.can_edit_sheets(sl.service_id) end,
        'items', coalesce((select json_agg(json_build_array(i.ord, i.song_id, i.key, i.medley, i.refs, i.bpm, i.medley_id, i.join_prev) order by i.ord) from public.setlist_items i where i.setlist_id = sl.id), '[]'::json))
      order by sl.service_date)
      from public.setlists sl
     where sl.status = 'published'
       and sl.service_date <= (now() at time zone 'Asia/Seoul')::date
       and (sl.service_id is null or exists (select 1 from public.services s where s.id = sl.service_id and s.ministry_id is null))), '[]'::json),
    'lineup', public.lineup_rows(),
    'applied', coalesce((select json_agg(json_build_array(x.id, s.service_date, x.title, x.key, x.images, x.norm, s.id, mi.name) order by s.service_date, x.ord, x.id)
      from public.applied_songs x join public.services s on s.id = x.service_id left join public.ministries mi on mi.id = s.ministry_id
     where s.status = 'published' and s.service_date <= (now() at time zone 'Asia/Seoul')::date), '[]'::json)
  ) end;
$$;

--
-- Name: import_settings(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_settings(p jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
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
end $_$;

--
-- Name: ink_extra_cleanup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ink_extra_cleanup() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_table_name = 'applied_songs' then
    if tg_op = 'DELETE' or new.images is distinct from old.images then
      delete from public.ink_extra where target = 'a:' || old.id;
    end if;
  elsif tg_table_name = 'worship_proc' then
    if tg_op = 'DELETE' or new.path is distinct from old.path or new.images is distinct from old.images then
      delete from public.ink_extra where target = 'p:' || old.id;
    end if;
  elsif tg_table_name = 'service_extras' then
    if tg_op = 'DELETE' or new.path is distinct from old.path or new.images is distinct from old.images then
      delete from public.ink_extra where target = 'x:' || old.id;
    end if;
  end if;
  return null;
end;
$$;

--
-- Name: ink_put(uuid, text, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ink_put(p_service uuid, p_target text, p_ver text, p_ops jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  s public.services; t text := split_part(p_target, ':', 1); v text := split_part(p_target, ':', 2);
  maxp int := 40; ver text := null; a jsonb; st jsonb; pts int; c text; r public.ink_extra; who text; allall boolean;
  n_add int := 0; n_del int := 0; n_skip int := 0; ap public.applied_songs; w public.worship_proc; bs public.backup_songs; xe public.service_extras;
  ps public.part_sheets; q public.cue_sheets;
begin
  if p_target !~ '^(a:[0-9]{1,12}|p:[0-9]{1,12}|x:[0-9]{1,12}|t:[0-9]{1,12}|q:[0-9]{1,12}|b:[a-z0-9+]{1,8})$' then raise exception '고칠 악보를 찾을 수 없어요.'; end if;
  if t = 't' then
    select * into ps from public.part_sheets where id = v::bigint;
    if ps.id is null then raise exception '파트 악보를 찾을 수 없어요. 새로고침해 주세요.'; end if;
    if not (public.is_member() and public.has_part(ps.part)) then raise exception '이 파트 악보는 그 포지션 팀원과 리더십만 고칠 수 있어요.'; end if;
    maxp := ps.pages;
  elsif not public.can_ink_sheets(p_service) then
    raise exception '이 예배의 악보를 고칠 수 있는 사람이 아니에요. (그 예배 라인업 · 리더십)';
  end if;
  select * into s from public.services where id = p_service;
  if s.id is null then raise exception '예배를 찾을 수 없어요.'; end if;
  if t = 't' then
    null;
  elsif t = 'q' then
    select * into q from public.cue_sheets where id = v::bigint;
    if q.id is null or q.service_id <> p_service then raise exception '이 예배의 큐시트가 아니에요. 새로고침해 주세요.'; end if;
    maxp := coalesce(nullif(cardinality(q.images), 0), q.pages, 1);
  elsif t = 'a' then
    select * into ap from public.applied_songs where id = v::bigint;
    if ap.id is null or ap.service_id <> p_service then raise exception '이 예배의 적용찬양이 아니에요. 새로고침해 주세요.'; end if;
  elsif t = 'x' then
    select * into xe from public.service_extras where id = v::bigint;
    if xe.id is null or xe.service_id <> p_service then raise exception '이 예배의 특별순서가 아니에요. 새로고침해 주세요.'; end if;
    maxp := coalesce(nullif(cardinality(xe.images), 0), xe.pages, 1);
  elsif t = 'p' then
    select * into w from public.worship_proc where id = v::bigint;
    if w.id is null or w.removed or w.id <> (select x.id from public.worship_proc x where x.kind = w.kind and x.start_date <= s.service_date order by x.start_date desc, x.id desc limit 1) then
      raise exception '이 예배에 쓰는 예배 진행곡이 아니에요. 새로고침해 주세요.';
    end if;
    maxp := coalesce(nullif(cardinality(w.images), 0), case when w.path ~ '\.pdf$' then w.pages else 1 end, 1);
  else
    if p_service is distinct from public.backup_ctx_service() then raise exception '이번 백업찬양 예배가 아니에요. 새로고침해 주세요.'; end if;
    ver := coalesce(p_ver, '');
    if ver ~ '^[0-9]+$' then
      select x.* into bs from public.backup_songs x join public.backup_books b on b.id = x.book_id and b.active where x.book_id = ver::bigint and x.code = v and not x.hidden;
      maxp := coalesce(bs.pages, 1);
    elsif ver ~ '^c[0-9]+$' then
      select * into bs from public.backup_songs where id = substring(ver from 2)::bigint and book_id is null and code = v;
      maxp := coalesce(cardinality(bs.images), 1);
    end if;
    if bs.id is null then raise exception '지금 악보집에 없는 곡이에요. 새로고침해 주세요.'; end if;
  end if;
  allall := case when t = 't' then true else public.can_edit_conti(p_service) end;
  who := (select name from public.members where id = auth.uid());

  for a in select * from jsonb_array_elements(coalesce(p_ops -> 'add', '[]'::jsonb)) loop
    st := a -> 'stroke';
    if jsonb_typeof(st) <> 'object' or coalesce(st ->> 't', '') not in ('p', 'h', 't')
       or coalesce(st ->> 'c', '') !~ '^#[0-9A-Fa-f]{6}$' or jsonb_typeof(st -> 'p') <> 'array' then
      raise exception '필기를 읽지 못했어요.';
    end if;
    pts := jsonb_array_length(st -> 'p');
    if pts < 2 or pts > 6000 or pts % 2 = 1 then raise exception '필기를 읽지 못했어요.'; end if;
    if coalesce((a ->> 'page')::int, 0) < 1 or (a ->> 'page')::int > maxp then raise exception '쪽이 올바르지 않아요.'; end if;
    insert into public.ink_extra (target, ver, service_id, page, cid, stroke, author, author_name, valid_from)
    values (p_target, ver, p_service, (a ->> 'page')::int, a ->> 'cid',
            jsonb_build_object('t', st ->> 't', 'c', st ->> 'c', 'w', greatest(1, least(2000, coalesce((st ->> 'w')::numeric, 30)::int)), 'p', st -> 'p'),
            auth.uid(), left(who, 30), s.service_date)
    on conflict (cid) do nothing;
    if found then n_add := n_add + 1; end if;
  end loop;

  foreach c in array array(select jsonb_array_elements_text(coalesce(p_ops -> 'del', '[]'::jsonb))) loop
    select * into r from public.ink_extra where cid = c and target = p_target;
    if r.id is null or r.valid_from > s.service_date or (r.deleted_from is not null and r.deleted_from <= s.service_date) then continue; end if;
    if r.author is distinct from auth.uid() and not allall then n_skip := n_skip + 1; continue; end if;
    update public.ink_extra set deleted_from = s.service_date, deleted_at = now(), deleted_by = auth.uid() where id = r.id;
    n_del := n_del + 1;
  end loop;

  foreach c in array array(select jsonb_array_elements_text(coalesce(p_ops -> 'undel', '[]'::jsonb))) loop
    select * into r from public.ink_extra where cid = c and target = p_target;
    if r.id is null or r.deleted_from is null then continue; end if;
    if r.deleted_by is distinct from auth.uid() and not allall then continue; end if;
    update public.ink_extra set deleted_from = null, deleted_at = null, deleted_by = null where id = r.id;
    n_del := n_del + 1;
  end loop;

  if n_add + n_del > 0 and t in ('a', 'p', 'x', 'q') then
    update public.setlists set sheet_changes = jsonb_build_object('at', now(), 'by', who)
     where service_id = p_service and status = 'published';
  end if;
  return json_build_object('added', n_add, 'deleted', n_del, 'skipped', n_skip);
end;
$_$;

--
-- Name: interview_evaluations_validate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.interview_evaluations_validate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  k text; v text; sc jsonb; n numeric;
begin
  if jsonb_typeof(new.scores) <> 'object' then
    raise exception '평가 형식이 올바르지 않습니다.';
  end if;
  if new.stage_id is null then
    new.stage_id := coalesce(
      (select a.stage_id from public.applications a join public.posting_stages s on s.id = a.stage_id where a.id = new.application_id and s.kind = 'eval'),
      (select s.id from public.applications a join public.posting_stages s on s.posting_id = a.posting_id
        where a.id = new.application_id and s.kind = 'eval' order by s.sort_order limit 1));
  end if;
  if new.stage_id is null then raise exception '평가 단계를 찾을 수 없어요.'; end if;
  select config -> 'scale' into sc from public.posting_stages where id = new.stage_id and kind = 'eval';
  if sc is null then raise exception '평가 단계가 아니에요.'; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(new.scores) loop
    if not exists (select 1 from public.stage_eval_items where stage_id = new.stage_id and code = k) then
      raise exception '알 수 없는 평가 항목입니다: %', k;
    end if;
    if sc ->> 'type' = 'score' then
      begin n := v::numeric; exception when others then raise exception '점수는 숫자여야 해요.'; end;
      if n < (sc ->> 'min')::numeric or n > (sc ->> 'max')::numeric then
        raise exception '점수는 % ~ % 사이예요.', sc ->> 'min', sc ->> 'max';
      end if;
    elsif not exists (select 1 from jsonb_array_elements(sc -> 'grades') g where g ->> 'k' = v) then
      raise exception '척도에 없는 등급이에요: %', v;
    end if;
  end loop;
  new.updated_at := now();
  return new;
end;
$$;

--
-- Name: is_active_member(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_active_member() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.members
    where id = auth.uid() and is_active and status = 'active'
  );
$$;

--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.members
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

--
-- Name: is_band_member(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_band_member() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.members m
     where m.id = auth.uid() and m.is_active
       and (exists (select 1 from public.positions p where p.code = m.main_position and p.kind = 'band')
         or exists (select 1 from public.member_extra_positions e join public.positions p on p.code = e.position_code
                     where e.member_id = m.id and p.kind = 'band')));
$$;

--
-- Name: is_band_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_band_of(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.assignments a join public.positions p on p.code = a.position_code
     where a.service_id = p_service and a.member_id = auth.uid() and p.kind = 'band')
    or (public.serve_off() and public.is_band_member() and public.is_worship_service(p_service));
$$;

--
-- Name: is_member(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_member() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.members
    where id = auth.uid() and is_active
  );
$$;

--
-- Name: is_month_open(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_month_open(d date) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.availability_months
    where month = date_trunc('month', d)::date and is_open
  );
$$;

--
-- Name: is_month_open_for(date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_month_open_for(d date, k text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.availability_months
    where month = public.availability_month(d, k) and is_open
  );
$$;

--
-- Name: is_owner(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_owner() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.members
    where id = auth.uid() and is_owner and role = 'admin' and is_active
  );
$$;

--
-- Name: is_week_row(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_week_row(d date) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$ select extract(dow from d + 1)::int = public.worship_dow(); $$;

--
-- Name: is_worship_day(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_worship_day(d date) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$ select extract(dow from d)::int = public.worship_dow(); $$;

--
-- Name: is_worship_service(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_worship_service(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.services s where s.id = p_service and s.ministry_id is null);
$$;

--
-- Name: jnull(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.jnull(v jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    AS $$ select coalesce(v, 'null'::jsonb); $$;

--
-- Name: kst_today(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.kst_today() RETURNS date
    LANGUAGE sql STABLE
    AS $$ select (now() at time zone 'Asia/Seoul')::date; $$;

--
-- Name: lineup_cutover(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lineup_cutover() RETURNS date
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select lineup_cutover from public.team_settings where id = 1), date '2026-10-25');
$$;

--
-- Name: lineup_rows(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.lineup_rows() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(r.v order by r.d, r.p, r.s) from (
      select l.service_date d, l.position p, l.slot s, json_build_array(l.service_date, l.position, l.slot, l.person_name, l.is_guest, l.member_id) v
        from public.lineup_history l
       where l.service_date < public.lineup_cutover()
      union all
      select s.service_date, a.position_code, a.slot,
             json_build_array(s.service_date, a.position_code, a.slot, coalesce(m.name, g.name, a.former_name, ''), coalesce(a.is_guest, false), a.member_id)
        from public.services s
        join public.assignments a on a.service_id = s.id
        left join public.members m on m.id = a.member_id
        left join public.guests g on g.id = a.guest_id
       where s.ministry_id is null and s.status = 'published'
         and s.service_date >= public.lineup_cutover()
         and s.service_date <= (now() at time zone 'Asia/Seoul')::date
         and coalesce(m.name, g.name, a.former_name, '') <> ''
    ) r), '[]'::json) end;
$$;

--
-- Name: link_lineup_history(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.link_lineup_history() RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n int;
begin
  -- SQL Editor(로그인 없음) · 트리거 · 리더십만
  if auth.uid() is not null and not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  update public.lineup_history h
     set member_id = m.id
    from public.members m
   where h.member_id is null
     and not h.is_guest
     and m.name = trim(h.person_name)
     and (select count(*) from public.members x where x.name = m.name) = 1;
  get diagnostics n = row_count;
  return json_build_object(
    'linked', n,
    'linked_people', (select count(distinct member_id) from public.lineup_history where member_id is not null),
    'unlinked', coalesce((select json_agg(json_build_object('name', u.person_name, 'rows', u.c, 'last', u.last) order by u.last desc)
                            from (select person_name, count(*) c, max(service_date) last from public.lineup_history
                                   where member_id is null and not is_guest group by person_name) u), '[]'::json));
end;
$$;

--
-- Name: live_member_table(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.live_member_table(t text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$
  select t = any (array['availability_months', 'services', 'assignments', 'ministries', 'ministry_targets', 'ministry_practices', 'team_meetings', 'activity_days',
                        'setlists', 'setlist_items', 'applied_songs', 'applied_meta', 'service_extras', 'worship_proc', 'cue_sheets', 'occasions', 'proc_kinds',
                        'sheet_versions', 'part_sheets']);
$$;

--
-- Name: live_touch(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.live_touch() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into public.live_changes (tbl, actor, at) values (tg_table_name, auth.uid(), now())
  on conflict (tbl) do update set actor = excluded.actor, at = excluded.at;
  return null;
end $$;

--
-- Name: mark_notifications_read(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_notifications_read(p_ids bigint[] DEFAULT NULL::bigint[]) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  update public.notification_inbox
     set read_at = now()
   where member_id = auth.uid() and read_at is null
     and (p_ids is null or notification_id = any (p_ids));
$$;

--
-- Name: medley_list(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.medley_list() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(json_build_object('id', m.id, 'title', m.title, 'norm', m.norm, 'ref_yt', m.ref_yt, 'ref_start', m.ref_start, 'ref_end', m.ref_end, 'refs', m.refs,
        'team_sec', m.team_sec, 'memo', m.memo, 'from_song', m.from_song, 'created_at', m.created_at,
        'songs', coalesce((select json_agg(json_build_object('song_id', x.song_id, 'title', so.title, 'key', x.key, 'team_bpm', so.team_bpm, 'team_meter', so.team_meter) order by x.ord)
                            from public.medley_songs x join public.songs so on so.id = x.song_id where x.medley_id = m.id), '[]'::json),
        'used', (select count(distinct i.setlist_id) from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id where i.medley_id = m.id and sl.status = 'published'),
        'last', (select max(sl.service_date) from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id where i.medley_id = m.id and sl.status = 'published'),
        'sheets', (select count(*) from public.sheet_versions v where v.medley_id = m.id)) order by m.title)
      from public.medleys m), '[]'::json) end;
$$;

--
-- Name: medley_sheets(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.medley_sheets(p_ids bigint[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(json_build_object('id', v.id, 'song_id', v.song_id, 'medley_id', v.medley_id, 'kind', v.kind, 'name', v.name, 'key', v.key, 'pages', v.pages,
        'path', v.path, 'size_bytes', v.size_bytes, 'thumb', v.thumb, 'created_at', v.created_at, 'base_id', v.base_id,
        'by', (select name from public.members where id = v.created_by),
        'from_date', sl.service_date, 'from_leaders', sl.leaders,
        'ink', (select count(*) from public.sheet_ink k where k.sheet_id = v.id and k.deleted_from is null),
        'used', (select count(*) from public.setlist_items i join public.setlists x on x.id = i.setlist_id where i.sheet_id = v.id and x.status = 'published'))
      order by v.kind desc, v.created_at desc)
      from public.sheet_versions v left join public.setlists sl on sl.id = v.setlist_id
     where v.medley_id = any (p_ids)), '[]'::json) end;
$$;

--
-- Name: medleys_norm(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.medleys_norm() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.title := trim(new.title);
  new.norm := lower(regexp_replace(new.title, '\s', '', 'g'));
  new.updated_at := now();
  return new;
end;
$$;

--
-- Name: meeting_report_until(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.meeting_report_until(p_date date) RETURNS timestamp with time zone
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  select ((p_date + 1 + coalesce((select offset_days from public.activity_types where code = 'meeting'), -1)) + time '12:00') at time zone 'Asia/Seoul';
$$;

--
-- Name: members_copy_gender(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.members_copy_gender() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare a public.applications;
begin
  if new.application_id is not null then
    select * into a from public.applications where id = new.application_id;
    new.gender     := coalesce(new.gender, a.gender);
    new.cohort     := coalesce(new.cohort, a.cohort);
    new.birth_date := coalesce(new.birth_date, a.birth_date);
  end if;
  return new;
end;
$$;

--
-- Name: members_guard_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.members_guard_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  priv boolean := auth.uid() is null or coalesce(auth.role(), '') = 'service_role';
begin
  if not priv then
    if not public.is_admin() then
      if new.role is distinct from old.role
         or new.status is distinct from old.status
         or new.main_position is distinct from old.main_position
         or new.is_active is distinct from old.is_active
         or new.application_id is distinct from old.application_id
         or new.name is distinct from old.name
         or new.email is distinct from old.email
         or new.small_group is distinct from old.small_group
         or new.served_since is distinct from old.served_since
         or new.gender is distinct from old.gender
         or new.is_owner is distinct from old.is_owner
         or new.cohort is distinct from old.cohort
         or new.birth_date is distinct from old.birth_date
         or new.gift_join is distinct from old.gift_join
         or new.role_title is distinct from old.role_title
         or new.title_until is distinct from old.title_until then
        raise exception '이 항목은 관리자만 수정할 수 있습니다.';
      end if;
    end if;
    if new.is_owner is distinct from old.is_owner then
      raise exception '최상위 리더십은 설정 › 최상위 리더십 넘기기로만 바꿀 수 있어요.';
    end if;
    if new.role is distinct from old.role and not public.is_owner() then
      raise exception '리더십 지정·해제는 최상위 리더십만 할 수 있어요.';
    end if;
    if old.is_owner and auth.uid() <> old.id
       and (new.is_active is distinct from old.is_active
         or new.role is distinct from old.role
         or new.email is distinct from old.email
         or new.must_change_password is distinct from old.must_change_password) then
      raise exception '최상위 리더십 계정은 본인만 바꿀 수 있어요.';
    end if;
  end if;
  if new.is_owner and (new.role <> 'admin' or not new.is_active) then
    raise exception '최상위 리더십은 활동 중인 리더십이어야 해요. 먼저 다른 사람에게 넘겨 주세요.';
  end if;
  return new;
end;
$$;

--
-- Name: members_link_history(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.members_link_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update public.lineup_history h
     set member_id = m.id
    from public.members m
   where h.member_id is null and not h.is_guest and m.name = trim(h.person_name)
     and (select count(*) from public.members x where x.name = m.name) = 1;
  return null;
end;
$$;

--
-- Name: members_observer_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.members_observer_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  priv boolean := auth.uid() is null or coalesce(auth.role(), '') = 'service_role';
  was boolean := tg_op = 'UPDATE' and old.status in ('mc', 'pastor');
  now_obs boolean := new.status in ('mc', 'pastor');
begin
  if tg_op = 'UPDATE' and (was or now_obs) and new.status is distinct from old.status and not priv and not public.is_owner() then
    raise exception '예배MC · 교역자 지정과 해제는 최상위 리더십만 할 수 있어요.';
  end if;
  if now_obs then
    new.role := 'admin';
    new.role_title := null;
    new.title_until := null;
  end if;
  return new;
end;
$$;

--
-- Name: members_title_until_reset(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.members_title_until_reset() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.role_title is distinct from old.role_title and new.title_until is not distinct from old.title_until then
    new.title_until := null;
  end if;
  if new.role_title is null then new.title_until := null; end if;
  return new;
end;
$$;

--
-- Name: meter_ok(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.meter_ok(p text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$ select p in ('4/4', '3/4', '6/8', '1/4'); $$;

--
-- Name: metro_now(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.metro_now() RETURNS bigint
    LANGUAGE sql
    AS $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint; $$;

--
-- Name: metro_set(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.metro_set(p_service uuid, p jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare M public.metro_live; on_ boolean := coalesce((p ->> 'on')::boolean, true); b int := nullif(p ->> 'bpm', '')::int;
        mt text := coalesce(nullif(p ->> 'meter', ''), '4/4'); nowms bigint := public.metro_now(); keep boolean;
begin
  if not public.can_control_metro(p_service) then raise exception '메트로놈 함께 맞추기는 그 예배에 메트로놈 권한이 있는 포지션 · 밴드 마스터만 켜고 끌 수 있어요.'; end if;
  if on_ then
    if b is null or b < 20 or b > 320 then raise exception 'BPM이 있는 곡에서 켜 주세요.'; end if;
    if not public.meter_ok(mt) then raise exception '박자를 읽지 못했어요.'; end if;
  end if;
  select * into M from public.metro_live where service_id = p_service for update;
  keep := M.service_id is not null and M.on_ and on_ and M.bpm = b and M.meter = mt and M.updated_at > now() - interval '3 hours';
  insert into public.metro_live as x (service_id, on_, bpm, meter, t0, ord, title, by_id, by_name, seq, updated_at)
  values (p_service, on_, case when on_ then b else M.bpm end, case when on_ then mt else M.meter end,
          case when keep then M.t0 when on_ then nowms + 700 else M.t0 end,
          case when on_ then nullif(p ->> 'ord', '')::int else M.ord end, case when on_ then left(p ->> 'title', 80) else M.title end,
          auth.uid(), left((select name from public.members where id = auth.uid()), 30), 1, now())
  on conflict (service_id) do update set on_ = excluded.on_, bpm = excluded.bpm, meter = excluded.meter, t0 = excluded.t0, ord = excluded.ord,
     title = excluded.title, by_id = excluded.by_id, by_name = excluded.by_name, seq = x.seq + 1, updated_at = now()
  returning * into M;
  return json_build_object('on', M.on_, 'bpm', M.bpm, 'meter', M.meter, 't0', M.t0, 'ord', M.ord, 'title', M.title, 'by_id', M.by_id, 'by_name', M.by_name,
                           'seq', M.seq, 'updated_at', M.updated_at, 'now', public.metro_now());
end;
$$;

--
-- Name: ministry_poll_open_for_me(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ministry_poll_open_for_me(p_ministry uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.ministries mi
     where mi.id = p_ministry and mi.poll_open
       and public.ministry_targeted(mi.id)
       and exists (select 1 from public.ministry_availability a join public.services s on s.id = a.service_id
                    where s.ministry_id = mi.id and a.member_id = auth.uid() and a.available)
  );
$$;

--
-- Name: ministry_service_open(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ministry_service_open(p_service uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.services s join public.ministries mi on mi.id = s.ministry_id
     where s.id = p_service
       and public.ministry_targeted(mi.id)
       and ((mi.response_mode = 'monthly' and public.is_month_open_for(s.service_date, 'sunday'))
         or (mi.response_mode = 'separate' and mi.response_open))
  );
$$;

--
-- Name: ministry_targeted(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ministry_targeted(p_ministry uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_active_member() and exists (
    select 1 from public.ministries mi
     where mi.id = p_ministry
       and (mi.target_mode = 'all'
            or exists (select 1 from public.ministry_targets t where t.ministry_id = mi.id and t.member_id = auth.uid()))
  );
$$;

--
-- Name: move_eval_stage(uuid, uuid, timestamp with time zone, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.move_eval_stage(p_id uuid, p_stage_id uuid, p_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_place text DEFAULT NULL::text, p_result text DEFAULT NULL::text, p_condition text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare a public.applications; s public.posting_stages;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있습니다.'; end if;
  select * into a from public.applications where id = p_id for update;
  if a.id is null then raise exception '지원서를 찾을 수 없습니다.'; end if;
  if a.stage <> 'interview' then raise exception '평가 단계에 있는 지원자만 옮길 수 있어요.'; end if;
  select * into s from public.posting_stages where id = p_stage_id;
  if s.id is null or s.kind <> 'eval' or s.posting_id is distinct from a.posting_id or s.hidden_at is not null then
    raise exception '이 공고의 평가 단계가 아니에요.';
  end if;
  if p_result is not null and p_result !~ '^[a-z0-9_]{1,40}$' then raise exception '결과가 맞지 않아요.'; end if;
  update public.applications
     set stage_id = s.id, interview_at = p_at, interview_place = nullif(btrim(coalesce(p_place, '')), ''), stage_changed_at = now(),
         interview_result = coalesce(p_result, interview_result),
         interview_condition = case when p_result is null then interview_condition else nullif(btrim(coalesce(p_condition, '')), '') end
   where id = a.id;
end; $_$;

--
-- Name: my_parts(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_parts() RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case
    when not public.is_member() then '{}'::text[]
    when public.is_admin() then array(select code from public.positions order by sort_order)
    else array(select x from (select main_position as x from public.members where id = auth.uid()
                              union select position_code from public.member_extra_positions where member_id = auth.uid()) q
               where x is not null order by x) end;
$$;

--
-- Name: my_trainee_plan(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_trainee_plan() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select jsonb_build_object(
      'weeks', s.config -> 'weeks', 'week_start', s.config -> 'week_start', 'service_row', s.config -> 'service_row',
      'items', coalesce((select jsonb_agg(jsonb_build_object('week', i -> 'week', 'title', i -> 'title', 'desc', i -> 'desc', 'plan', i -> 'plan'))
                           from jsonb_array_elements(case when jsonb_typeof(s.config -> 'items') = 'array' then s.config -> 'items' else '[]'::jsonb end) i), '[]'::jsonb))
    from public.applications a
    join public.posting_stages s on s.posting_id = a.posting_id and s.kind = 'trainee'
   where a.user_id = auth.uid() and a.stage = 'trainee'
   order by (s.hidden_at is null) desc, s.sort_order limit 1;
$$;

--
-- Name: my_trainee_postpones(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_trainee_postpones() RETURNS TABLE(from_week integer, weeks integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.from_week, p.weeks
    from public.trainee_postpones p
    join public.applications a on a.id = p.application_id
   where a.user_id = auth.uid()
   order by p.from_week, p.id;
$$;

--
-- Name: occ_map_ok(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.occ_map_ok(j jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $_$
  select j is null or (jsonb_typeof(j) = 'object'
    and not exists (select 1 from jsonb_each(j) e where e.key !~ '^[a-z][a-z0-9_]{0,29}$' or jsonb_typeof(e.value) <> 'boolean'));
$_$;

--
-- Name: occasions_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.occasions_of(p_service uuid) RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select array_agg(o.code order by o.sort_order, o.code)
    from public.services s join public.occasions o on o.active
   where s.id = p_service and s.ministry_id is null
     and coalesce((s.occasions ->> o.code)::boolean, public.rule_hits(o.rule, s.service_date))), '{}');
$$;

--
-- Name: occasions_on(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.occasions_on(p_date date) RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with d as (select (coalesce(p_date, current_date) + ((7 + public.worship_dow() - extract(dow from coalesce(p_date, current_date))::int) % 7))::date as sun),
       s as (select x.* from public.services x, d where x.service_date = d.sun and x.ministry_id is null limit 1)
  select coalesce((select array_agg(o.code order by o.sort_order, o.code) from public.occasions o, d
                    where o.active and coalesce(((select occasions from s) ->> o.code)::boolean, public.rule_hits(o.rule, d.sun))), '{}');
$$;

--
-- Name: ops_secret_list(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ops_secret_list() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_owner() then null else coalesce((
    select json_agg(json_build_object('name', name, 'value', value, 'note', note, 'updated_at', updated_at,
                                      'by', (select m.name from public.members m where m.id = updated_by)) order by name)
      from public.ops_secrets), '[]'::json) end;
$$;

--
-- Name: ops_secret_set(text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ops_secret_set(p_name text, p_value text, p_note text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_owner() then raise exception '최상위 리더십만 할 수 있어요.'; end if;
  if nullif(trim(coalesce(p_value, '')), '') is null then
    delete from public.ops_secrets where name = p_name;
    return json_build_object('deleted', true);
  end if;
  insert into public.ops_secrets (name, value, note, updated_by) values (upper(trim(p_name)), trim(p_value), nullif(trim(p_note), ''), auth.uid())
  on conflict (name) do update set value = excluded.value, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  return json_build_object('ok', true);
end;
$$;

--
-- Name: part_sheets_cleanup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.part_sheets_cleanup() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from public.ink_extra where target = 't:' || old.id;
  return null;
end;
$$;

--
-- Name: part_sheets_fill(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.part_sheets_fill() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.name := trim(new.name);
  new.key := nullif(trim(coalesce(new.key, '')), '');
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.by_name := left((select name from public.members where id = auth.uid()), 30);
    new.created_at := now();
  else
    new.created_by := old.created_by; new.by_name := old.by_name; new.created_at := old.created_at;
    new.song_id := old.song_id; new.proc_id := old.proc_id; new.extra_id := old.extra_id;
    new.path := old.path; new.part := old.part;
  end if;
  return new;
end;
$$;

--
-- Name: paths_ok(text[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.paths_ok(p_paths text[], p_prefix text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $_$
  select coalesce(cardinality(p_paths), 0) between 1 and 12
     and not exists (select 1 from unnest(p_paths) x where x !~ ('^' || p_prefix || '[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'));
$_$;

--
-- Name: pledge_new(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pledge_new(p_body text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v text := btrim(coalesce(p_body, ''));
  nid uuid;
begin
  if not exists (select 1 from public.members where id = auth.uid() and is_active and status = 'active') then
    raise exception '정식 팀원만 다짐을 쓸 수 있어요.';
  end if;
  if char_length(v) not between 1 and 500 then raise exception '다짐은 1~500자로 적어 주세요.'; end if;
  perform set_config('pledge.sys', '1', true);
  update public.pledges set ended_at = now() where member_id = auth.uid() and ended_at is null;
  insert into public.pledges (member_id, body) values (auth.uid(), v) returning id into nid;
  perform set_config('pledge.sys', '', true);
  return nid;
end;
$$;

--
-- Name: pledge_talks_author(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pledge_talks_author() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op = 'INSERT' then new.author_id := coalesce(auth.uid(), new.author_id); new.created_at := now();
  else new.author_id := old.author_id; new.created_at := old.created_at; new.member_id := old.member_id; end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

--
-- Name: pledges_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pledges_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if coalesce(current_setting('pledge.sys', true), '') <> '1' and auth.uid() is not null then
    if new.id <> old.id or new.member_id <> old.member_id or new.created_at <> old.created_at or new.ended_at is distinct from old.ended_at then
      raise exception '다짐은 내용만 고칠 수 있어요.';
    end if;
  end if;
  new.body := btrim(new.body);
  new.updated_at := now();
  return new;
end;
$$;

--
-- Name: plus_song_candidates(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.plus_song_candidates() RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_admin() then null else coalesce((
    select json_agg(json_build_object('id', s.id, 'title', s.title, 'main_key', s.main_key, 'team_sec', s.team_sec,
        'used', (select count(*) from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id where i.song_id = s.id and sl.status = 'published'),
        'last', (select max(sl.service_date) from public.setlist_items i join public.setlists sl on sl.id = i.setlist_id where i.song_id = s.id and sl.status = 'published'),
        'sheets', (select count(*) from public.sheet_versions v where v.song_id = s.id),
        'refs', (select count(*) from public.song_refs r where r.song_id = s.id),
        'medley', (select json_build_object('id', m.id, 'title', m.title) from public.medleys m where m.norm = s.norm),
        'parts', (select json_agg(json_build_object('title', p.t,
                     'match', (select json_build_object('id', x.id, 'title', x.title) from public.songs x where x.norm = lower(regexp_replace(p.t, '\s', '', 'g')) and x.id <> s.id)) order by p.o)
                    from (select trim(v) t, o from unnest(regexp_split_to_array(s.title, '\s*\+\s*')) with ordinality u(v, o) where trim(v) <> '') p)
      ) order by s.title)
      from public.songs s where s.title ~ '\+'), '[]'::json) end;
$$;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: polls; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.polls (
    id bigint NOT NULL,
    notification_id bigint,
    question text NOT NULL,
    multi boolean DEFAULT false NOT NULL,
    anonymous boolean DEFAULT false NOT NULL,
    deadline timestamp with time zone NOT NULL,
    closed_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    results_hidden boolean DEFAULT false NOT NULL,
    CONSTRAINT polls_question_check CHECK (((length(TRIM(BOTH FROM question)) >= 1) AND (length(TRIM(BOTH FROM question)) <= 80)))
);

--
-- Name: poll_ends_at(public.polls); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.poll_ends_at(p public.polls) RETURNS timestamp with time zone
    LANGUAGE sql IMMUTABLE
    AS $$ select least(p.deadline, coalesce(p.closed_at, p.deadline)); $$;

--
-- Name: poll_targeted(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.poll_targeted(p_notification bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.is_member() and exists (
    select 1 from public.notification_inbox i
     where i.notification_id = p_notification and i.member_id = auth.uid());
$$;

--
-- Name: poll_view(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.poll_view(p_poll bigint) RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  p public.polls;
  adm boolean := public.is_admin();
  mine boolean;
  ended boolean;
  show boolean;
begin
  select * into p from public.polls where id = p_poll;
  if p.id is null or p.notification_id is null then return null; end if;
  mine := public.poll_targeted(p.notification_id);
  if not adm and not mine then return null; end if;
  ended := now() >= public.poll_ends_at(p);
  show := adm or (ended and not p.results_hidden);
  return json_build_object(
    'id', p.id, 'notification_id', p.notification_id, 'question', p.question,
    'multi', p.multi, 'anonymous', p.anonymous, 'deadline', p.deadline, 'closed_at', p.closed_at,
    'ends_at', public.poll_ends_at(p), 'ended', ended, 'show_results', show, 'eligible', mine,
    'hidden', p.results_hidden,
    'created_at', p.created_at, 'created_by', p.created_by,
    'targets', (select count(*) from public.notification_inbox i where i.notification_id = p.notification_id),
    'voters', case when adm or not p.results_hidden then (select count(distinct v.member_id) from public.poll_votes v where v.poll_id = p.id) end,
    'my', coalesce((select json_agg(v.option_id order by v.option_id) from public.poll_votes v where v.poll_id = p.id and v.member_id = auth.uid()), '[]'::json),
    'options', coalesce((select json_agg(json_build_object(
        'id', o.id, 'label', o.label,
        'count', case when show then (select count(*) from public.poll_votes v where v.option_id = o.id) end,
        'names', case when show and not p.anonymous then
                   (select coalesce(json_agg(m.name order by m.name), '[]'::json)
                      from public.poll_votes v join public.members m on m.id = v.member_id where v.option_id = o.id) end
      ) order by o.sort_order, o.id) from public.poll_options o where o.poll_id = p.id), '[]'::json),
    'pending', case when adm then coalesce((select json_agg(i.member_id) from public.notification_inbox i
        join public.members m on m.id = i.member_id and m.is_active
       where i.notification_id = p.notification_id
         and not exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.member_id = i.member_id)), '[]'::json) end
  );
end;
$$;

--
-- Name: poll_views(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.poll_views(p_ids bigint[] DEFAULT NULL::bigint[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(json_agg(v order by pid desc), '[]'::json)
    from (select p.id pid, public.poll_view(p.id) v
            from public.polls p
           where p.notification_id is not null
             and (case when p_ids is null then p.created_at > now() - interval '60 days' else p.id = any (p_ids) end)
           order by p.id desc limit 60) t
   where v is not null;
$$;

--
-- Name: postings_sync_recruiting(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.postings_sync_recruiting() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update public.positions p set is_recruiting = exists (
    select 1 from public.postings x where x.status = 'open' and p.code = any(x.positions));
  return null;
end; $$;

--
-- Name: practice_answer_open(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.practice_answer_open(p_practice uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.ministry_practices pr
     where pr.id = p_practice
       and exists (select 1 from public.services s where s.ministry_id = pr.ministry_id and public.ministry_service_open(s.id))
  );
$$;

--
-- Name: practice_attendance_validate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.practice_attendance_validate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  new.reason := nullif(trim(new.reason), '');
  if new.status = 'absent' then
    if new.reason_tag is null and new.reason is null then
      raise exception '결석 사유를 적어 주세요.';
    end if;
  else
    new.reason_tag := null;
    new.reason := null;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

--
-- Name: practice_vote_board(date[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.practice_vote_board(p_dates date[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_admin() then null else coalesce((
    select json_agg(json_build_object(
      'date', v.meeting_date, 'state', v.state, 'poll_id', v.poll_id,
      'prev_start', v.prev_start, 'prev_end', v.prev_end, 'new_start', v.new_start, 'new_end', v.new_end,
      'decided_at', v.decided_at, 'created_at', v.created_at,
      'deadline', p.deadline, 'ended', p.id is not null and now() >= public.poll_ends_at(p),
      'yes', coalesce((select json_agg(pv.member_id) from public.poll_votes pv join public.poll_options o on o.id = pv.option_id
                        where pv.poll_id = p.id and o.sort_order = 0), '[]'::json),
      'no', coalesce((select json_agg(pv.member_id) from public.poll_votes pv join public.poll_options o on o.id = pv.option_id
                        where pv.poll_id = p.id and o.sort_order = 1), '[]'::json),
      'targets', coalesce((select json_agg(i.member_id) from public.notification_inbox i where i.notification_id = p.notification_id), '[]'::json),
      'pending', coalesce((select json_agg(i.member_id) from public.notification_inbox i
                        where i.notification_id = p.notification_id
                          and not exists (select 1 from public.poll_votes pv where pv.poll_id = p.id and pv.member_id = i.member_id)), '[]'::json)
    ) order by v.meeting_date)
    from public.practice_votes v left join public.polls p on p.id = v.poll_id
    where v.meeting_date = any (p_dates)), '[]'::json) end;
$$;

--
-- Name: pray(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pray() RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  w date := public.prayer_week(now());
  last timestamptz;
  ok boolean := false;
begin
  if not public.is_member() then raise exception '로그인한 팀원만 누를 수 있어요.'; end if;
  select max(tapped_at) into last from public.prayer_taps where week_of = w and member_id = auth.uid();
  if last is null or last <= now() - interval '1 hour' then
    insert into public.prayer_taps (week_of, member_id) values (w, auth.uid());
    last := now(); ok := true;
  end if;
  return json_build_object('ok', ok, 'week_of', w,
    'total', (select count(*) from public.prayer_taps where week_of = w),
    'next_at', last + interval '1 hour');
end;
$$;

--
-- Name: prayer_rows(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prayer_rows(p_from date DEFAULT NULL::date) RETURNS TABLE(id bigint, member_id uuid, author_id uuid, body text, urgent boolean, week_of date, created_at timestamp with time zone, updated_at timestamp with time zone, hidden_at timestamp with time zone, hidden_by uuid, anon boolean, mine boolean, share boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with v as (select auth.uid() as me, public.is_admin() as adm, public.is_member() as mem)
  select p.id,
         case when not p.anon or v.adm or p.author_id = v.me or p.member_id = v.me then p.member_id end,
         case when not p.anon or v.adm or p.author_id = v.me or p.member_id = v.me then p.author_id end,
         p.body, p.urgent, p.week_of, p.created_at, p.updated_at, p.hidden_at,
         case when v.adm then p.hidden_by end, p.anon,
         (p.author_id = v.me or p.member_id = v.me), p.share
    from public.prayers p, v
   where v.mem and (p_from is null or p.week_of >= p_from) and (p.hidden_at is null or v.adm)
   order by p.created_at;
$$;

--
-- Name: prayer_share(bigint, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prayer_share(p_id bigint, p_share boolean) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare r public.prayers;
begin
  select * into r from public.prayers where id = p_id;
  if r.id is null or not public.is_member() then raise exception '기도제목을 찾을 수 없어요.'; end if;
  if not (r.author_id = auth.uid() or r.member_id = auth.uid() or public.is_admin()) then
    raise exception '중보기도방 공유는 올린 사람 · 그 기도제목의 주인 · 리더십만 바꿀 수 있어요.';
  end if;
  update public.prayers set share = coalesce(p_share, false) where id = p_id;
  return coalesce(p_share, false);
end;
$$;

--
-- Name: prayer_status(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prayer_status(p_from date DEFAULT NULL::date) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else json_build_object(
    'week_of', public.prayer_week(now()),
    'weeks', coalesce((select json_agg(json_build_object('week_of', week_of, 'total', n) order by week_of desc)
                         from (select week_of, count(*) n from public.prayer_taps
                                where week_of >= coalesce(p_from, public.prayer_week(now()) - 56) group by week_of) t), '[]'::json),
    'next_at', (select max(tapped_at) + interval '1 hour' from public.prayer_taps
                 where week_of = public.prayer_week(now()) and member_id = auth.uid())
  ) end;
$$;

--
-- Name: prayer_week(timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prayer_week(ts timestamp with time zone DEFAULT now()) RETURNS date
    LANGUAGE sql STABLE
    AS $$
  select (ts at time zone 'Asia/Seoul')::date
       - ((extract(dow from (ts at time zone 'Asia/Seoul')::date)::int - (public.worship_dow() + 6) % 7 + 7) % 7);
$$;

--
-- Name: prayers_before_write(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prayers_before_write() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.body := trim(new.body);
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.members where id = new.member_id and is_active) then
      raise exception '활동 중인 팀원의 기도제목만 올릴 수 있어요.';
    end if;
    new.week_of := public.prayer_week(now());
    new.created_at := now();
    new.hidden_at := null;
    new.hidden_by := null;
    if auth.uid() is not null then new.author_id := auth.uid(); end if;
  else
    if new.member_id is distinct from old.member_id or new.author_id is distinct from old.author_id
       or new.week_of is distinct from old.week_of or new.created_at is distinct from old.created_at then
      raise exception '기도제목의 사람·주간은 바꿀 수 없어요. 지우고 다시 올려 주세요.';
    end if;
    if new.anon is distinct from old.anon then
      raise exception '익명 여부는 바꿀 수 없어요. 지우고 다시 올려 주세요.';
    end if;
    if new.hidden_at is distinct from old.hidden_at then
      if auth.uid() is not null and not public.is_admin() then
        raise exception '기도제목 숨기기는 리더십만 할 수 있어요.';
      end if;
      new.hidden_by := case when new.hidden_at is null then null else coalesce(auth.uid(), new.hidden_by) end;
      return new;   -- 숨기기·복원은 내용 수정 시간을 바꾸지 않음
    end if;
    if new.body is not distinct from old.body and new.urgent is not distinct from old.urgent then
      return new;   -- 056: 공유만 바꿈 → 수정 시간 그대로
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

--
-- Name: proc_kinds_occ_gone(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proc_kinds_occ_gone() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.rule = 'occasion' and new.occasion is null then new.active := false; new.rule := 'always'; end if;
  return new;
end $$;

--
-- Name: proc_list(date, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proc_list(p_date date, p_communion boolean) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select public.proc_list_occ(p_date, case when coalesce(p_communion, false) then (select array_agg(code) from public.occasions where active) else '{}' end);
$$;

--
-- Name: proc_list_occ(date, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proc_list_occ(p_date date, p_occ text[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(json_build_object('id', w.id, 'kind', w.kind, 'title', w.title, 'key', w.key, 'path', w.path, 'pages', w.pages,
                                      'images', w.images, 'start_date', w.start_date, 'bpm', w.bpm, 'meter', w.meter)
                    order by k.sort_order, k.code)
      from (select distinct on (kind) * from public.worship_proc where start_date <= coalesce(p_date, current_date)
             order by kind, start_date desc, id desc) w
      join public.proc_kinds k on k.code = w.kind
     where not w.removed and k.active and (k.rule <> 'occasion' or k.occasion = any (coalesce(p_occ, '{}')))), '[]'::json) end;
$$;

--
-- Name: proc_on(date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.proc_on(p_date date) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select public.proc_list_occ(p_date, public.occasions_on(p_date)); $$;

--
-- Name: purge_closed_applications(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purge_closed_applications() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n int;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있습니다.'; end if;
  delete from public.applications a
   where a.stage = 'closed'
     and a.closed_reason in ('not_selected', 'hold', 'reapply')
     and a.user_id is null
     and a.stage_changed_at < now() - interval '3 months';
  get diagnostics n = row_count;
  return n;
end;
$$;

--
-- Name: purgeable_applications(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purgeable_applications() RETURNS TABLE(id uuid, name text, closed_reason text, closed_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select a.id, a.name, a.closed_reason, a.stage_changed_at
    from public.applications a
   where public.is_admin()
     and a.stage = 'closed'
     and a.closed_reason in ('not_selected', 'hold', 'reapply')
     and a.user_id is null
     and a.stage_changed_at < now() - interval '3 months'
   order by a.stage_changed_at;
$$;

--
-- Name: reason_tag_list(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reason_tag_list() RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select reason_tags from public.team_settings where id = 1),
                  array['직장', '학업·시험', '가족 일정', '건강', '여행', '다른 섬김']);
$$;

--
-- Name: remove_push_subscription(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remove_push_subscription(p_endpoint text) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  delete from public.push_subscriptions where endpoint = p_endpoint and member_id = auth.uid();
$$;

--
-- Name: report_meeting_absence(date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.report_meeting_absence(p_date date, p_tag text, p_reason text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  tm public.team_meetings;
  cur public.attendance;
  txt text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.is_member() then raise exception '로그인한 팀원만 알릴 수 있어요.'; end if;
  select * into tm from public.team_meetings where meeting_date = p_date;
  if tm.id is null or tm.meeting_status <> 'yes' then raise exception '팀모임이 있는 날만 미리 알릴 수 있어요.'; end if;
  if now() >= public.meeting_report_until(p_date) then
    raise exception '미리 알리기는 팀모임 날 낮 12시까지예요. 리더에게 직접 알려 주세요.';
  end if;
  if p_tag is not null and p_tag not in (select unnest(public.reason_tag_list())) then
    raise exception '알 수 없는 사유예요.';
  end if;
  if p_tag is null and txt is null then raise exception '불참 사유를 골라 주거나 적어 주세요.'; end if;
  if length(txt) > 200 then raise exception '사유는 200자까지예요.'; end if;
  select * into cur from public.attendance where meeting_id = tm.id and member_id = auth.uid() and kind = 'meeting';
  if cur.meeting_id is not null and cur.self_reported_at is null then
    raise exception '리더가 이미 출석을 기록했어요. 리더에게 직접 알려 주세요.';
  end if;
  insert into public.attendance (meeting_id, member_id, kind, status, reason_tag, reason, self_reported_at)
  values (tm.id, auth.uid(), 'meeting', 'absent', p_tag, txt, now())
  on conflict (meeting_id, member_id, kind) do update
    set status = 'absent', reason_tag = excluded.reason_tag, reason = excluded.reason, self_reported_at = now();
  return json_build_object('ok', true, 'meeting_date', p_date, 'reason_tag', p_tag, 'reason', txt);
end;
$$;

--
-- Name: reset_team_data(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reset_team_data() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from public.forecast_heirs where true;
  delete from public.forecast_exits where true;

  delete from public.practice_votes where true;
  delete from public.poll_votes where true;
  delete from public.poll_options where true;
  delete from public.polls where true;

  delete from public.notification_inbox where true;
  delete from public.notifications where true;
  delete from public.notify_sent where true;

  delete from public.prayer_taps where true;
  delete from public.prayers where true;

  delete from public.setlists where source = 'platform';
  delete from public.sheet_versions where true;
  delete from public.ink_extra where true;
  update public.backup_live set active = false, candidates = '{}', now_ref = null, next_ref = null, leader_id = null, seq = seq + 1,
         service_id = null, pub_candidates = '{}', confirmed_at = null, confirmed_by = null, pub_changes = null where id = 1;

  delete from public.practice_attendance where true;
  delete from public.practice_answers where true;
  delete from public.ministry_poll where true;
  delete from public.ministry_availability where true;
  delete from public.ministry_practices where true;
  delete from public.ministry_targets where true;
  delete from public.assignments where true;
  delete from public.services where true;          -- 적용찬양 · 적용찬양 알림 · 메트로놈도 함께
  delete from public.ministries where true;
  delete from public.guests where true;

  delete from public.availability where true;
  delete from public.availability_notes where true;
  delete from public.availability_months where true;
  delete from public.attendance where true;
  delete from public.team_meetings where true;

  delete from public.applications a
   where a.user_id is null
      or not exists (select 1 from public.members m where m.id = a.user_id);
  delete from public.alumni where true;

  delete from public.audit_log where true;
  insert into public.audit_log (tbl, op, label) values ('reset', 'DELETE', '초기화');
end;
$$;

--
-- Name: restore_audit(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restore_audit(p_id bigint) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  a public.audit_log;
  cond text; cur jsonb; k text; moved text[] := '{}'; cols text; nr jsonb;
begin
  if not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  select * into a from public.audit_log where id = p_id for update;
  if a.id is null then raise exception '기록을 찾을 수 없어요.'; end if;
  if a.restored_at is not null then raise exception '이미 되돌린 기록이에요.'; end if;
  if not public.audit_undo_ok(a.tbl, a.op, a.changed) then
    raise exception '%', case a.op when 'INSERT' then '새로 넣은 이 기록은 되돌릴 수 없어요. 그 화면에서 직접 지워 주세요.'
                                    when 'DELETE' then '이 종류는 되살릴 수 없어요.' else '이 기록은 되돌릴 수 없어요.' end;
  end if;
  select string_agg(format('%I::text = %L', x, a.row_key ->> x), ' and ') into cond from jsonb_object_keys(a.row_key) x;
  if cond is null then raise exception '이 기록은 되살릴 수 없어요.'; end if;

  if a.op = 'DELETE' then
    execute format('select to_jsonb(t) from public.%I t where %s', a.tbl, cond) into cur;
    if cur is not null then raise exception '같은 자리에 이미 다른 기록이 있어요.'; end if;
    begin
      execute format('insert into public.%I overriding system value select * from jsonb_populate_record(null::public.%I, $1)', a.tbl, a.tbl) using a.old_row;
    exception
      when foreign_key_violation then raise exception '연결된 일정이나 사람이 지금은 없어서 되살릴 수 없어요.';
      when unique_violation then raise exception '같은 자리에 이미 다른 기록이 있어요.';
    end;
  elsif a.op = 'INSERT' then
    -- 4.6.4 넣은 것 빼기: 넣은 뒤 안 바뀌었을 때만 (시각 · 고친 사람 칸은 보지 않음)
    execute format('select to_jsonb(t) from public.%I t where %s for update', a.tbl, cond) into cur;
    if cur is null then raise exception '그 기록이 지금은 없어요.'; end if;
    nr := a.new_row - array['updated_at', 'created_at', 'updated_by'];
    for k in select jsonb_object_keys(nr) loop
      if (cur -> k) is distinct from (nr -> k) then moved := moved || k; end if;
    end loop;
    if cardinality(moved) > 0 then raise exception '넣은 뒤에 또 바뀌어서 뺄 수 없어요 (%).', array_to_string(moved, ', '); end if;
    begin
      execute format('delete from public.%I where %s', a.tbl, cond);
    exception
      when foreign_key_violation then raise exception '이미 다른 곳에서 쓰고 있어서 뺄 수 없어요.';
    end;
  else
    execute format('select to_jsonb(t) from public.%I t where %s for update', a.tbl, cond) into cur;
    if cur is null then raise exception '그 기록이 지금은 없어요.'; end if;
    foreach k in array a.changed loop
      if (cur -> k) is distinct from (a.new_row -> k) then moved := moved || k; end if;
    end loop;
    if cardinality(moved) > 0 then
      raise exception '그 뒤에 또 바뀐 칸이 있어서 되돌릴 수 없어요 (%).', array_to_string(moved, ', ');
    end if;
    select string_agg(format('%I', x), ', ') into cols from unnest(a.changed) x;
    execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %s',
                   a.tbl, cols, cols, a.tbl, cond) using (cur || a.old_row);
  end if;
  update public.audit_log set restored_at = now(), restored_by = auth.uid() where id = a.id;
  return json_build_object('ok', true, 'tbl', a.tbl, 'op', a.op);
end;
$_$;

--
-- Name: rule_hits(jsonb, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rule_hits(r jsonb, d date) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$
  select case r ->> 'type'
    when 'weekly' then true
    when 'every' then mod(d - (r ->> 'from')::date, 7) = 0
                      and mod(mod((d - (r ->> 'from')::date) / 7, (r ->> 'n')::int) + (r ->> 'n')::int, (r ->> 'n')::int) = 0
    when 'monthly' then
      (r -> 'months' is null or jsonb_typeof(r -> 'months') = 'null' or (r -> 'months') @> to_jsonb(extract(month from d)::int))
      and ((r -> 'weeks') @> to_jsonb(((extract(day from d)::int - 1) / 7) + 1)
           or ((r -> 'weeks') @> '-1'::jsonb and extract(month from d + 7) <> extract(month from d)))
    when 'dates' then (r -> 'dates') @> to_jsonb(d::text)
    else false end;
$$;

--
-- Name: rule_ok(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rule_ok(r jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $_$
  select r is not null and jsonb_typeof(r) = 'object' and case r ->> 'type'
    when 'weekly' then true
    when 'every' then jsonb_typeof(r -> 'n') = 'number' and (r ->> 'n')::numeric in (1, 2, 3, 4, 5, 6, 7, 8)
                      and coalesce(r ->> 'from', '') ~ '^\d{4}-\d{2}-\d{2}$'
    when 'monthly' then jsonb_typeof(r -> 'weeks') = 'array' and jsonb_array_length(r -> 'weeks') between 1 and 6
                      and not exists (select 1 from jsonb_array_elements(r -> 'weeks') w where jsonb_typeof(w) <> 'number' or w::text not in ('1', '2', '3', '4', '5', '-1'))
                      and (r -> 'months' is null or jsonb_typeof(r -> 'months') = 'null' or (jsonb_typeof(r -> 'months') = 'array' and jsonb_array_length(r -> 'months') between 1 and 12
                           and not exists (select 1 from jsonb_array_elements(r -> 'months') m where jsonb_typeof(m) <> 'number' or (m::text)::int not between 1 and 12)))
    when 'dates' then jsonb_typeof(r -> 'dates') = 'array' and jsonb_array_length(r -> 'dates') between 1 and 60
                      and not exists (select 1 from jsonb_array_elements_text(r -> 'dates') d where d !~ '^\d{4}-\d{2}-\d{2}$')
    else false end;
$_$;

--
-- Name: save_fields(text, jsonb, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_fields(p_table text, p_key jsonb, p_before jsonb, p_after jsonb) RETURNS json
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $_$
declare
  allowed text[]; keys text[]; lbl jsonb;
  cond text; cur jsonb; k text; b jsonb; a jsonb; c jsonb;
  cols text[] := '{}'; bad jsonb := '[]'::jsonb; rowdata jsonb;
begin
  if not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  if p_table = 'applications' then
    allowed := array['admin_memo']; keys := array['id']; lbl := '{"admin_memo":"관리자 메모"}';
  elsif p_table = 'trainee_weeks' then
    allowed := array['leader_id', 'sat_attended', 'sun_attended', 'note']; keys := array['application_id', 'week'];
    lbl := '{"leader_id":"나눔 리더","sat_attended":"토 연습","sun_attended":"주일 참관","note":"주간 기록"}';
  else
    raise exception '저장할 수 없는 항목이에요.';
  end if;
  if exists (select 1 from unnest(keys) x where p_key ->> x is null) then raise exception '대상이 지정되지 않았어요.'; end if;
  select string_agg(format('%I::text = %L', x, p_key ->> x), ' and ') into cond from unnest(keys) x;
  execute format('select to_jsonb(t) from public.%I t where %s for update', p_table, cond) into cur;
  if cur is null and p_table <> 'trainee_weeks' then raise exception '대상을 찾을 수 없어요.'; end if;

  foreach k in array allowed loop
    if not (p_after ? k) then continue; end if;
    b := jnull(p_before -> k); a := jnull(p_after -> k); c := jnull(cur -> k);
    if a is distinct from b then
      if c is distinct from b and c is distinct from a then
        bad := bad || jsonb_build_object('field', k, 'label', lbl ->> k, 'now', c);
      elsif c is distinct from a then
        cols := cols || k;
      end if;
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then
    raise exception using errcode = 'PT409',
      message = '다른 리더가 먼저 고친 칸이 있어요: ' || (select string_agg(x ->> 'label', ', ') from jsonb_array_elements(bad) x),
      detail = bad::text;
  end if;
  if cardinality(cols) = 0 then return json_build_object('ok', true, 'changed', cols); end if;

  rowdata := p_after;
  if p_table = 'trainee_weeks' then
    rowdata := rowdata || jsonb_build_object('updated_by', auth.uid());
    cols := cols || 'updated_by'::text;
  end if;
  if cur is null then
    execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', p_table,
                   array_to_string(array(select format('%I', x) from unnest(keys || cols) x), ', '),
                   array_to_string(array(select format('%I', x) from unnest(keys || cols) x), ', '), p_table)
      using rowdata || p_key;
  else
    execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %s', p_table,
                   array_to_string(array(select format('%I', x) from unnest(cols) x), ', '),
                   array_to_string(array(select format('%I', x) from unnest(cols) x), ', '), p_table, cond)
      using rowdata;
  end if;
  return json_build_object('ok', true, 'changed', cols);
end;
$_$;

--
-- Name: save_medley(bigint, jsonb, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_medley(p_id bigint, p_data jsonb, p_service uuid DEFAULT NULL::uuid) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m public.medleys; s jsonb; k int := 0; t text := trim(coalesce(p_data ->> 'title', '')); n int; sv public.sheet_versions; first_song bigint;
begin
  if not public.can_add_song() then raise exception '메들리는 리더십 · 인도자 · 밴드 마스터만 만들 수 있어요.'; end if;
  if p_id is not null and not public.is_admin() then
    select * into m from public.medleys where id = p_id;
    if m.created_by is distinct from auth.uid() then raise exception '메들리 고치기는 리더십이나 만든 사람만 할 수 있어요.'; end if;
  end if;
  n := jsonb_array_length(coalesce(p_data -> 'songs', '[]'::jsonb));
  if n < 2 or n > 8 then raise exception '메들리에는 곡을 2~8곡 넣어 주세요.'; end if;
  if t = '' then
    select string_agg(so.title, ' + ' order by x.o) into t
      from jsonb_array_elements(p_data -> 'songs') with ordinality x(v, o) join public.songs so on so.id = (x.v ->> 'song_id')::bigint;
  end if;
  if length(t) > 120 then raise exception '메들리 이름은 120자까지예요.'; end if;
  if exists (select 1 from public.medleys where norm = lower(regexp_replace(t, '\s', '', 'g')) and id is distinct from p_id) then
    raise exception '같은 이름의 메들리가 이미 있어요 (%).', t;
  end if;
  if p_id is null then
    insert into public.medleys (title, norm) values (t, '') returning * into m;
  else
    select * into m from public.medleys where id = p_id for update;
    if m.id is null then raise exception '메들리를 찾을 수 없어요.'; end if;
  end if;
  update public.medleys set title = t,
    ref_yt = case when p_data ? 'ref_yt' then nullif(p_data ->> 'ref_yt', '') else ref_yt end,
    ref_start = case when p_data ? 'ref_start' then nullif(p_data ->> 'ref_start', '')::int else ref_start end,
    ref_end = case when p_data ? 'ref_end' then nullif(p_data ->> 'ref_end', '')::int else ref_end end,
    team_sec = case when p_data ? 'team_sec' then nullif(p_data ->> 'team_sec', '')::int else team_sec end,
    memo = case when p_data ? 'memo' then nullif(trim(p_data ->> 'memo'), '') else memo end
   where id = m.id returning * into m;
  delete from public.medley_songs where medley_id = m.id;
  for s in select * from jsonb_array_elements(p_data -> 'songs') loop
    k := k + 1;
    if not exists (select 1 from public.songs where id = (s ->> 'song_id')::bigint) then raise exception '곡을 찾을 수 없어요 (%번째).', k; end if;
    insert into public.medley_songs (medley_id, ord, song_id, key) values (m.id, k, (s ->> 'song_id')::bigint, nullif(trim(s ->> 'key'), ''));
  end loop;
  first_song := (p_data -> 'songs' -> 0 ->> 'song_id')::bigint;
  -- 합친 악보: 이 콘티에서 첫 곡에 새로 저장한 악보만 메들리 악보로 옮김 (다른 콘티에서 쓰던 그 곡 악보는 그대로)
  if nullif(p_data ->> 'sheet_id', '') is not null then
    select * into sv from public.sheet_versions where id = (p_data ->> 'sheet_id')::bigint;
    if sv.id is not null and sv.medley_id is null and sv.song_id = first_song
       and (public.is_admin() or (p_service is not null and sv.setlist_id = (select id from public.setlists where service_id = p_service))) then
      update public.sheet_versions set medley_id = m.id where id = sv.id;
    end if;
  end if;
  return json_build_object('id', m.id, 'title', m.title, 'team_sec', m.team_sec);
end;
$$;

--
-- Name: save_member(uuid, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_member(p_id uuid, p_before jsonb, p_after jsonb) RETURNS json
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $_$
declare
  m public.members;
  cur jsonb;
  k text; b jsonb; a jsonb; c jsonb;
  cols text[] := '{}';
  bad jsonb := '[]'::jsonb;
  prof text[] := array['name', 'phone', 'small_group', 'served_since', 'main_position', 'gender', 'cohort', 'birth_date', 'gift_join', 'role_title'];
  lbl jsonb := '{"name":"이름","phone":"연락처","small_group":"순모임","served_since":"함께한 날","main_position":"주 포지션","gender":"성별","cohort":"기수","birth_date":"생년월일","gift_join":"생일선물 정산","role_title":"리더십 직책"}';
  bx text[]; ax text[]; cx text[];
  sk text[]; skill_set jsonb := '{}'; note_set boolean := false;
  newmain text;
begin
  if not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  select * into m from public.members where id = p_id for update;
  if m.id is null then raise exception '멤버를 찾을 수 없어요.'; end if;
  cur := to_jsonb(m);

  -- 1) 기본 정보
  foreach k in array prof loop
    if not (p_after ? k) then continue; end if;
    b := jnull(p_before -> k); a := jnull(p_after -> k); c := jnull(cur -> k);
    if a is distinct from b then
      if c is distinct from b and c is distinct from a then
        bad := bad || jsonb_build_object('field', k, 'label', lbl ->> k, 'now', c);
      elsif c is distinct from a then
        cols := cols || k;
      end if;
    end if;
  end loop;

  -- 2) 숙련도: 포지션마다
  if p_after ? 'skills' then
    select array_agg(distinct x) into sk from (
      select jsonb_object_keys(coalesce(p_before -> 'skills', '{}'::jsonb)) x
      union select jsonb_object_keys(p_after -> 'skills')) t;
    foreach k in array coalesce(sk, '{}') loop
      b := jnull(p_before -> 'skills' -> k); a := jnull(p_after -> 'skills' -> k);
      if a is distinct from b then
        select jnull(to_jsonb(level)) into c from public.member_skills where member_id = p_id and position_code = k;
        c := jnull(c);
        if c is distinct from b and c is distinct from a then
          bad := bad || jsonb_build_object('field', 'skill:' || k, 'label', '숙련도 · ' || coalesce((select name from public.positions where code = k), k), 'now', c);
        elsif c is distinct from a then
          skill_set := skill_set || jsonb_build_object(k, a);
        end if;
      end if;
    end loop;
  end if;

  -- 3) 리더십 메모
  if p_after ? 'note' then
    b := jnull(p_before -> 'note'); a := jnull(p_after -> 'note');
    if a is distinct from b then
      select to_jsonb(note) into c from public.member_notes where member_id = p_id;
      c := jnull(c);
      if c is distinct from b and c is distinct from a then
        bad := bad || jsonb_build_object('field', 'note', 'label', '리더십 메모', 'now', c);
      elsif c is distinct from a then
        note_set := true;
      end if;
    end if;
  end if;

  if jsonb_array_length(bad) > 0 then
    raise exception using errcode = 'PT409',
      message = '다른 리더가 먼저 고친 칸이 있어요: ' || (select string_agg(x ->> 'label', ', ') from jsonb_array_elements(bad) x),
      detail = bad::text;
  end if;

  -- 저장: 기본 정보 (직책은 다른 사람이 맡고 있으면 그 사람 것을 비우고 옮김 — 한 번에)
  if 'role_title' = any (cols) and jnull(p_after -> 'role_title') <> 'null'::jsonb then
    update public.members set role_title = null where role_title = p_after ->> 'role_title' and id <> p_id;
  end if;
  if cardinality(cols) > 0 then
    execute format('update public.members set (%s) = (select %s from jsonb_populate_record(null::public.members, $1)) where id = $2',
                   array_to_string(array(select format('%I', x) from unnest(cols) x), ', '),
                   array_to_string(array(select format('%I', x) from unnest(cols) x), ', '))
      using p_after, p_id;
  end if;
  select main_position into newmain from public.members where id = p_id;

  -- 추가 포지션: 내가 더한 것만 더하고 뺀 것만 뺌 (그 사이 다른 리더가 바꾼 것은 그대로)
  if p_after ? 'extras' then
    bx := array(select jsonb_array_elements_text(coalesce(p_before -> 'extras', '[]'::jsonb)));
    ax := array(select jsonb_array_elements_text(p_after -> 'extras'));
    insert into public.member_extra_positions (member_id, position_code)
      select p_id, x from unnest(ax) x where x <> all (bx) and x is distinct from newmain
      on conflict do nothing;
    delete from public.member_extra_positions
     where member_id = p_id and position_code = any (array(select unnest(bx) except select unnest(ax)));
  end if;
  delete from public.member_extra_positions where member_id = p_id and position_code = newmain;

  -- 숙련도
  for k, a in select * from jsonb_each(skill_set) loop
    if a = 'null'::jsonb then
      delete from public.member_skills where member_id = p_id and position_code = k;
    else
      insert into public.member_skills (member_id, position_code, level) values (p_id, k, (a #>> '{}')::smallint)
        on conflict (member_id, position_code) do update set level = excluded.level, updated_at = now();
    end if;
  end loop;

  -- 메모
  if note_set then
    if jnull(p_after -> 'note') = 'null'::jsonb or trim(p_after ->> 'note') = '' then
      delete from public.member_notes where member_id = p_id;
    else
      insert into public.member_notes (member_id, note, updated_by) values (p_id, p_after ->> 'note', auth.uid())
        on conflict (member_id) do update set note = excluded.note, updated_by = excluded.updated_by;
    end if;
  end if;

  return json_build_object('ok', true, 'changed', cols, 'skills', skill_set, 'note', note_set);
end;
$_$;

--
-- Name: save_push_subscription(text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_member() then raise exception '로그인한 팀원만 알림을 켤 수 있어요.'; end if;
  insert into public.push_subscriptions (endpoint, member_id, p256dh, auth, user_agent)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update
    set member_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;

--
-- Name: save_setlist(uuid, jsonb, boolean, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_setlist(p_service uuid, p_data jsonb, p_publish boolean, p_base integer DEFAULT NULL::integer) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  s public.services; sl public.setlists;
  it jsonb; i int := 0; sid bigint; ns jsonb; rr jsonb;
  names text[]; was_pub boolean; old_items jsonb; new_items jsonb;
  ch text[] := '{}'; keys bigint[] := '{}'; o jsonb; nw jsonb; t text; old_common bigint[]; new_common bigint[];
  n_items int; bp int; mt text; arr jsonb; jp boolean; nxt boolean; mid bigint; head boolean; grp boolean;
begin
  if not public.can_edit_conti(p_service) then raise exception '이 예배의 콘티를 고칠 수 있는 사람이 아니에요. (인도자 · 밴드 마스터 · 리더십)'; end if;
  select * into s from public.services where id = p_service;
  if s.id is null then raise exception '예배를 찾을 수 없어요.'; end if;
  arr := coalesce(p_data -> 'items', '[]'::jsonb);
  n_items := jsonb_array_length(arr);
  if n_items > 30 then raise exception '곡은 30곡까지 넣을 수 있어요.'; end if;
  if p_publish and n_items = 0 then raise exception '곡을 하나 이상 넣어 주세요.'; end if;

  select * into sl from public.setlists where service_id = p_service for update;
  if sl.id is not null and p_base is not null and sl.version <> p_base then
    raise exception using errcode = 'PT409', message = '다른 사람이 먼저 이 콘티를 고쳤어요. 새로 불러온 뒤 다시 고쳐 주세요.',
      detail = json_build_object('version', sl.version, 'by', (select name from public.members where id = sl.updated_by))::text;
  end if;
  names := array(select coalesce(m.name, g.name, a.former_name) from public.assignments a
                   left join public.members m on m.id = a.member_id left join public.guests g on g.id = a.guest_id
                  where a.service_id = p_service and a.position_code = 'leader' order by a.slot);
  if sl.id is null then
    insert into public.setlists (service_date, service_id, leaders, source, status, version)
    values (s.service_date, s.id, names, 'platform', 'draft', 0) returning * into sl;
  end if;
  was_pub := sl.status = 'published';
  select coalesce(jsonb_agg(jsonb_build_object('song_id', i.song_id, 'title', so.title, 'key', i.key, 'sheet_id', i.sheet_id, 'page_from', i.page_from,
           'page_to', i.page_to, 'medley', i.medley, 'refs', i.refs, 'duration_sec', i.duration_sec, 'duration_src', i.duration_src, 'memo', i.memo,
           'bpm', i.bpm, 'meter', i.meter, 'diff_key', i.diff_key, 'join_prev', i.join_prev, 'medley_id', i.medley_id) order by i.ord), '[]'::jsonb)
    into old_items from public.setlist_items i join public.songs so on so.id = i.song_id where i.setlist_id = sl.id;
  if was_pub and p_publish then
    insert into public.setlist_versions (setlist_id, version, snapshot, saved_by)
    values (sl.id, sl.version, jsonb_build_object('items', old_items, 'pages', sl.pages, 'target_sec', sl.target_sec, 'published_at', sl.published_at, 'updated_at', sl.updated_at), auth.uid())
    on conflict do nothing;
  end if;

  delete from public.setlist_items where setlist_id = sl.id;
  for it in select * from jsonb_array_elements(arr) loop
    i := i + 1;
    if not exists (select 1 from public.songs where id = (it ->> 'song_id')::bigint) then raise exception '곡을 찾을 수 없어요 (%번째).', i; end if;
    jp := i > 1 and coalesce((it ->> 'join_prev')::boolean, false);
    nxt := i < n_items and coalesce((arr -> i ->> 'join_prev')::boolean, false);
    head := not jp and nxt; grp := jp or nxt;
    mid := nullif(it ->> 'medley_id', '')::bigint;
    if mid is not null and (not grp or not exists (select 1 from public.medleys where id = mid)) then mid := null; end if;
    sid := nullif(it ->> 'sheet_id', '')::bigint;
    ns := it -> 'new_sheet';
    if ns is not null and jsonb_typeof(ns) = 'object' then
      if coalesce(ns ->> 'path', '') !~ ('^sheets/' || (it ->> 'song_id') || '/[0-9a-f-]{36}\.pdf$') then raise exception '악보 파일 경로가 올바르지 않아요.'; end if;
      insert into public.sheet_versions (song_id, kind, name, key, pages, path, size_bytes, thumb, created_by, setlist_id, medley_id)
      values ((it ->> 'song_id')::bigint, 'sheet', left(coalesce(nullif(trim(ns ->> 'name'), ''), '악보'), 60), nullif(trim(it ->> 'key'), ''),
              (ns ->> 'pages')::int, ns ->> 'path', nullif(ns ->> 'size', '')::int, ns ->> 'thumb', auth.uid(), sl.id, case when head then mid end)
      on conflict (path) do update set name = excluded.name
      returning id into sid;
    end if;
    bp := nullif(it ->> 'bpm', '')::int;
    if bp is not null and (bp < 20 or bp > 320) then raise exception 'BPM은 20~320 사이로 적어 주세요 (%번째).', i; end if;
    mt := nullif(it ->> 'meter', '');
    if mt is not null and not public.meter_ok(mt) then mt := null; end if;
    insert into public.setlist_items (setlist_id, ord, song_id, key, medley, refs, duration_sec, duration_src, memo, sheet_id, page_from, page_to, bpm, meter,
                                      diff_key, join_prev, medley_id)
    values (sl.id, i, (it ->> 'song_id')::bigint, nullif(trim(it ->> 'key'), ''), grp,
            case when jsonb_typeof(it -> 'refs') = 'array' then it -> 'refs' else '[]'::jsonb end,
            case when jp then 0 else nullif(it ->> 'duration_sec', '')::int end, case when jp then 'medley' else nullif(it ->> 'duration_src', '') end,
            nullif(trim(it ->> 'memo'), ''),
            sid, nullif(it ->> 'page_from', '')::int, nullif(it ->> 'page_to', '')::int, bp, case when bp is null and mt is null then null else coalesce(mt, '4/4') end,
            coalesce((it ->> 'diff_key')::boolean, false), jp, mid);
    -- 직접 고친 곡 시간 = 다음부터 팀 기준 (묶음이 아니면 곡, 메들리 첫 곡이면 메들리)
    if it ->> 'duration_src' = 'manual' and nullif(it ->> 'duration_sec', '') is not null and not jp then
      if not grp then
        update public.songs set team_sec = (it ->> 'duration_sec')::int where id = (it ->> 'song_id')::bigint and team_sec is distinct from (it ->> 'duration_sec')::int;
      elsif head and mid is not null then
        update public.medleys set team_sec = (it ->> 'duration_sec')::int where id = mid and team_sec is distinct from (it ->> 'duration_sec')::int;
      end if;
    end if;
    -- 025: 적은 BPM · 박자 = 다음부터 팀 기준 (곡마다)
    if bp is not null then
      update public.songs set team_bpm = bp, team_meter = coalesce(mt, '4/4')
       where id = (it ->> 'song_id')::bigint and (team_bpm is distinct from bp or team_meter is distinct from coalesce(mt, '4/4'));
    end if;
    -- 레퍼런스 구간 (다음부터 자동 적용): 묶음이 아니면 곡, 메들리 첫 곡이면 메들리
    rr := it -> 'ref_range';
    if rr is not null and jsonb_typeof(rr) = 'object' and coalesce(rr ->> 'yt', '') ~ '^[A-Za-z0-9_-]{11}$' and not jp then
      if not grp then
        insert into public.song_refs (song_id, youtube_id, start_sec, end_sec)
        values ((it ->> 'song_id')::bigint, rr ->> 'yt', coalesce(nullif(rr ->> 'start', '')::int, 0), nullif(rr ->> 'end', '')::int)
        on conflict (song_id, youtube_id) do update set start_sec = excluded.start_sec, end_sec = excluded.end_sec, updated_at = now();
      elsif head and mid is not null then
        update public.medleys set ref_yt = rr ->> 'yt', ref_start = coalesce(nullif(rr ->> 'start', '')::int, 0), ref_end = nullif(rr ->> 'end', '')::int where id = mid;
      end if;
    end if;
  end loop;

  -- 다시 올리면 바뀐 것 정리
  if was_pub and p_publish then
    select coalesce(jsonb_agg(jsonb_build_object('song_id', i.song_id, 'title', so.title, 'key', i.key, 'sheet_id', i.sheet_id, 'page_from', i.page_from, 'page_to', i.page_to, 'memo', i.memo,
             'bpm', i.bpm, 'meter', i.meter, 'diff_key', i.diff_key, 'join_prev', i.join_prev) order by i.ord), '[]'::jsonb)
      into new_items from public.setlist_items i join public.songs so on so.id = i.song_id where i.setlist_id = sl.id;
    for nw in select * from jsonb_array_elements(new_items) loop
      select x into o from jsonb_array_elements(old_items) x where x ->> 'song_id' = nw ->> 'song_id' limit 1;
      if o is null then ch := ch || ('곡 추가: ' || (nw ->> 'title'));
      elsif coalesce(o ->> 'key', '') <> coalesce(nw ->> 'key', '') then
        ch := ch || format('%s 키 %s → %s', nw ->> 'title', coalesce(nullif(o ->> 'key', ''), '?'), coalesce(nullif(nw ->> 'key', ''), '?'));
        keys := keys || (nw ->> 'song_id')::bigint;
      end if;
    end loop;
    for o in select * from jsonb_array_elements(old_items) loop
      if not exists (select 1 from jsonb_array_elements(new_items) x where x ->> 'song_id' = o ->> 'song_id') then ch := ch || ('곡 빠짐: ' || (o ->> 'title')); end if;
    end loop;
    old_common := array(select (x ->> 'song_id')::bigint from jsonb_array_elements(old_items) with ordinality t(x, n)
                         where exists (select 1 from jsonb_array_elements(new_items) y where y ->> 'song_id' = x ->> 'song_id') order by n);
    new_common := array(select (x ->> 'song_id')::bigint from jsonb_array_elements(new_items) with ordinality t(x, n)
                         where exists (select 1 from jsonb_array_elements(old_items) y where y ->> 'song_id' = x ->> 'song_id') order by n);
    if old_common <> new_common then ch := ch || '순서 변경'::text; end if;
    if exists (select 1 from jsonb_array_elements(new_items) x join jsonb_array_elements(old_items) y on y ->> 'song_id' = x ->> 'song_id'
                where coalesce((x ->> 'join_prev')::boolean, false) <> coalesce((y ->> 'join_prev')::boolean, false)) then ch := ch || '메들리 변경'::text; end if;
    if coalesce(sl.pages, 0) <> coalesce((p_data ->> 'pages')::int, 0)
       or exists (select 1 from jsonb_array_elements(new_items) x join jsonb_array_elements(old_items) y on y ->> 'song_id' = x ->> 'song_id'
                   where coalesce(x ->> 'sheet_id', '') <> coalesce(y ->> 'sheet_id', '')
                      or coalesce(x ->> 'page_from', '') <> coalesce(y ->> 'page_from', '')) then
      ch := ch || '악보 PDF 교체'::text;
    end if;
    if cardinality(ch) = 0 then
      if exists (select 1 from jsonb_array_elements(new_items) x join jsonb_array_elements(old_items) y on y ->> 'song_id' = x ->> 'song_id'
                  where coalesce(x ->> 'memo', '') <> coalesce(y ->> 'memo', '')) then ch := ch || '메모 수정'::text;
      elsif exists (select 1 from jsonb_array_elements(new_items) x join jsonb_array_elements(old_items) y on y ->> 'song_id' = x ->> 'song_id'
                  where coalesce((x ->> 'diff_key')::boolean, false) <> coalesce((y ->> 'diff_key')::boolean, false)) then ch := ch || '음원과 키 다름 표시'::text;
      elsif exists (select 1 from jsonb_array_elements(new_items) x join jsonb_array_elements(old_items) y on y ->> 'song_id' = x ->> 'song_id'
                  where coalesce(x ->> 'bpm', '') <> coalesce(y ->> 'bpm', '') or coalesce(x ->> 'meter', '') <> coalesce(y ->> 'meter', '')) then ch := ch || 'BPM 수정'::text;
      else ch := ch || '내용 수정'::text; end if;
    end if;
  end if;

  update public.setlists set
    status = case when p_publish then 'published' else status end,
    version = version + 1,
    published_at = case when p_publish then coalesce(published_at, now()) else published_at end,
    updated_at = now(), updated_by = auth.uid(),
    target_sec = case when p_data ? 'target_sec' then nullif(p_data ->> 'target_sec', '')::int else target_sec end,
    pages = nullif(p_data ->> 'pages', '')::int,
    leaders = case when cardinality(names) > 0 then names else leaders end,
    changes = case when was_pub and p_publish then jsonb_build_object('text', to_jsonb(ch), 'key_songs', to_jsonb(keys), 'at', now()) else changes end
  where id = sl.id
  returning * into sl;
  return json_build_object('id', sl.id, 'version', sl.version, 'status', sl.status, 'changes', sl.changes, 'republished', was_pub and p_publish,
                           'past', s.service_date < (now() at time zone 'Asia/Seoul')::date);
end;
$_$;

--
-- Name: save_setlist_sheets(uuid, jsonb, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_setlist_sheets(p_service uuid, p_data jsonb, p_base integer) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  sl public.setlists; it jsonb; i int := 0; sid bigint; ns jsonb; cur bigint[]; got bigint[]; who text; row_ public.setlist_items; hd boolean;
begin
  if not public.can_edit_sheets(p_service) then raise exception '이 예배의 악보를 고칠 수 있는 사람이 아니에요. (그 예배 밴드 · 인도자 · 리더십)'; end if;
  select * into sl from public.setlists where service_id = p_service for update;
  if sl.id is null or sl.status <> 'published' then raise exception '올라온 콘티가 있어야 악보를 고칠 수 있어요.'; end if;
  if p_base is not null and sl.version <> p_base then
    raise exception using errcode = 'PT409', message = '다른 사람이 먼저 이 콘티를 고쳤어요. 새로 불러온 뒤 다시 고쳐 주세요.',
      detail = json_build_object('version', sl.version, 'by', (select name from public.members where id = sl.updated_by))::text;
  end if;
  cur := array(select song_id from public.setlist_items where setlist_id = sl.id order by ord);
  got := array(select (x ->> 'song_id')::bigint from jsonb_array_elements(coalesce(p_data -> 'items', '[]'::jsonb)) x);
  if cur <> got then raise exception '콘티 곡이 바뀌었어요. 새로 불러온 뒤 다시 고쳐 주세요.'; end if;

  for it in select * from jsonb_array_elements(p_data -> 'items') loop
    i := i + 1;
    select * into row_ from public.setlist_items where setlist_id = sl.id and ord = i;
    hd := not row_.join_prev and exists (select 1 from public.setlist_items n where n.setlist_id = sl.id and n.ord = i + 1 and n.join_prev);
    sid := nullif(it ->> 'sheet_id', '')::bigint;
    ns := it -> 'new_sheet';
    if ns is not null and jsonb_typeof(ns) = 'object' then
      if coalesce(ns ->> 'path', '') !~ ('^sheets/' || (it ->> 'song_id') || '/[0-9a-f-]{36}\.pdf$') then raise exception '악보 파일 경로가 올바르지 않아요.'; end if;
      insert into public.sheet_versions (song_id, kind, name, key, pages, path, size_bytes, thumb, created_by, setlist_id, medley_id)
      values ((it ->> 'song_id')::bigint, 'sheet', left(coalesce(nullif(trim(ns ->> 'name'), ''), '악보'), 60), row_.key,
              (ns ->> 'pages')::int, ns ->> 'path', nullif(ns ->> 'size', '')::int, ns ->> 'thumb', auth.uid(), sl.id, case when hd then row_.medley_id end)
      on conflict (path) do update set name = excluded.name
      returning id into sid;
    elsif sid is not null and not exists (select 1 from public.sheet_versions where id = sid and song_id = (it ->> 'song_id')::bigint) then
      raise exception '악보를 찾을 수 없어요 (%번째).', i;
    end if;
    update public.setlist_items set sheet_id = sid,
           page_from = nullif(it ->> 'page_from', '')::int, page_to = nullif(it ->> 'page_to', '')::int
     where setlist_id = sl.id and ord = i;
  end loop;

  who := (select name from public.members where id = auth.uid());
  update public.setlists set
    version = version + 1,
    notified_version = version + 1,
    pages = case when p_data ? 'pages' then nullif(p_data ->> 'pages', '')::int else pages end,
    updated_at = now(), updated_by = auth.uid(),
    sheet_changes = jsonb_build_object('at', now(), 'by', who)
  where id = sl.id
  returning * into sl;
  return json_build_object('id', sl.id, 'version', sl.version, 'sheet_changes', sl.sheet_changes);
end;
$_$;

--
-- Name: save_trainee_week(uuid, integer, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_trainee_week(p_application_id uuid, p_week integer, p_before jsonb, p_after jsonb) RETURNS json
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $_$
declare
  cols text[] := array['sat_attended', 'sun_attended', 'leader_id', 'note'];
  cur jsonb; curv jsonb; k text; b jsonb; a jsonb; c jsonb;
  changed text[] := '{}'; bad jsonb := '[]'::jsonb; setcols jsonb := '{}'::jsonb; newv jsonb;
begin
  if not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  if p_week is null or p_week not between 1 and 26 then raise exception '주차가 맞지 않아요.'; end if;
  if not exists (select 1 from public.applications where id = p_application_id) then raise exception '대상을 찾을 수 없어요.'; end if;
  select to_jsonb(t) into cur from public.trainee_weeks t where application_id = p_application_id and week = p_week for update;
  curv := coalesce(cur -> 'values', '{}'::jsonb);
  newv := curv;

  for k in select jsonb_object_keys(coalesce(p_after, '{}'::jsonb)) loop
    if k !~ '^[A-Za-z0-9_]{1,40}$' then raise exception '기록 칸 이름이 맞지 않아요.'; end if;
    b := jnull(p_before -> k); a := jnull(p_after -> k);
    c := jnull(case when k = any(cols) then cur -> k else curv -> k end);
    if k = 'note' and a is not null and length(a #>> '{}') > 500 then raise exception '기록은 500자까지예요.'; end if;
    if not (k = any(cols)) and a is not null and jsonb_typeof(a) = 'string' and length(a #>> '{}') > 500 then raise exception '기록은 500자까지예요.'; end if;
    if a is distinct from b then
      if c is distinct from b and c is distinct from a then
        bad := bad || jsonb_build_object('field', k, 'label', k, 'now', c);
      elsif c is distinct from a then
        changed := changed || k;
        if k = any(cols) then setcols := setcols || jsonb_build_object(k, a);
        elsif a = 'null'::jsonb then newv := newv - k;
        else newv := newv || jsonb_build_object(k, a); end if;
      end if;
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then
    raise exception using errcode = 'PT409', message = '다른 리더가 먼저 고친 칸이 있어요', detail = bad::text;
  end if;
  if cardinality(changed) = 0 then return json_build_object('ok', true, 'changed', changed); end if;

  insert into public.trainee_weeks (application_id, week) values (p_application_id, p_week) on conflict do nothing;
  update public.trainee_weeks t
     set sat_attended = case when setcols ? 'sat_attended' then (setcols ->> 'sat_attended')::boolean else t.sat_attended end,
         sun_attended = case when setcols ? 'sun_attended' then (setcols ->> 'sun_attended')::boolean else t.sun_attended end,
         leader_id    = case when setcols ? 'leader_id' then (setcols ->> 'leader_id')::uuid else t.leader_id end,
         note         = case when setcols ? 'note' then setcols ->> 'note' else t.note end,
         "values"     = newv,
         updated_by   = auth.uid()
   where application_id = p_application_id and week = p_week;
  return json_build_object('ok', true, 'changed', changed);
end;
$_$;

--
-- Name: serve_off(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.serve_off() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce((select (features ->> 'ops.serve') = 'false' from public.team_settings where id = 1), false);
$$;

--
-- Name: service_extras_touch(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.service_extras_touch() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.title := trim(new.title); new.updated_at := now();
  if new.bpm is null then new.meter := null; elsif new.meter is null then new.meter := '4/4'; end if;
  return new;
end;
$$;

--
-- Name: services_worship_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.services_worship_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if new.ministry_id is null and not public.is_worship_day(new.service_date) then
    raise exception '정기 예배는 예배 요일에만 만들 수 있어요';
  end if;
  return new;
end $$;

--
-- Name: set_bpm(uuid, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_bpm(p_service uuid, p_ord integer, p_bpm integer, p_meter text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare sl public.setlists; it public.setlist_items;
begin
  if not public.can_edit_sheets(p_service) then raise exception 'BPM은 인도자 · 밴드 마스터 · 리더십 · 그 예배 밴드만 고칠 수 있어요.'; end if;
  if p_bpm is not null and (p_bpm < 20 or p_bpm > 320) then raise exception 'BPM은 20~320 사이로 적어 주세요.'; end if;
  if p_meter is not null and not public.meter_ok(p_meter) then raise exception '박자는 4/4 · 3/4 · 6/8 · 1/4 중에서 골라 주세요.'; end if;
  select * into sl from public.setlists where service_id = p_service;
  if sl.id is null then raise exception '콘티가 아직 없어요.'; end if;
  update public.setlist_items set bpm = p_bpm, meter = coalesce(p_meter, meter, '4/4')
   where setlist_id = sl.id and ord = p_ord returning * into it;
  if it.id is null then raise exception '곡을 찾을 수 없어요. 새로고침해 주세요.'; end if;
  if p_bpm is not null then
    update public.songs set team_bpm = p_bpm, team_meter = coalesce(it.meter, '4/4')
     where id = it.song_id and (team_bpm is distinct from p_bpm or team_meter is distinct from coalesce(it.meter, '4/4'));
  end if;
  return json_build_object('ord', it.ord, 'song_id', it.song_id, 'bpm', it.bpm, 'meter', it.meter);
end;
$$;

--
-- Name: set_communion(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_communion(p_service uuid, p_on boolean) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare c text;
begin
  select code into c from public.occasions where active order by (code = 'communion') desc, sort_order limit 1;
  if c is null then raise exception '정기 특별순서가 없어요' using errcode = 'P0002'; end if;
  perform public.set_occasion(p_service, c, p_on);
  return public.has_communion(p_service);
end $$;

--
-- Name: set_conti_meta(uuid, timestamp with time zone, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_conti_meta(p_service uuid, p_deadline timestamp with time zone, p_target integer) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare s public.services; sl public.setlists;
begin
  if not public.is_admin() then raise exception '마감은 리더십만 바꿀 수 있어요.'; end if;
  select * into s from public.services where id = p_service;
  if s.id is null then raise exception '예배를 찾을 수 없어요.'; end if;
  select * into sl from public.setlists where service_id = p_service for update;
  if sl.id is null then
    insert into public.setlists (service_date, service_id, source, status, version) values (s.service_date, s.id, 'platform', 'draft', 0) returning * into sl;
  end if;
  update public.setlists set deadline = p_deadline, target_sec = p_target where id = sl.id;
  return json_build_object('deadline', public.conti_deadline(p_service), 'target_sec', public.conti_target(p_service));
end;
$$;

--
-- Name: set_entrance(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_entrance(p_service uuid, p_on boolean) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare s public.services;
begin
  if not public.can_edit_conti(p_service) then raise exception '등단송은 그 예배 인도자 · 밴드 마스터 · 리더십만 켜고 끌 수 있어요.'; end if;
  select * into s from public.services where id = p_service;
  if s.id is null then raise exception '예배를 찾을 수 없어요.'; end if;
  update public.services set entrance_on = case when p_on is null or p_on = (s.ministry_id is not null) then null else p_on end where id = p_service;
  return public.has_entrance(p_service);
end;
$$;

--
-- Name: set_flow(uuid, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_flow(p_service uuid, p_flow text[]) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare s public.services; f text[] := nullif(p_flow, '{}'); who text;
begin
  if not public.can_edit_conti(p_service) then raise exception '예배 순서는 그 예배 인도자 · 밴드 마스터 · 리더십만 바꿀 수 있어요.'; end if;
  select * into s from public.services where id = p_service for update;
  if s.id is null then raise exception '예배를 찾을 수 없어요.'; end if;
  if not public.flow_ok(f) then raise exception '순서를 읽지 못했어요. 새로고침해 주세요.'; end if;
  if exists (select 1 from unnest(coalesce(f, '{}')) x where x like 'x:%'
              and not exists (select 1 from public.service_extras e where e.id = substring(x from 3)::bigint and e.service_id = p_service)) then
    raise exception '이 예배에 없는 특별순서가 있어요. 새로고침해 주세요.';
  end if;
  who := left((select name from public.members where id = auth.uid()), 30);
  update public.services set flow = f, flow_at = now(), flow_by = who where id = p_service;
  return json_build_object('flow', f, 'flow_at', now(), 'flow_by', who);
end;
$$;

--
-- Name: set_item_bpm(uuid, text, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_item_bpm(p_service uuid, p_target text, p_bpm integer, p_meter text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare t text := split_part(p_target, ':', 1); v text := split_part(p_target, ':', 2); mt text; n int := 0; who text;
begin
  if not public.can_edit_sheets(p_service) then raise exception 'BPM은 인도자 · 밴드 마스터 · 리더십 · 그 예배 밴드만 고칠 수 있어요.'; end if;
  if p_bpm is not null and (p_bpm < 20 or p_bpm > 320) then raise exception 'BPM은 20~320 사이로 적어 주세요.'; end if;
  if p_meter is not null and not public.meter_ok(p_meter) then raise exception '박자는 4/4 · 3/4 · 6/8 · 1/4 중에서 골라 주세요.'; end if;
  if p_target !~ '^(a:[0-9]{1,12}|p:[0-9]{1,12}|x:[0-9]{1,12}|b:[a-z0-9+]{1,6})$' then raise exception '고칠 곡을 찾을 수 없어요.'; end if;
  mt := case when p_bpm is null then null else coalesce(p_meter, '4/4') end;
  if t = 'p' then
    update public.worship_proc set bpm = p_bpm, meter = mt where id = v::bigint and not removed;
  elsif t = 'a' then
    update public.applied_songs set bpm = p_bpm, meter = mt where id = v::bigint and service_id = p_service;
  elsif t = 'x' then
    update public.service_extras set bpm = p_bpm, meter = mt where id = v::bigint and service_id = p_service;
  else
    if p_service is distinct from public.backup_ctx_service() then raise exception '이번 백업찬양 예배가 아니에요. 새로고침해 주세요.'; end if;
    who := left((select name from public.members where id = auth.uid()), 30);
    if p_bpm is null then delete from public.backup_bpm where code = v;
    else insert into public.backup_bpm (code, bpm, meter, updated_by) values (v, p_bpm, mt, who)
         on conflict (code) do update set bpm = excluded.bpm, meter = excluded.meter, updated_by = excluded.updated_by, updated_at = now();
    end if;
    return json_build_object('target', p_target, 'bpm', p_bpm, 'meter', mt);
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception '곡을 찾을 수 없어요. 새로고침해 주세요.'; end if;
  return json_build_object('target', p_target, 'bpm', p_bpm, 'meter', mt);
end;
$_$;

--
-- Name: set_medley_refs(bigint, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_medley_refs(p_id bigint, p_refs jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare m public.medleys; n int; k int := 0; slot jsonb; r jsonb; one jsonb; clean jsonb := '[]'::jsonb; yt text; st int; lb text; first_yt text; first_st int;
begin
  if not public.can_add_song() then raise exception '메들리 레퍼런스는 리더십 · 인도자 · 밴드 마스터만 바꿀 수 있어요.'; end if;
  select * into m from public.medleys where id = p_id for update;
  if m.id is null then raise exception '메들리를 찾을 수 없어요.'; end if;
  if jsonb_typeof(p_refs) is distinct from 'array' then raise exception '레퍼런스 목록이 올바르지 않아요.'; end if;
  select count(*) into n from public.medley_songs where medley_id = p_id;
  if jsonb_array_length(p_refs) > n then raise exception '메들리 곡 수보다 레퍼런스 자리가 많아요.'; end if;
  for slot in select * from jsonb_array_elements(p_refs) loop
    k := k + 1; one := '[]'::jsonb;
    if slot is null or jsonb_typeof(slot) = 'null' then slot := '[]'::jsonb; end if;
    if jsonb_typeof(slot) <> 'array' then raise exception '레퍼런스 목록이 올바르지 않아요 (%번째 곡).', k; end if;
    if jsonb_array_length(slot) > 6 then raise exception '레퍼런스는 곡마다 6개까지예요 (%번째 곡).', k; end if;
    for r in select * from jsonb_array_elements(slot) loop
      if jsonb_typeof(r) <> 'array' then raise exception '레퍼런스가 올바르지 않아요 (%번째 곡).', k; end if;
      yt := r ->> 0;
      if coalesce(yt, '') !~ '^[A-Za-z0-9_-]{11}$' then raise exception '유튜브 영상 주소가 올바르지 않아요 (%번째 곡).', k; end if;
      st := least(greatest(coalesce(nullif(r ->> 1, '')::numeric, 0)::int, 0), 86400);
      lb := left(btrim(coalesce(r ->> 2, '')), 30);
      one := one || jsonb_build_array(jsonb_build_array(yt, st, lb));
    end loop;
    clean := clean || jsonb_build_array(one);
  end loop;
  first_yt := clean -> 0 -> 0 ->> 0; first_st := (clean -> 0 -> 0 ->> 1)::int;
  update public.medleys set refs = clean,
    ref_yt = coalesce(first_yt, ref_yt),
    ref_start = case when first_yt is null then ref_start when first_yt is distinct from ref_yt then first_st else ref_start end,
    ref_end = case when first_yt is not null and first_yt is distinct from ref_yt then null else ref_end end,
    updated_at = now()
   where id = p_id returning * into m;
  return json_build_object('id', m.id, 'refs', m.refs, 'ref_yt', m.ref_yt);
end;
$_$;

--
-- Name: set_occasion(uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_occasion(p_service uuid, p_code text, p_on boolean) RETURNS text[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare s public.services; o public.occasions; auto boolean; nv jsonb;
begin
  if not public.is_admin() then raise exception '리더십만 바꿀 수 있어요' using errcode = '42501'; end if;
  select * into s from public.services where id = p_service;
  if not found then raise exception '예배를 찾을 수 없어요' using errcode = 'P0002'; end if;
  if s.ministry_id is not null then raise exception '사역 예배에는 특별순서를 정하지 않아요' using errcode = '22023'; end if;
  select * into o from public.occasions where code = p_code;
  if not found then raise exception '특별순서를 찾을 수 없어요' using errcode = 'P0002'; end if;
  auto := public.rule_hits(o.rule, s.service_date);
  nv := coalesce(s.occasions, '{}'::jsonb) - p_code;
  if p_on is not null and p_on <> auto then nv := nv || jsonb_build_object(p_code, p_on); end if;
  update public.services set occasions = nullif(nv, '{}'::jsonb),
         communion = case when p_code = 'communion' then (case when p_on is null or p_on = auto then null else p_on end) else communion end
   where id = p_service;
  return public.occasions_of(p_service);
end $$;

--
-- Name: set_video_playlist(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_video_playlist(p_playlist text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare v text := coalesce(btrim(p_playlist), '');
begin
  if not public.is_admin() then raise exception '리더십만 바꿀 수 있어요'; end if;
  if v <> '' and v !~ '^[A-Za-z0-9_-]{10,64}$' then raise exception '재생목록 ID 모양이 아니에요'; end if;
  insert into public.video_sync (id) values (1) on conflict do nothing;
  update public.video_sync
     set playlist = v, page_token = null, pending = (v <> ''), full_done = false
   where id = 1 and playlist is distinct from v;
end $_$;

--
-- Name: setlists_quiet_past(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.setlists_quiet_past() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if new.service_id is not null and new.version is distinct from old.version
     and exists (select 1 from public.services s where s.id = new.service_id
                  and s.service_date < (now() at time zone 'Asia/Seoul')::date) then
    new.notified_version := new.version;
  end if;
  return new;
end;
$$;

--
-- Name: settings_fresh(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.settings_fresh() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select (select count(*) from public.members) <= 1 and not exists (select 1 from public.applications)
$$;

--
-- Name: share_broadcast(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.share_broadcast() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'realtime'
    AS $$
declare k record; body jsonb;
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return null; end if;
  if tg_table_name = 'backup_live' then
    if new.seq is not distinct from old.seq then return null; end if;
    body := public.share_live_payload(new);
    for k in select live_topic from public.share_links where active loop
      begin
        perform realtime.send(body, 'live', 'share-' || k.live_topic, false);
      exception when others then null;
      end;
    end loop;
  else
    -- 콘티 · 순서 · 적용찬양 · 특별순서가 바뀜 → 다시 불러오라고만
    for k in select live_topic from public.share_links where active loop
      begin
        perform realtime.send(jsonb_build_object('at', now()), 'reload', 'share-' || k.live_topic, false);
      exception when others then null;
      end;
    end loop;
  end if;
  return null;
end;
$$;

--
-- Name: share_links_topic(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.share_links_topic() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op = 'UPDATE' and new.token is distinct from old.token then new.live_topic := replace(gen_random_uuid()::text, '-', ''); end if;
  return new;
end;
$$;

--
-- Name: backup_live; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_live (
    id integer DEFAULT 1 NOT NULL,
    active boolean DEFAULT false NOT NULL,
    leader_id uuid,
    candidates bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    now_ref text,
    next_ref text,
    seq integer DEFAULT 0 NOT NULL,
    started_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    service_id uuid,
    pub_candidates bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    confirmed_at timestamp with time zone,
    confirmed_by uuid,
    pub_ver integer DEFAULT 0 NOT NULL,
    notified_ver integer DEFAULT 0 NOT NULL,
    pub_changes jsonb,
    CONSTRAINT backup_live_id_check CHECK ((id = 1)),
    CONSTRAINT backup_live_next_ref_check CHECK ((next_ref ~ '^(a:[0-9]+|b:[0-9]+|p:[a-z][a-z0-9_]{0,29})$'::text)),
    CONSTRAINT backup_live_now_ref_check CHECK ((now_ref ~ '^(a:[0-9]+|b:[0-9]+|p:[a-z][a-z0-9_]{0,29})$'::text))
);

--
-- Name: share_live_payload(public.backup_live); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.share_live_payload(l public.backup_live) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select jsonb_build_object(
    'active', l.active, 'now', case when l.active then l.now_ref end, 'next', case when l.active then l.next_ref end, 'seq', l.seq,
    'candidates', to_jsonb(case when l.active then l.candidates
      when l.confirmed_at is not null and exists (select 1 from public.services s where s.id = l.service_id and s.service_date >= public.kst_today() - 1) then l.pub_candidates
      else '{}'::bigint[] end),
    'service_id', l.service_id);
$$;

--
-- Name: sheet_fork(uuid, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sheet_fork(p_service uuid, p_ord integer, p_name text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare s public.services; sl public.setlists; it public.setlist_items; v public.sheet_versions; nid bigint; nm text := left(trim(coalesce(p_name, '')), 60); who text;
begin
  if not public.can_ink_sheets(p_service) then raise exception '이 예배의 악보를 고칠 수 있는 사람이 아니에요. (그 예배 라인업 · 리더십)'; end if;
  if length(nm) < 1 then raise exception '새 악보 이름을 적어 주세요.'; end if;
  select * into s from public.services where id = p_service;
  select * into sl from public.setlists where service_id = p_service for update;
  if sl.id is null then raise exception '콘티가 아직 없어요.'; end if;
  if sl.status <> 'published' and not public.can_edit_conti(p_service) then raise exception '올라온 콘티가 있어야 악보를 고칠 수 있어요.'; end if;
  select * into it from public.setlist_items where setlist_id = sl.id and ord = p_ord;
  if it.id is null or it.sheet_id is null then raise exception '이 곡에는 악보가 없어요.'; end if;
  select * into v from public.sheet_versions where id = it.sheet_id;
  who := (select name from public.members where id = auth.uid());
  insert into public.sheet_versions (song_id, medley_id, kind, name, key, pages, path, size_bytes, thumb, created_by, setlist_id, base_id)
  values (v.song_id, v.medley_id, 'sheet', nm, coalesce(it.key, v.key), v.pages, split_part(v.path, '#', 1) || '#' || substr(md5(random()::text || clock_timestamp()::text), 1, 10),
          v.size_bytes, v.thumb, auth.uid(), sl.id, coalesce(v.base_id, v.id))
  returning id into nid;
  insert into public.sheet_ink (sheet_id, page, cid, stroke, author, author_name, valid_from, created_at)
  select nid, k.page, replace(gen_random_uuid()::text, '-', ''), k.stroke, k.author, k.author_name, date '1900-01-01', k.created_at
    from public.sheet_ink k
   where k.sheet_id = v.id and k.valid_from <= s.service_date and (k.deleted_from is null or k.deleted_from > s.service_date)
   order by k.id;
  update public.setlist_items set sheet_id = nid where id = it.id;
  update public.setlists set version = version + 1, notified_version = version + 1, updated_at = now(), updated_by = auth.uid(),
         sheet_changes = jsonb_build_object('at', now(), 'by', who)
   where id = sl.id returning * into sl;
  return json_build_object('sheet_id', nid, 'name', nm, 'version', sl.version, 'base_id', coalesce(v.base_id, v.id));
end;
$$;

--
-- Name: sheet_in_service(uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sheet_in_service(p_service uuid, p_sheet bigint) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.setlists sl join public.setlist_items i on i.setlist_id = sl.id
                  where sl.service_id = p_service and i.sheet_id = p_sheet and (sl.status = 'published' or public.can_edit_conti(p_service)))
      or exists (select 1 from public.sheet_versions v
                  where v.id = p_sheet and v.kind = 'sheet'
                    and (public.can_edit_conti(p_service)
                         or (v.added_for = p_service and public.can_edit_sheets(p_service)
                             and exists (select 1 from public.setlists sl2 where sl2.service_id = p_service and sl2.status = 'published'))));
$$;

--
-- Name: sheet_ink_put(uuid, bigint, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sheet_ink_put(p_service uuid, p_sheet bigint, p_ops jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  s public.services; v public.sheet_versions; a jsonb; st jsonb; n_add int := 0; n_del int := 0; n_skip int := 0; who text;
  allall boolean; r public.sheet_ink; c text; pts int;
begin
  if not public.can_ink_sheets(p_service) then raise exception '이 예배의 악보를 고칠 수 있는 사람이 아니에요. (그 예배 라인업 · 리더십)'; end if;
  select * into s from public.services where id = p_service;
  select * into v from public.sheet_versions where id = p_sheet;
  if v.id is null then raise exception '악보를 찾을 수 없어요.'; end if;
  if v.kind = 'original' then raise exception '원본 악보에는 바로 쓰지 않아요. 새 악보로 저장한 뒤 고쳐 주세요.'; end if;
  if not public.sheet_in_service(p_service, p_sheet) then raise exception '이 예배 콘티에 쓰인 악보가 아니에요. 새로고침해 주세요.'; end if;
  allall := public.can_edit_conti(p_service);
  who := (select name from public.members where id = auth.uid());

  for a in select * from jsonb_array_elements(coalesce(p_ops -> 'add', '[]'::jsonb)) loop
    st := a -> 'stroke';
    if jsonb_typeof(st) <> 'object' or coalesce(st ->> 't', '') not in ('p', 'h', 't')
       or coalesce(st ->> 'c', '') !~ '^#[0-9A-Fa-f]{6}$' or jsonb_typeof(st -> 'p') <> 'array' then
      raise exception '필기를 읽지 못했어요.';
    end if;
    pts := jsonb_array_length(st -> 'p');
    if pts < 2 or pts > 6000 or pts % 2 = 1 then raise exception '필기를 읽지 못했어요.'; end if;
    if coalesce((a ->> 'page')::int, 0) < 1 or (a ->> 'page')::int > v.pages then raise exception '쪽이 올바르지 않아요.'; end if;
    insert into public.sheet_ink (sheet_id, page, cid, stroke, author, author_name, valid_from)
    values (p_sheet, (a ->> 'page')::int, a ->> 'cid',
            jsonb_build_object('t', st ->> 't', 'c', st ->> 'c', 'w', greatest(1, least(2000, coalesce((st ->> 'w')::numeric, 30)::int)), 'p', st -> 'p'),
            auth.uid(), left(who, 30), s.service_date)
    on conflict (cid) do nothing;
    if found then n_add := n_add + 1; end if;
  end loop;

  foreach c in array array(select jsonb_array_elements_text(coalesce(p_ops -> 'del', '[]'::jsonb))) loop
    select * into r from public.sheet_ink where cid = c and sheet_id = p_sheet;
    if r.id is null or r.valid_from > s.service_date or (r.deleted_from is not null and r.deleted_from <= s.service_date) then continue; end if;
    if r.author is distinct from auth.uid() and not allall then n_skip := n_skip + 1; continue; end if;
    update public.sheet_ink set deleted_from = s.service_date, deleted_at = now(), deleted_by = auth.uid() where id = r.id;
    n_del := n_del + 1;
  end loop;

  foreach c in array array(select jsonb_array_elements_text(coalesce(p_ops -> 'undel', '[]'::jsonb))) loop
    select * into r from public.sheet_ink where cid = c and sheet_id = p_sheet;
    if r.id is null or r.deleted_from is null then continue; end if;
    if r.deleted_by is distinct from auth.uid() and not allall then continue; end if;
    update public.sheet_ink set deleted_from = null, deleted_at = null, deleted_by = null where id = r.id;
    n_del := n_del + 1;
  end loop;

  -- 이 악보를 쓰는 콘티(이 예배 날짜 이후)에 '악보 바뀜' — 알림 없음
  if n_add + n_del > 0 then
    update public.setlists sl set sheet_changes = jsonb_build_object('at', now(), 'by', who)
     where sl.status = 'published' and sl.service_id is not null
       and exists (select 1 from public.setlist_items i where i.setlist_id = sl.id and i.sheet_id = p_sheet)
       and exists (select 1 from public.services x where x.id = sl.service_id and x.service_date >= s.service_date);
  end if;
  return json_build_object('added', n_add, 'deleted', n_del, 'skipped', n_skip);
end;
$_$;

--
-- Name: sheet_notes_anorm(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sheet_notes_anorm() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.key like 'a:%' then
    new.anorm := (select norm from public.applied_songs where id = substring(new.key from 3)::bigint);
  else new.anorm := null; end if;
  return new;
end;
$$;

--
-- Name: song_sheets(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.song_sheets(p_songs bigint[]) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else coalesce((
    select json_agg(json_build_object('id', v.id, 'song_id', v.song_id, 'kind', v.kind, 'name', v.name, 'key', v.key, 'pages', v.pages,
        'path', v.path, 'size_bytes', v.size_bytes, 'thumb', v.thumb, 'created_at', v.created_at, 'base_id', v.base_id,
        'by', (select name from public.members where id = v.created_by),
        'from_date', sl.service_date, 'from_leaders', sl.leaders,
        'ink', (select count(*) from public.sheet_ink k where k.sheet_id = v.id and k.deleted_from is null),
        'used', (select count(*) from public.setlist_items i join public.setlists x on x.id = i.setlist_id where i.sheet_id = v.id and x.status = 'published'))
      order by v.kind desc, v.created_at desc)
      from public.sheet_versions v left join public.setlists sl on sl.id = v.setlist_id
     where v.song_id = any (p_songs) and v.medley_id is null), '[]'::json) end;
$$;

--
-- Name: songs_norm(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.songs_norm() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.title := trim(new.title);
  new.norm := lower(regexp_replace(new.title, '\s', '', 'g'));
  new.updated_at := now();
  return new;
end;
$$;

--
-- Name: start_member_direct(uuid, uuid, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_member_direct(p_application_id uuid, p_user_id uuid, p_main_position text, p_result text DEFAULT NULL::text, p_condition text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare a public.applications;
begin
  select * into a from public.applications where id = p_application_id for update;
  if a.id is null then raise exception '지원서를 찾을 수 없습니다.'; end if;
  if a.stage not in ('applied', 'interview') then raise exception '접수 · 평가 단계의 지원자만 정식 전환할 수 있습니다.'; end if;
  if exists (select 1 from public.posting_stages where posting_id = a.posting_id and kind = 'trainee' and hidden_at is null) then
    raise exception '이 공고는 수습을 거쳐요.';
  end if;
  if a.stage = 'applied' and exists (select 1 from public.posting_stages where posting_id = a.posting_id and kind = 'eval' and hidden_at is null) then
    raise exception '평가 단계를 먼저 거쳐야 해요.';
  end if;
  if p_result is not null and p_result !~ '^[a-z0-9_]{1,40}$' then raise exception '결과가 맞지 않아요.'; end if;

  insert into public.members (id, application_id, name, phone, email, main_position, status, must_change_password)
  values (p_user_id, a.id, a.name, a.phone, a.email, coalesce(p_main_position, a.applied_position), 'active', true);

  perform set_config('app.stage_change', 'on', true);
  update public.applications
     set stage = 'member', user_id = p_user_id, interview_result = coalesce(p_result, interview_result, 'pass'),
         interview_condition = coalesce(nullif(btrim(coalesce(p_condition, '')), ''), interview_condition),
         converted_at = now(), reviewed_at = now()
   where id = a.id;
  perform set_config('app.stage_change', '', true);
end;
$_$;

--
-- Name: start_rejoin(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_rejoin(p_application_id uuid, p_user_id uuid, p_main_position text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  a public.applications;
begin
  select * into a from public.applications where id = p_application_id for update;
  if a.id is null then raise exception '지원서를 찾을 수 없습니다.'; end if;
  if a.stage <> 'interview' then raise exception '면접(면담) 단계에서만 재가입 처리할 수 있습니다.'; end if;

  insert into public.members (id, application_id, name, phone, email, main_position, status, must_change_password)
  values (p_user_id, a.id, a.name, a.phone, a.email,
          coalesce(p_main_position, a.applied_position), 'active', true);

  perform set_config('app.stage_change', 'on', true);
  update public.applications
     set stage = 'member', user_id = p_user_id, interview_result = 'pass',
         converted_at = now(), reviewed_at = now(),
         admin_memo = trim(coalesce(admin_memo, '') || ' [재가입 · 수습 생략]')
   where id = a.id;
  perform set_config('app.stage_change', '', true);
end;
$$;

--
-- Name: start_trainee(uuid, uuid, text, date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_trainee(p_application_id uuid, p_user_id uuid, p_main_position text, p_start date, p_result text, p_condition text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare a public.applications; n int;
begin
  select * into a from public.applications where id = p_application_id for update;
  if a.id is null then raise exception '지원서를 찾을 수 없습니다.'; end if;
  if a.stage not in ('applied', 'interview') then raise exception '접수 · 평가 단계의 지원자만 수습을 시작할 수 있습니다.'; end if;
  if a.stage = 'applied' and exists (select 1 from public.posting_stages where posting_id = a.posting_id and kind = 'eval' and hidden_at is null) then
    raise exception '평가 단계를 먼저 거쳐야 해요.';
  end if;
  if a.posting_id is not null and not exists (select 1 from public.posting_stages where posting_id = a.posting_id and kind = 'trainee' and hidden_at is null) then
    raise exception '이 공고에는 수습 단계가 없어요.';
  end if;
  if p_result is null or p_result !~ '^[a-z0-9_]{1,40}$' then raise exception '결과를 골라 주세요.'; end if;

  insert into public.members (id, application_id, name, phone, email, main_position, status, must_change_password)
  values (p_user_id, a.id, a.name, a.phone, a.email, coalesce(p_main_position, a.applied_position), 'trainee', true);

  n := public.trainee_weeks_of(a.id);
  insert into public.trainee_weeks (application_id, week)
  select a.id, w from generate_series(1, n) w
  on conflict do nothing;

  perform set_config('app.stage_change', 'on', true);
  update public.applications
     set stage = 'trainee', user_id = p_user_id, trainee_start = p_start,
         interview_result = p_result, interview_condition = p_condition, reviewed_at = now()
   where id = a.id;
  perform set_config('app.stage_change', '', true);
end;
$_$;

--
-- Name: team_meetings_clear_on_no(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.team_meetings_clear_on_no() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if new.meeting_status = 'no' and old.meeting_status is distinct from 'no' then
    delete from public.attendance where meeting_id = new.id and kind = 'meeting';
  end if;
  return new;
end;
$$;

--
-- Name: team_roster(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.team_roster() RETURNS TABLE(id uuid, name text, main_position text, status text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select m.id, m.name, m.main_position, m.status
    from public.members m
   where m.is_active and public.is_member()
   order by m.name;
$$;

--
-- Name: team_settings_worship_lock(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.team_settings_worship_lock() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.worship_dow is distinct from old.worship_dow
     and (exists (select 1 from public.services where ministry_id is null) or exists (select 1 from public.team_meetings)) then
    raise exception '이미 예배 · 출석 기록이 있어서 예배 요일은 바꿀 수 없어요 (처음 설정할 때만)';
  end if;
  return new;
end $$;

--
-- Name: text_list_ok(text[], integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.text_list_ok(a text[], n integer, len integer) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$
  select a is null or (
    cardinality(a) between 1 and n
    and not exists (select 1 from unnest(a) x where x is null or length(trim(x)) not between 1 and len or x <> trim(x))
    and cardinality(a) = (select count(distinct x) from unnest(a) x));
$$;

--
-- Name: touch_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin new.updated_at := now(); return new; end;
$$;

--
-- Name: trainee_postpones_validate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.trainee_postpones_validate() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if not exists (select 1 from public.applications where id = new.application_id and stage = 'trainee') then
    raise exception '수습 중인 지원자만 주차를 미룰 수 있습니다.';
  end if;
  new.created_at := now();
  return new;
end;
$$;

--
-- Name: trainee_weeks_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.trainee_weeks_of(p_application_id uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select coalesce(least(greatest((s.config ->> 'weeks')::int, 1), 26), 5)
    from public.applications a
    left join public.posting_stages s on s.posting_id = a.posting_id and s.kind = 'trainee' and s.hidden_at is null
   where a.id = p_application_id
   order by s.sort_order nulls last limit 1;
$$;

--
-- Name: undo_audit(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.undo_audit(p_ids bigint[]) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare i bigint; n int := 0;
begin
  if not public.is_admin() then raise exception '리더십만 할 수 있어요.'; end if;
  if coalesce(cardinality(p_ids), 0) = 0 or cardinality(p_ids) > 200 then raise exception '되돌릴 기록이 없어요.'; end if;
  if exists (select 1 from unnest(p_ids) x where not exists (select 1 from public.audit_log a where a.id = x and a.actor = auth.uid())) then
    raise exception '내가 바꾼 것만 여기서 되돌릴 수 있어요. 설정 › 데이터 › 변경 기록에서 하나씩 되돌려 주세요.';
  end if;
  for i in select x from unnest(p_ids) x order by x desc loop   -- 최근 것부터
    perform public.restore_audit(i); n := n + 1;
  end loop;
  return json_build_object('ok', true, 'n', n, 'last', public.audit_mine_last());
end;
$$;

--
-- Name: video_bundle(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.video_bundle() RETURNS json
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  select case when not public.is_member() then null else json_build_object(
    'videos', coalesce((select json_agg(json_build_array(v.id, v.service_date, v.duration_sec, v.title, v.linked_at,
                 exists (select 1 from public.video_songs x where x.video_id = v.id and x.located)) order by v.service_date)
               from public.worship_videos v where v.status = 'linked' and v.service_date is not null), '[]'::json),
    'songs', coalesce((select json_agg(json_build_array(x.video_id, x.song_id, x.start_sec, x.end_sec, x.medley, x.located, x.seg, x.grp, x.grp_sec))
               from public.video_songs x join public.worship_videos v on v.id = x.video_id and v.status = 'linked'), '[]'::json)
  ) end;
$$;

--
-- Name: vote(bigint, bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.vote(p_poll bigint, p_options bigint[]) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  p public.polls;
  opts bigint[];
begin
  select * into p from public.polls where id = p_poll;
  if p.id is null or p.notification_id is null then raise exception '투표를 찾을 수 없어요.'; end if;
  if not public.poll_targeted(p.notification_id) then raise exception '이 투표의 대상이 아니에요.'; end if;
  if now() >= public.poll_ends_at(p) then raise exception '투표가 마감됐어요.'; end if;
  opts := array(select distinct x from unnest(coalesce(p_options, '{}'::bigint[])) x where x is not null);
  if not p.multi and cardinality(opts) > 1 then raise exception '하나만 고를 수 있어요.'; end if;
  if exists (select 1 from unnest(opts) x where not exists (select 1 from public.poll_options o where o.id = x and o.poll_id = p.id)) then
    raise exception '선택지를 찾을 수 없어요. 새로고침해 주세요.';
  end if;
  delete from public.poll_votes where poll_id = p.id and member_id = auth.uid();
  insert into public.poll_votes (poll_id, option_id, member_id)
  select p.id, x, auth.uid() from unnest(opts) x;
  return public.poll_view(p.id);
end;
$$;

--
-- Name: week_row_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.week_row_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if not public.is_week_row(new.meeting_date) then raise exception '한 주 줄은 예배 전날이에요'; end if;
  return new;
end $$;

--
-- Name: worship_dow(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.worship_dow() RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select coalesce((select worship_dow from public.team_settings where id = 1), 0); $$;

--
-- Name: activity_days; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_days (
    meeting_id uuid NOT NULL,
    kind text NOT NULL,
    start_time time without time zone,
    end_time time without time zone,
    cancelled boolean DEFAULT false NOT NULL,
    status text,
    updated_by uuid DEFAULT auth.uid(),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT activity_days_check CHECK (((start_time IS NULL) OR (end_time IS NULL) OR (end_time > start_time))),
    CONSTRAINT activity_days_kind_check CHECK ((kind <> ALL (ARRAY['practice'::text, 'meeting'::text, 'rehearsal'::text]))),
    CONSTRAINT activity_days_status_check CHECK ((status = ANY (ARRAY['yes'::text, 'no'::text, 'tbd'::text])))
);

--
-- Name: activity_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_types (
    code text NOT NULL,
    name text NOT NULL,
    short text,
    offset_days smallint DEFAULT 0 NOT NULL,
    rule jsonb DEFAULT '{"type": "weekly"}'::jsonb NOT NULL,
    target text DEFAULT 'lineup'::text NOT NULL,
    has_status boolean DEFAULT false NOT NULL,
    asks_response boolean DEFAULT false NOT NULL,
    serve_required boolean DEFAULT false NOT NULL,
    streak boolean DEFAULT false NOT NULL,
    self_report boolean DEFAULT false NOT NULL,
    time_vote boolean DEFAULT false NOT NULL,
    sort_order smallint DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    start_time time without time zone,
    end_time time without time zone,
    CONSTRAINT activity_types_code_check CHECK ((code ~ '^[a-z][a-z0-9_]{0,29}$'::text)),
    CONSTRAINT activity_types_name_check CHECK ((((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 12)) AND (name !~ '[<>&"''`]'::text))),
    CONSTRAINT activity_types_offset_days_check CHECK (((offset_days >= '-6'::integer) AND (offset_days <= 0))),
    CONSTRAINT activity_types_rule_check CHECK (public.rule_ok(rule)),
    CONSTRAINT activity_types_short_check CHECK (((short IS NULL) OR (((length(TRIM(BOTH FROM short)) >= 1) AND (length(TRIM(BOTH FROM short)) <= 6)) AND (short !~ '[<>&"''`]'::text)))),
    CONSTRAINT activity_types_target_check CHECK ((target = ANY (ARRAY['lineup'::text, 'all'::text]))),
    CONSTRAINT activity_types_time_check CHECK (((start_time IS NULL) OR (end_time IS NULL) OR (end_time > start_time)))
);

--
-- Name: alumni; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alumni (
    id bigint NOT NULL,
    name text NOT NULL,
    main_position text,
    joined_at date,
    left_at date DEFAULT CURRENT_DATE NOT NULL,
    reason text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT alumni_reason_check CHECK ((length(reason) <= 200))
);

--
-- Name: alumni_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.alumni ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.alumni_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.applications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    phone text NOT NULL,
    email text NOT NULL,
    applied_position text NOT NULL,
    experience text,
    motivation text,
    privacy_agreed boolean NOT NULL,
    pledge_version_id bigint,
    pledge_title text,
    pledge_content text,
    pledged_at timestamp with time zone,
    admin_memo text,
    reviewed_at timestamp with time zone,
    user_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    stage text DEFAULT 'applied'::text NOT NULL,
    closed_reason text,
    closed_from text,
    q_practice boolean DEFAULT false NOT NULL,
    q_sunday boolean DEFAULT false NOT NULL,
    q_group boolean DEFAULT false NOT NULL,
    small_group text,
    goal text,
    interview_at timestamp with time zone,
    interview_place text,
    interview_result text,
    interview_condition text,
    trainee_start date,
    converted_at timestamp with time zone,
    stage_changed_at timestamp with time zone DEFAULT now() NOT NULL,
    gender text,
    cohort smallint,
    birth_date date,
    posting_id uuid,
    stage_id uuid,
    answers jsonb DEFAULT '{}'::jsonb NOT NULL,
    cancel_code text,
    cancel_hash text,
    cancel_fails smallint DEFAULT 0 NOT NULL,
    CONSTRAINT applications_birth_date_check CHECK (((birth_date >= '1940-01-01'::date) AND (birth_date <= '2020-12-31'::date))),
    CONSTRAINT applications_closed_reason_check CHECK ((closed_reason ~ '^[a-z0-9_]{1,40}$'::text)),
    CONSTRAINT applications_cohort_check CHECK (((cohort >= 1) AND (cohort <= 200))),
    CONSTRAINT applications_email_check CHECK ((email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)),
    CONSTRAINT applications_experience_check CHECK ((length(experience) <= 1000)),
    CONSTRAINT applications_gender_check CHECK ((gender = ANY (ARRAY['m'::text, 'f'::text]))),
    CONSTRAINT applications_goal_check CHECK ((length(goal) <= 1000)),
    CONSTRAINT applications_interview_condition_check CHECK ((length(interview_condition) <= 500)),
    CONSTRAINT applications_interview_place_check CHECK ((length(interview_place) <= 100)),
    CONSTRAINT applications_interview_result_check CHECK ((interview_result ~ '^[a-z0-9_]{1,40}$'::text)),
    CONSTRAINT applications_motivation_check CHECK ((length(motivation) <= 1000)),
    CONSTRAINT applications_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 30))),
    CONSTRAINT applications_phone_check CHECK ((phone ~ '^[0-9\-]{9,13}$'::text)),
    CONSTRAINT applications_privacy_agreed_check CHECK (privacy_agreed),
    CONSTRAINT applications_small_group_check CHECK ((length(small_group) <= 30)),
    CONSTRAINT applications_stage_check CHECK ((stage = ANY (ARRAY['applied'::text, 'interview'::text, 'trainee'::text, 'member'::text, 'closed'::text])))
);

--
-- Name: applied_meta; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.applied_meta (
    service_id uuid NOT NULL,
    notified_at timestamp with time zone,
    edited_at timestamp with time zone,
    edited_by text,
    CONSTRAINT applied_meta_edited_by_check CHECK ((length(edited_by) <= 30))
);

--
-- Name: applied_songs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.applied_songs (
    id bigint NOT NULL,
    service_id uuid NOT NULL,
    ord smallint DEFAULT 1 NOT NULL,
    title text NOT NULL,
    key text,
    note text,
    images text[] NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    norm text GENERATED ALWAYS AS (lower(regexp_replace(title, '[\s\(\)\[\]·.,!?''"-]'::text, ''::text, 'g'::text))) STORED,
    bpm smallint,
    meter text,
    CONSTRAINT applied_songs_bpm_check CHECK (((bpm >= 20) AND (bpm <= 320))),
    CONSTRAINT applied_songs_check CHECK (public.paths_ok(images, (('applied/'::text || (service_id)::text) || '/'::text))),
    CONSTRAINT applied_songs_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT applied_songs_meter_check CHECK ((meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT applied_songs_note_check CHECK ((length(note) <= 200)),
    CONSTRAINT applied_songs_ord_check CHECK (((ord >= 1) AND (ord <= 20))),
    CONSTRAINT applied_songs_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 80)))
);

--
-- Name: applied_songs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.applied_songs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.applied_songs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    service_id uuid NOT NULL,
    position_code text NOT NULL,
    slot integer DEFAULT 1 NOT NULL,
    member_id uuid,
    is_singer_leader boolean DEFAULT false NOT NULL,
    is_band_master boolean DEFAULT false NOT NULL,
    former_name text,
    guest_id uuid,
    is_guest boolean DEFAULT false NOT NULL,
    recommended boolean DEFAULT false NOT NULL,
    CONSTRAINT assignments_slot_check CHECK ((slot >= 1))
);

--
-- Name: attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.attendance (
    meeting_id uuid NOT NULL,
    member_id uuid NOT NULL,
    status text NOT NULL,
    memo text,
    kind text DEFAULT 'meeting'::text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    reason_tag text,
    reason text,
    self_reported_at timestamp with time zone,
    CONSTRAINT attendance_reason_check CHECK ((length(reason) <= 200)),
    CONSTRAINT attendance_reason_tag_check CHECK ((length(reason_tag) <= 20)),
    CONSTRAINT attendance_status_check CHECK ((status = ANY (ARRAY['present'::text, 'late'::text, 'absent'::text])))
);

--
-- Name: members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.members (
    id uuid NOT NULL,
    application_id uuid,
    name text NOT NULL,
    phone text,
    email text,
    role text DEFAULT 'member'::text NOT NULL,
    main_position text,
    is_active boolean DEFAULT true NOT NULL,
    joined_at date DEFAULT CURRENT_DATE NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    must_change_password boolean DEFAULT true NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    small_group text,
    served_since date,
    gender text,
    is_owner boolean DEFAULT false NOT NULL,
    cohort smallint,
    birth_date date,
    gift_join boolean,
    role_title text,
    title_until smallint,
    CONSTRAINT members_birth_date_check CHECK (((birth_date >= '1940-01-01'::date) AND (birth_date <= '2020-12-31'::date))),
    CONSTRAINT members_cohort_check CHECK (((cohort >= 1) AND (cohort <= 200))),
    CONSTRAINT members_gender_check CHECK ((gender = ANY (ARRAY['m'::text, 'f'::text]))),
    CONSTRAINT members_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'member'::text]))),
    CONSTRAINT members_small_group_check CHECK ((length(small_group) <= 30)),
    CONSTRAINT members_status_check CHECK ((status = ANY (ARRAY['trainee'::text, 'active'::text, 'mc'::text, 'pastor'::text]))),
    CONSTRAINT members_title_until_check CHECK (((title_until >= 1) AND (title_until <= 200)))
);

--
-- Name: attendance_rates; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.attendance_rates WITH (security_invoker='true') AS
 SELECT m.id AS member_id,
    m.name,
    m.main_position,
    count(at.*) FILTER (WHERE (at.kind = 'meeting'::text)) AS recorded,
    count(at.*) FILTER (WHERE ((at.kind = 'meeting'::text) AND (at.status = ANY (ARRAY['present'::text, 'late'::text])))) AS attended,
    round(((100.0 * (count(at.*) FILTER (WHERE ((at.kind = 'meeting'::text) AND (at.status = ANY (ARRAY['present'::text, 'late'::text])))))::numeric) / (NULLIF(count(at.*) FILTER (WHERE (at.kind = 'meeting'::text)), 0))::numeric), 0) AS rate,
    count(at.*) FILTER (WHERE ((at.kind = 'practice'::text) AND (at.status = 'late'::text))) AS practice_late,
    count(at.*) FILTER (WHERE ((at.kind = 'rehearsal'::text) AND (at.status = 'late'::text))) AS rehearsal_late
   FROM (public.members m
     LEFT JOIN public.attendance at ON ((at.member_id = m.id)))
  WHERE m.is_active
  GROUP BY m.id, m.name, m.main_position;

--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    actor uuid,
    actor_name text,
    tbl text NOT NULL,
    op text NOT NULL,
    row_key jsonb DEFAULT '{}'::jsonb NOT NULL,
    member_ref uuid,
    app_ref uuid,
    label text,
    old_row jsonb,
    new_row jsonb,
    changed text[],
    restored_at timestamp with time zone,
    restored_by uuid,
    CONSTRAINT audit_log_op_check CHECK ((op = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])))
);

--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: availability; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.availability (
    member_id uuid NOT NULL,
    date date NOT NULL,
    kind text NOT NULL,
    available boolean NOT NULL,
    note text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    maybe boolean DEFAULT false NOT NULL,
    reason_tag text,
    reason text,
    CONSTRAINT availability_maybe_check CHECK (((NOT (available AND maybe)) AND ((reason_tag IS NULL) OR (length(reason_tag) <= 20)) AND ((reason IS NULL) OR (length(reason) <= 200)) AND ((NOT available) OR ((reason_tag IS NULL) AND (reason IS NULL))))),
    CONSTRAINT availability_note_check CHECK ((length(note) <= 200))
);

--
-- Name: availability_months; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.availability_months (
    month date NOT NULL,
    deadline date,
    is_open boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT availability_months_month_check CHECK ((EXTRACT(day FROM month) = (1)::numeric))
);

--
-- Name: availability_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.availability_notes (
    member_id uuid NOT NULL,
    month date NOT NULL,
    note text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT availability_notes_month_check CHECK ((EXTRACT(day FROM month) = (1)::numeric)),
    CONSTRAINT availability_notes_note_check CHECK ((length(note) <= 300))
);

--
-- Name: availability_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.availability_summary WITH (security_invoker='true') AS
 SELECT av.date,
    av.kind,
    m.main_position,
    count(*) FILTER (WHERE av.available) AS available_count,
    count(*) FILTER (WHERE (NOT av.available)) AS unavailable_count
   FROM (public.availability av
     JOIN public.members m ON ((m.id = av.member_id)))
  GROUP BY av.date, av.kind, m.main_position;

--
-- Name: backup_books; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_books (
    id bigint NOT NULL,
    label text NOT NULL,
    path text NOT NULL,
    pages smallint NOT NULL,
    size_bytes integer,
    topics jsonb DEFAULT '{}'::jsonb NOT NULL,
    active boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT backup_books_label_check CHECK (((length(TRIM(BOTH FROM label)) >= 1) AND (length(TRIM(BOTH FROM label)) <= 40))),
    CONSTRAINT backup_books_pages_check CHECK (((pages >= 1) AND (pages <= 600))),
    CONSTRAINT backup_books_path_check CHECK ((path ~ '^book/[0-9a-f-]{36}\.pdf$'::text)),
    CONSTRAINT backup_books_size_bytes_check CHECK (((size_bytes >= 1) AND (size_bytes <= 31457280)))
);

--
-- Name: backup_books_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.backup_books ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.backup_books_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: backup_bpm; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_bpm (
    code text NOT NULL,
    bpm smallint NOT NULL,
    meter text DEFAULT '4/4'::text NOT NULL,
    updated_by text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT backup_bpm_bpm_check CHECK (((bpm >= 20) AND (bpm <= 320))),
    CONSTRAINT backup_bpm_code_check CHECK ((code ~ '^[a-z0-9+]{1,6}$'::text)),
    CONSTRAINT backup_bpm_meter_check CHECK ((meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT backup_bpm_updated_by_check CHECK ((length(updated_by) <= 30))
);

--
-- Name: backup_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_log (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    ok boolean DEFAULT true NOT NULL,
    size_bytes bigint,
    note text,
    kind text DEFAULT 'backup'::text NOT NULL,
    counts jsonb,
    files integer,
    artifact text,
    source_at timestamp with time zone,
    CONSTRAINT backup_log_artifact_check CHECK ((length(artifact) <= 120)),
    CONSTRAINT backup_log_kind_check CHECK ((kind = ANY (ARRAY['backup'::text, 'restore'::text]))),
    CONSTRAINT backup_log_note_check CHECK ((length(note) <= 300))
);

--
-- Name: backup_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.backup_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.backup_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: backup_songs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_songs (
    id bigint NOT NULL,
    book_id bigint,
    code text NOT NULL,
    title text NOT NULL,
    key text,
    topic smallint,
    page smallint,
    pages smallint DEFAULT 1 NOT NULL,
    images text[],
    norm text GENERATED ALWAYS AS (lower(regexp_replace(title, '[\s\(\)\[\]·.,!?''"-]'::text, ''::text, 'g'::text))) STORED,
    hidden boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT backup_songs_check CHECK ((((book_id IS NOT NULL) AND (page IS NOT NULL)) OR ((book_id IS NULL) AND (images IS NOT NULL) AND public.paths_ok(images, 'backup/'::text)))),
    CONSTRAINT backup_songs_code_check CHECK ((code ~ '^[a-z0-9+]{1,6}$'::text)),
    CONSTRAINT backup_songs_key_check CHECK ((key ~ '^[a-g]$'::text)),
    CONSTRAINT backup_songs_page_check CHECK (((page >= 1) AND (page <= 600))),
    CONSTRAINT backup_songs_pages_check CHECK (((pages >= 1) AND (pages <= 12))),
    CONSTRAINT backup_songs_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 80))),
    CONSTRAINT backup_songs_topic_check CHECK (((topic >= 0) AND (topic <= 9)))
);

--
-- Name: backup_songs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.backup_songs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.backup_songs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: cue_sheets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cue_sheets (
    id bigint NOT NULL,
    service_id uuid NOT NULL,
    path text,
    pages smallint,
    images text[],
    by_id uuid DEFAULT auth.uid(),
    by_name text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT cue_sheets_by_name_check CHECK ((length(by_name) <= 30)),
    CONSTRAINT cue_sheets_check CHECK (((num_nonnulls(path, images) = 1) AND ((path IS NULL) OR (pages IS NOT NULL)))),
    CONSTRAINT cue_sheets_images_check CHECK (((images IS NULL) OR ((cardinality(images) >= 1) AND (cardinality(images) <= 12)))),
    CONSTRAINT cue_sheets_pages_check CHECK (((pages IS NULL) OR ((pages >= 1) AND (pages <= 40)))),
    CONSTRAINT cue_sheets_path_check CHECK (((path IS NULL) OR (path ~ '^cue/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'::text)))
);

--
-- Name: cue_sheets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.cue_sheets ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.cue_sheets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: eval_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.eval_items (
    code text NOT NULL,
    area text NOT NULL,
    label text NOT NULL,
    sort_order integer NOT NULL
);

--
-- Name: forecast_exits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.forecast_exits (
    id bigint NOT NULL,
    member_id uuid NOT NULL,
    scenario text NOT NULL,
    reason text NOT NULL,
    out_term smallint NOT NULL,
    back_term smallint,
    note text,
    created_by uuid DEFAULT auth.uid(),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT forecast_exits_back_term_check CHECK (((back_term >= 1) AND (back_term <= 200))),
    CONSTRAINT forecast_exits_check CHECK (((back_term IS NULL) OR (back_term > out_term))),
    CONSTRAINT forecast_exits_note_check CHECK ((length(note) <= 100)),
    CONSTRAINT forecast_exits_out_term_check CHECK (((out_term >= 1) AND (out_term <= 200))),
    CONSTRAINT forecast_exits_reason_code_check CHECK ((reason ~ '^[a-z][a-z0-9_]{0,29}$'::text)),
    CONSTRAINT forecast_exits_scenario_check CHECK ((scenario = ANY (ARRAY['opt'::text, 'pess'::text])))
);

--
-- Name: forecast_exits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.forecast_exits ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.forecast_exits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: forecast_heirs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.forecast_heirs (
    role_title text NOT NULL,
    member_id uuid NOT NULL,
    rank smallint DEFAULT 1 NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT forecast_heirs_rank_check CHECK (((rank >= 1) AND (rank <= 2)))
);

--
-- Name: guests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.guests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    positions text[] DEFAULT '{}'::text[] NOT NULL,
    phone text,
    note text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT guests_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 30))),
    CONSTRAINT guests_note_check CHECK ((length(note) <= 200)),
    CONSTRAINT guests_phone_check CHECK (((phone IS NULL) OR (phone ~ '^[0-9\-]{9,13}$'::text)))
);

--
-- Name: ink_extra; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ink_extra (
    id bigint NOT NULL,
    target text NOT NULL,
    ver text,
    service_id uuid,
    page smallint NOT NULL,
    cid text NOT NULL,
    stroke jsonb NOT NULL,
    author uuid,
    author_name text,
    valid_from date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_from date,
    deleted_at timestamp with time zone,
    deleted_by uuid,
    CONSTRAINT ink_extra_author_name_check CHECK ((length(author_name) <= 30)),
    CONSTRAINT ink_extra_cid_check CHECK ((cid ~ '^[A-Za-z0-9_-]{8,40}$'::text)),
    CONSTRAINT ink_extra_page_check CHECK (((page >= 1) AND (page <= 40))),
    CONSTRAINT ink_extra_stroke_check CHECK (((jsonb_typeof(stroke) = 'object'::text) AND (pg_column_size(stroke) < 60000))),
    CONSTRAINT ink_extra_target_check CHECK ((target ~ '^(a:[0-9]{1,12}|p:[0-9]{1,12}|x:[0-9]{1,12}|t:[0-9]{1,12}|q:[0-9]{1,12}|b:[a-z0-9+]{1,8})$'::text)),
    CONSTRAINT ink_extra_ver_check CHECK ((ver ~ '^(c?[0-9]{1,12})$'::text))
);

--
-- Name: ink_extra_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.ink_extra ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ink_extra_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: interview_evaluations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.interview_evaluations (
    application_id uuid NOT NULL,
    interviewer_id uuid NOT NULL,
    scores jsonb DEFAULT '{}'::jsonb NOT NULL,
    note text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    stage_id uuid NOT NULL,
    CONSTRAINT interview_evaluations_note_check CHECK ((length(note) <= 1000))
);

--
-- Name: lineup_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lineup_history (
    id bigint NOT NULL,
    service_date date NOT NULL,
    "position" text NOT NULL,
    slot smallint DEFAULT 1 NOT NULL,
    person_name text NOT NULL,
    is_guest boolean DEFAULT false NOT NULL,
    member_id uuid,
    CONSTRAINT lineup_history_person_name_check CHECK (((length(TRIM(BOTH FROM person_name)) >= 1) AND (length(TRIM(BOTH FROM person_name)) <= 30))),
    CONSTRAINT lineup_history_slot_check CHECK (((slot >= 1) AND (slot <= 8)))
);

--
-- Name: lineup_history_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.lineup_history ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.lineup_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: live_changes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.live_changes (
    tbl text NOT NULL,
    actor uuid,
    at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: medley_songs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medley_songs (
    medley_id bigint NOT NULL,
    ord smallint NOT NULL,
    song_id bigint NOT NULL,
    key text,
    CONSTRAINT medley_songs_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT medley_songs_ord_check CHECK (((ord >= 1) AND (ord <= 8)))
);

--
-- Name: medleys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medleys (
    id bigint NOT NULL,
    title text NOT NULL,
    norm text NOT NULL,
    ref_yt text,
    ref_start integer,
    ref_end integer,
    team_sec integer,
    memo text,
    from_song text,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    refs jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT medleys_from_song_check CHECK ((length(from_song) <= 120)),
    CONSTRAINT medleys_memo_check CHECK ((length(memo) <= 300)),
    CONSTRAINT medleys_ref_end_check CHECK (((ref_end >= 1) AND (ref_end <= 86400))),
    CONSTRAINT medleys_ref_start_check CHECK (((ref_start >= 0) AND (ref_start <= 86400))),
    CONSTRAINT medleys_ref_yt_check CHECK ((ref_yt ~ '^[A-Za-z0-9_-]{11}$'::text)),
    CONSTRAINT medleys_refs_array CHECK ((jsonb_typeof(refs) = 'array'::text)),
    CONSTRAINT medleys_team_sec_check CHECK (((team_sec >= 10) AND (team_sec <= 3600))),
    CONSTRAINT medleys_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 120)))
);

--
-- Name: medleys_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.medleys ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.medleys_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: member_extra_positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_extra_positions (
    member_id uuid NOT NULL,
    position_code text NOT NULL
);

--
-- Name: member_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_notes (
    member_id uuid NOT NULL,
    note text NOT NULL,
    updated_by uuid DEFAULT auth.uid(),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_notes_note_check CHECK ((length(note) <= 1000))
);

--
-- Name: member_skills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_skills (
    member_id uuid NOT NULL,
    position_code text NOT NULL,
    level smallint NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_skills_level_check CHECK (((level >= 1) AND (level <= 3)))
);

--
-- Name: message_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.message_log (
    id bigint NOT NULL,
    application_id uuid NOT NULL,
    template_code text NOT NULL,
    sent_by uuid DEFAULT auth.uid(),
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    note text,
    CONSTRAINT message_log_note_check CHECK ((length(note) <= 200))
);

--
-- Name: message_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.message_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.message_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: message_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.message_templates (
    code text NOT NULL,
    title text NOT NULL,
    timing text NOT NULL,
    sensitive boolean DEFAULT false NOT NULL,
    body text NOT NULL,
    sort_order integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: metro_live; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.metro_live (
    service_id uuid NOT NULL,
    on_ boolean DEFAULT false NOT NULL,
    bpm integer,
    meter text,
    t0 bigint,
    ord integer,
    title text,
    by_id uuid,
    by_name text,
    seq integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT metro_live_bpm_check CHECK (((bpm >= 20) AND (bpm <= 320))),
    CONSTRAINT metro_live_by_name_check CHECK ((length(by_name) <= 30)),
    CONSTRAINT metro_live_meter_check CHECK ((meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT metro_live_title_check CHECK ((length(title) <= 80))
);

--
-- Name: ministries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ministries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    required_positions text[] DEFAULT '{}'::text[] NOT NULL,
    response_mode text DEFAULT 'monthly'::text NOT NULL,
    response_open boolean DEFAULT true NOT NULL,
    response_deadline date,
    target_mode text DEFAULT 'all'::text NOT NULL,
    practice_mode text DEFAULT 'poll'::text NOT NULL,
    poll_from date,
    poll_to date,
    poll_day_start time without time zone DEFAULT '10:00:00'::time without time zone NOT NULL,
    poll_day_end time without time zone DEFAULT '23:00:00'::time without time zone NOT NULL,
    practice_minutes integer DEFAULT 120 NOT NULL,
    poll_deadline date,
    poll_open boolean DEFAULT false NOT NULL,
    note text,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    poll_dates date[],
    CONSTRAINT ministries_check CHECK ((poll_day_end > poll_day_start)),
    CONSTRAINT ministries_check1 CHECK (((poll_from IS NULL) OR (poll_to IS NULL) OR ((poll_to >= poll_from) AND ((poll_to - poll_from) <= 30)))),
    CONSTRAINT ministries_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 40))),
    CONSTRAINT ministries_note_check CHECK ((length(note) <= 300)),
    CONSTRAINT ministries_poll_dates_check CHECK (((poll_dates IS NULL) OR ((cardinality(poll_dates) >= 1) AND (cardinality(poll_dates) <= 31)))),
    CONSTRAINT ministries_practice_minutes_check CHECK (((practice_minutes >= 30) AND (practice_minutes <= 480))),
    CONSTRAINT ministries_practice_mode_check CHECK ((practice_mode = ANY (ARRAY['fixed'::text, 'poll'::text]))),
    CONSTRAINT ministries_response_mode_check CHECK ((response_mode = ANY (ARRAY['monthly'::text, 'separate'::text]))),
    CONSTRAINT ministries_target_mode_check CHECK ((target_mode = ANY (ARRAY['all'::text, 'custom'::text])))
);

--
-- Name: ministry_availability; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ministry_availability (
    service_id uuid NOT NULL,
    member_id uuid NOT NULL,
    available boolean NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    maybe boolean DEFAULT false NOT NULL,
    reason_tag text,
    reason text,
    CONSTRAINT ministry_availability_maybe_check CHECK (((NOT (available AND maybe)) AND ((reason_tag IS NULL) OR (length(reason_tag) <= 20)) AND ((reason IS NULL) OR (length(reason) <= 200)) AND ((NOT available) OR ((reason_tag IS NULL) AND (reason IS NULL)))))
);

--
-- Name: ministry_poll; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ministry_poll (
    ministry_id uuid NOT NULL,
    member_id uuid NOT NULL,
    slots text[] DEFAULT '{}'::text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ministry_poll_slots_check CHECK ((cardinality(slots) <= 1500))
);

--
-- Name: ministry_practices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ministry_practices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ministry_id uuid NOT NULL,
    practice_date date NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    service_id uuid,
    CONSTRAINT ministry_practices_check CHECK ((end_time > start_time))
);

--
-- Name: ministry_targets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ministry_targets (
    ministry_id uuid NOT NULL,
    member_id uuid NOT NULL
);

--
-- Name: my_pages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.my_pages (
    id bigint NOT NULL,
    member_id uuid DEFAULT auth.uid() NOT NULL,
    name text NOT NULL,
    path text,
    pages smallint,
    images text[],
    scope text NOT NULL,
    service_id uuid,
    song_id bigint,
    anchor text DEFAULT 'start'::text NOT NULL,
    share_part text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT my_pages_anchor_check CHECK ((length(anchor) <= 60)),
    CONSTRAINT my_pages_check CHECK (((num_nonnulls(path, images) = 1) AND ((path IS NULL) OR (pages IS NOT NULL)))),
    CONSTRAINT my_pages_check1 CHECK ((((scope = 'once'::text) = (service_id IS NOT NULL)) AND ((scope = 'song'::text) = (song_id IS NOT NULL)))),
    CONSTRAINT my_pages_images_check CHECK (((images IS NULL) OR ((cardinality(images) >= 1) AND (cardinality(images) <= 12)))),
    CONSTRAINT my_pages_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 40))),
    CONSTRAINT my_pages_pages_check CHECK (((pages IS NULL) OR ((pages >= 1) AND (pages <= 40)))),
    CONSTRAINT my_pages_path_check CHECK (((path IS NULL) OR (path ~ '^mine/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'::text))),
    CONSTRAINT my_pages_scope_check CHECK ((scope = ANY (ARRAY['once'::text, 'every'::text, 'song'::text])))
);

--
-- Name: my_pages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.my_pages ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.my_pages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: news_seen; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.news_seen (
    member_id uuid NOT NULL,
    ver text NOT NULL,
    seen_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT news_seen_ver_check CHECK ((length(ver) <= 20))
);

--
-- Name: notification_inbox; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_inbox (
    notification_id bigint NOT NULL,
    member_id uuid NOT NULL,
    title text NOT NULL,
    body text,
    read_at timestamp with time zone,
    CONSTRAINT notification_inbox_body_check CHECK ((length(body) <= 600)),
    CONSTRAINT notification_inbox_title_check CHECK ((length(title) <= 120))
);

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id bigint NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    body text,
    url text,
    target_label text,
    recipients integer DEFAULT 0 NOT NULL,
    pushed integer DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ctx_key text,
    CONSTRAINT notifications_body_check CHECK ((length(body) <= 600)),
    CONSTRAINT notifications_ctx_key_check CHECK ((length(ctx_key) <= 200)),
    CONSTRAINT notifications_kind_check CHECK ((kind = ANY (ARRAY['open'::text, 'minopen'::text, 'poll'::text, 'remind'::text, 'lineup'::text, 'practice'::text, 'apply'::text, 'trainee'::text, 'notice'::text, 'message'::text, 'prayer'::text, 'birthday'::text, 'conti'::text]))),
    CONSTRAINT notifications_target_label_check CHECK ((length(target_label) <= 120)),
    CONSTRAINT notifications_title_check CHECK ((length(title) <= 120)),
    CONSTRAINT notifications_url_check CHECK ((length(url) <= 300))
);

--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.notifications ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: notify_sent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notify_sent (
    key text NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    done boolean DEFAULT true NOT NULL,
    claimed_at timestamp with time zone,
    CONSTRAINT notify_sent_key_check CHECK ((length(key) <= 200))
);

--
-- Name: notify_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notify_settings (
    kind text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    schedule jsonb,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT notify_settings_body_check CHECK ((length(body) <= 300)),
    CONSTRAINT notify_settings_kind_check CHECK ((kind = ANY (ARRAY['open'::text, 'minopen'::text, 'poll'::text, 'remind'::text, 'lineup'::text, 'practice'::text, 'apply'::text, 'trainee'::text, 'notice'::text, 'prayer_new'::text, 'prayer_remind'::text, 'prayer_urgent'::text, 'birthday_soon'::text, 'birthday_today'::text, 'conti_up'::text, 'conti_edit'::text, 'conti_open'::text, 'conti_remind'::text, 'sat_vote'::text, 'sat_decide'::text, 'proc'::text, 'applied_up'::text, 'backup_pick'::text, 'backup_edit'::text]))),
    CONSTRAINT notify_settings_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 80)))
);

--
-- Name: nurture_grades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nurture_grades (
    member_id uuid NOT NULL,
    grade text NOT NULL,
    prev_grade text,
    changed_at timestamp with time zone,
    synced_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT nurture_grades_grade_check CHECK ((grade = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'D'::text, 'E'::text]))),
    CONSTRAINT nurture_grades_prev_grade_check CHECK ((prev_grade = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'D'::text, 'E'::text])))
);

--
-- Name: nurture_sync; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nurture_sync (
    id smallint DEFAULT 1 NOT NULL,
    synced_at timestamp with time zone,
    ok boolean,
    matched integer,
    missing jsonb,
    error text,
    by_name text,
    CONSTRAINT nurture_sync_id_check CHECK ((id = 1))
);

--
-- Name: occasions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.occasions (
    code text NOT NULL,
    name text NOT NULL,
    rule jsonb NOT NULL,
    sort_order smallint DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    rt_sec integer,
    CONSTRAINT occasions_code_check CHECK ((code ~ '^[a-z][a-z0-9_]{0,29}$'::text)),
    CONSTRAINT occasions_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 12))),
    CONSTRAINT occasions_rt_sec_check CHECK (((rt_sec IS NULL) OR ((rt_sec >= 300) AND (rt_sec <= 5400)))),
    CONSTRAINT occasions_rule_check CHECK (public.rule_ok(rule))
);

--
-- Name: COLUMN occasions.rt_sec; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.occasions.rt_sec IS '4.3.4.3 이 특별순서가 있는 주일의 목표 RT(초). 비우면 나머지 주일 값. 둘 이상 겹치면 짧은 값';

--
-- Name: ops_secrets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ops_secrets (
    name text NOT NULL,
    value text NOT NULL,
    note text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ops_secrets_name_check CHECK ((name ~ '^[A-Z][A-Z0-9_]{1,40}$'::text)),
    CONSTRAINT ops_secrets_note_check CHECK ((length(note) <= 200)),
    CONSTRAINT ops_secrets_value_check CHECK ((length(value) <= 4000))
);

--
-- Name: part_picks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.part_picks (
    member_id uuid DEFAULT auth.uid() NOT NULL,
    service_id uuid NOT NULL,
    song_id bigint,
    part_sheet_id bigint NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    proc_id bigint,
    extra_id bigint,
    tgt text GENERATED ALWAYS AS (COALESCE(('s:'::text || (song_id)::text), ('p:'::text || (proc_id)::text), ('x:'::text || (extra_id)::text))) STORED NOT NULL,
    CONSTRAINT part_picks_target_check CHECK ((num_nonnulls(song_id, proc_id, extra_id) = 1))
);

--
-- Name: part_sheets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.part_sheets (
    id bigint NOT NULL,
    song_id bigint,
    part text NOT NULL,
    name text NOT NULL,
    key text,
    pages smallint NOT NULL,
    path text NOT NULL,
    size_bytes integer,
    thumb text,
    created_by uuid DEFAULT auth.uid(),
    by_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    proc_id bigint,
    extra_id bigint,
    CONSTRAINT part_sheets_by_name_check CHECK ((length(by_name) <= 30)),
    CONSTRAINT part_sheets_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT part_sheets_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 60))),
    CONSTRAINT part_sheets_pages_check CHECK (((pages >= 1) AND (pages <= 40))),
    CONSTRAINT part_sheets_size_bytes_check CHECK (((size_bytes >= 1) AND (size_bytes <= 30000000))),
    CONSTRAINT part_sheets_target_check CHECK (((num_nonnulls(song_id, proc_id, extra_id) = 1) AND (path ~ '^parts/[px]?[0-9]+/[0-9a-f-]{36}\.pdf$'::text) AND (path ~~ (('parts/'::text || COALESCE((song_id)::text, ('p'::text || (proc_id)::text), ('x'::text || (extra_id)::text))) || '/%'::text)))),
    CONSTRAINT part_sheets_thumb_check CHECK ((length(thumb) <= 60000))
);

--
-- Name: part_sheets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.part_sheets ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.part_sheets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: pledge_talks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pledge_talks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    talk_date date DEFAULT CURRENT_DATE NOT NULL,
    kind text NOT NULL,
    body text NOT NULL,
    author_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pledge_talks_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 2000))),
    CONSTRAINT pledge_talks_kind_check CHECK ((kind = ANY (ARRAY['quarter'::text, 'half'::text, 'etc'::text])))
);

--
-- Name: pledge_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pledge_versions (
    id bigint NOT NULL,
    title text NOT NULL,
    content text NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: pledge_versions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.pledge_versions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.pledge_versions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: pledges; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pledges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    CONSTRAINT pledges_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 500)))
);

--
-- Name: poll_options; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.poll_options (
    id bigint NOT NULL,
    poll_id bigint NOT NULL,
    label text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    CONSTRAINT poll_options_label_check CHECK (((length(TRIM(BOTH FROM label)) >= 1) AND (length(TRIM(BOTH FROM label)) <= 40)))
);

--
-- Name: poll_options_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.poll_options ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.poll_options_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: poll_votes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.poll_votes (
    poll_id bigint NOT NULL,
    option_id bigint NOT NULL,
    member_id uuid NOT NULL,
    voted_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: polls_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.polls ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.polls_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.positions (
    code text NOT NULL,
    name text NOT NULL,
    kind text NOT NULL,
    max_count integer NOT NULL,
    sort_order integer NOT NULL,
    is_recruiting boolean DEFAULT true NOT NULL,
    base_count integer DEFAULT 1 NOT NULL,
    short_name text,
    active boolean DEFAULT true NOT NULL,
    can_cue boolean DEFAULT false NOT NULL,
    can_metro boolean DEFAULT false NOT NULL,
    CONSTRAINT positions_counts_check CHECK ((((base_count >= 0) AND (base_count <= 8)) AND ((max_count >= 1) AND (max_count <= 8)) AND (base_count <= max_count))),
    CONSTRAINT positions_kind_check CHECK ((kind = ANY (ARRAY['leader'::text, 'vocal'::text, 'band'::text]))),
    CONSTRAINT positions_max_count_check CHECK ((max_count > 0)),
    CONSTRAINT positions_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 12))),
    CONSTRAINT positions_short_name_check CHECK (((short_name IS NULL) OR ((length(TRIM(BOTH FROM short_name)) >= 1) AND (length(TRIM(BOTH FROM short_name)) <= 6))))
);

--
-- Name: posting_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.posting_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    posting_id uuid NOT NULL,
    sort_order integer NOT NULL,
    kind text NOT NULL,
    label text NOT NULL,
    help text,
    options jsonb DEFAULT '[]'::jsonb NOT NULL,
    required boolean DEFAULT false NOT NULL,
    positions text[],
    field text,
    hidden_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT posting_questions_field_check CHECK ((field = ANY (ARRAY['q_practice'::text, 'q_sunday'::text, 'q_group'::text, 'cohort'::text, 'birth_date'::text, 'small_group'::text, 'gender'::text, 'motivation'::text, 'goal'::text]))),
    CONSTRAINT posting_questions_help_check CHECK ((length(help) <= 300)),
    CONSTRAINT posting_questions_kind_check CHECK ((kind = ANY (ARRAY['short'::text, 'long'::text, 'one'::text, 'many'::text, 'agree'::text, 'number'::text, 'date'::text]))),
    CONSTRAINT posting_questions_label_check CHECK (((length(TRIM(BOTH FROM label)) >= 1) AND (length(TRIM(BOTH FROM label)) <= 200)))
);

--
-- Name: posting_stages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.posting_stages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    posting_id uuid NOT NULL,
    sort_order integer NOT NULL,
    kind text NOT NULL,
    name text NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    hidden_at timestamp with time zone,
    CONSTRAINT posting_stages_kind_check CHECK ((kind = ANY (ARRAY['doc'::text, 'eval'::text, 'trainee'::text, 'final'::text]))),
    CONSTRAINT posting_stages_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 20)))
);

--
-- Name: postings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.postings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    cohort smallint,
    status text DEFAULT 'draft'::text NOT NULL,
    opens_on date,
    closes_on date,
    positions text[] DEFAULT '{}'::text[] NOT NULL,
    intro text,
    agree_note text,
    privacy_items text,
    slug text,
    copied_from uuid,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT postings_agree_note_check CHECK ((length(agree_note) <= 300)),
    CONSTRAINT postings_cohort_check CHECK (((cohort >= 1) AND (cohort <= 200))),
    CONSTRAINT postings_intro_check CHECK ((length(intro) <= 500)),
    CONSTRAINT postings_privacy_items_check CHECK ((length(privacy_items) <= 500)),
    CONSTRAINT postings_slug_check CHECK ((slug ~ '^[a-z0-9-]{2,40}$'::text)),
    CONSTRAINT postings_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'open'::text, 'closed'::text]))),
    CONSTRAINT postings_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 40)))
);

--
-- Name: practice_answers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.practice_answers (
    practice_id uuid NOT NULL,
    member_id uuid NOT NULL,
    available boolean NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    maybe boolean DEFAULT false NOT NULL,
    reason_tag text,
    reason text,
    CONSTRAINT practice_answers_maybe_check CHECK (((NOT (available AND maybe)) AND ((reason_tag IS NULL) OR (length(reason_tag) <= 20)) AND ((reason IS NULL) OR (length(reason) <= 200)) AND ((NOT available) OR ((reason_tag IS NULL) AND (reason IS NULL)))))
);

--
-- Name: practice_attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.practice_attendance (
    practice_id uuid NOT NULL,
    member_id uuid NOT NULL,
    status text NOT NULL,
    reason_tag text,
    reason text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT practice_attendance_reason_check CHECK ((length(reason) <= 200)),
    CONSTRAINT practice_attendance_reason_tag_check CHECK ((length(reason_tag) <= 20)),
    CONSTRAINT practice_attendance_status_check CHECK ((status = ANY (ARRAY['present'::text, 'late'::text, 'absent'::text])))
);

--
-- Name: practice_votes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.practice_votes (
    meeting_date date NOT NULL,
    poll_id bigint,
    prev_start time without time zone,
    prev_end time without time zone,
    new_start time without time zone,
    new_end time without time zone,
    state text DEFAULT 'voting'::text NOT NULL,
    decided_at timestamp with time zone,
    decided_by uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT practice_votes_state_check CHECK ((state = ANY (ARRAY['voting'::text, 'confirmed'::text, 'reverted'::text, 'cancelled'::text])))
);

--
-- Name: prayer_taps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prayer_taps (
    id bigint NOT NULL,
    week_of date NOT NULL,
    member_id uuid NOT NULL,
    tapped_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: prayer_taps_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.prayer_taps ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.prayer_taps_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: prayers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prayers (
    id bigint NOT NULL,
    member_id uuid NOT NULL,
    author_id uuid DEFAULT auth.uid(),
    body text NOT NULL,
    urgent boolean DEFAULT false NOT NULL,
    week_of date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    hidden_at timestamp with time zone,
    hidden_by uuid,
    anon boolean DEFAULT false NOT NULL,
    share boolean DEFAULT true NOT NULL,
    CONSTRAINT prayers_body_check CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 500)))
);

--
-- Name: prayers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.prayers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.prayers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: proc_kinds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proc_kinds (
    code text NOT NULL,
    name text NOT NULL,
    tag text,
    rule text DEFAULT 'always'::text NOT NULL,
    sort_order smallint DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    occasion text,
    CONSTRAINT proc_kinds_code_check CHECK (((code ~ '^[a-z][a-z0-9_]{0,29}$'::text) AND (code <> ALL (ARRAY['conti'::text, 'applied'::text, 'backup'::text])))),
    CONSTRAINT proc_kinds_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 12))),
    CONSTRAINT proc_kinds_rule_check CHECK (((rule = ANY (ARRAY['always'::text, 'occasion'::text, 'toggle'::text])) AND ((rule <> 'occasion'::text) OR (occasion IS NOT NULL)))),
    CONSTRAINT proc_kinds_tag_check CHECK (((tag IS NULL) OR ((length(TRIM(BOTH FROM tag)) >= 1) AND (length(TRIM(BOTH FROM tag)) <= 4))))
);

--
-- Name: services; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.services (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    service_date date NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    note text,
    published_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ministry_id uuid,
    label text,
    start_time time without time zone,
    end_time time without time zone,
    sort_order integer DEFAULT 0 NOT NULL,
    communion boolean,
    flow text[],
    flow_at timestamp with time zone,
    flow_by text,
    entrance_on boolean,
    occasions jsonb,
    CONSTRAINT services_flow_by_check CHECK ((length(flow_by) <= 30)),
    CONSTRAINT services_flow_check CHECK (public.flow_ok(flow)),
    CONSTRAINT services_label_check CHECK ((length(label) <= 30)),
    CONSTRAINT services_occasions_check CHECK (public.occ_map_ok(occasions)),
    CONSTRAINT services_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text]))),
    CONSTRAINT services_time_order CHECK (((start_time IS NULL) OR (end_time IS NULL) OR (end_time > start_time)))
);

--
-- Name: COLUMN services.communion; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.services.communion IS '성찬식 여부 (null = 자동: 첫째 주 주일)';

--
-- Name: COLUMN services.flow; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.services.flow IS '예배 순서 (null = 기본). conti · blessing · entrance · applied · backup · communion · communion2 · offering · benediction · x:<특별순서 id>';

--
-- Name: COLUMN services.entrance_on; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.services.entrance_on IS '등단송 쓰기 (null = 자동: 사역 켬 · 주일 끔)';

--
-- Name: published_lineups; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.published_lineups WITH (security_invoker='false') AS
 SELECT s.service_date,
    s.note,
    p.sort_order,
    p.code AS position_code,
    p.name AS position_name,
    a.slot,
    a.member_id,
    COALESCE(m.name, (g.name || ' (객원)'::text),
        CASE
            WHEN a.is_guest THEN (a.former_name || ' (객원)'::text)
            ELSE (a.former_name || ' (탈퇴)'::text)
        END, '탈퇴한 멤버'::text) AS member_name,
    a.is_singer_leader,
    a.is_band_master,
    s.id AS service_id,
    s.ministry_id,
    mi.name AS ministry_name,
    s.label,
    s.start_time,
    s.end_time,
    a.is_guest
   FROM (((((public.services s
     JOIN public.assignments a ON ((a.service_id = s.id)))
     JOIN public.positions p ON ((p.code = a.position_code)))
     LEFT JOIN public.members m ON ((m.id = a.member_id)))
     LEFT JOIN public.guests g ON ((g.id = a.guest_id)))
     LEFT JOIN public.ministries mi ON ((mi.id = s.ministry_id)))
  WHERE ((s.status = 'published'::text) AND public.is_member());

--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    endpoint text NOT NULL,
    member_id uuid NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    CONSTRAINT push_subscriptions_auth_check CHECK ((length(auth) <= 100)),
    CONSTRAINT push_subscriptions_endpoint_check CHECK ((length(endpoint) <= 1000)),
    CONSTRAINT push_subscriptions_p256dh_check CHECK ((length(p256dh) <= 200)),
    CONSTRAINT push_subscriptions_user_agent_check CHECK ((length(user_agent) <= 300))
);

--
-- Name: role_titles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_titles (
    code text NOT NULL,
    name text NOT NULL,
    short text,
    sort_order smallint DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT role_titles_code_check CHECK ((code ~ '^[a-z][a-z0-9_]{0,29}$'::text)),
    CONSTRAINT role_titles_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 12))),
    CONSTRAINT role_titles_short_check CHECK (((short IS NULL) OR ((length(TRIM(BOTH FROM short)) >= 1) AND (length(TRIM(BOTH FROM short)) <= 4))))
);

--
-- Name: service_extras; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_extras (
    id bigint NOT NULL,
    service_id uuid NOT NULL,
    title text NOT NULL,
    memo text,
    key text,
    path text,
    pages smallint,
    images text[],
    bpm smallint,
    meter text,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT service_extras_bpm_check CHECK (((bpm >= 20) AND (bpm <= 320))),
    CONSTRAINT service_extras_check CHECK (((path IS NULL) OR (path ~~ (('extra/'::text || (service_id)::text) || '/%'::text)))),
    CONSTRAINT service_extras_check1 CHECK (((images IS NULL) OR public.paths_ok(images, (('extra/'::text || (service_id)::text) || '/'::text)))),
    CONSTRAINT service_extras_check2 CHECK (((path IS NULL) OR (images IS NULL))),
    CONSTRAINT service_extras_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT service_extras_memo_check CHECK ((length(memo) <= 300)),
    CONSTRAINT service_extras_meter_check CHECK ((meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT service_extras_pages_check CHECK (((pages >= 1) AND (pages <= 40))),
    CONSTRAINT service_extras_path_check CHECK ((path ~ '^extra/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'::text)),
    CONSTRAINT service_extras_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 60)))
);

--
-- Name: service_extras_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.service_extras ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.service_extras_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: setlist_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.setlist_items (
    id bigint NOT NULL,
    setlist_id bigint NOT NULL,
    ord smallint NOT NULL,
    song_id bigint NOT NULL,
    key text,
    medley boolean DEFAULT false NOT NULL,
    refs jsonb DEFAULT '[]'::jsonb NOT NULL,
    sheet_id bigint,
    page_from smallint,
    page_to smallint,
    duration_sec integer,
    duration_src text,
    memo text,
    bpm smallint,
    meter text,
    diff_key boolean DEFAULT false NOT NULL,
    join_prev boolean DEFAULT false NOT NULL,
    medley_id bigint,
    CONSTRAINT setlist_items_bpm_check CHECK (((bpm >= 20) AND (bpm <= 320))),
    CONSTRAINT setlist_items_duration_sec_check CHECK (((duration_sec >= 0) AND (duration_sec <= 3600))),
    CONSTRAINT setlist_items_duration_src_check CHECK ((duration_src = ANY (ARRAY['manual'::text, 'team'::text, 'video'::text, 'medley'::text, 'live'::text]))),
    CONSTRAINT setlist_items_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT setlist_items_memo_check CHECK ((length(memo) <= 200)),
    CONSTRAINT setlist_items_meter_check CHECK ((meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT setlist_items_ord_check CHECK (((ord >= 1) AND (ord <= 30))),
    CONSTRAINT setlist_items_page_from_check CHECK (((page_from >= 1) AND (page_from <= 200))),
    CONSTRAINT setlist_items_page_to_check CHECK (((page_to >= 1) AND (page_to <= 200))),
    CONSTRAINT setlist_items_refs_check CHECK ((jsonb_typeof(refs) = 'array'::text))
);

--
-- Name: setlist_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.setlist_items ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.setlist_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: setlist_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.setlist_versions (
    setlist_id bigint NOT NULL,
    version integer NOT NULL,
    snapshot jsonb NOT NULL,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    saved_by uuid
);

--
-- Name: setlists; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.setlists (
    id bigint NOT NULL,
    service_date date NOT NULL,
    leaders text[] DEFAULT '{}'::text[] NOT NULL,
    note text,
    source text DEFAULT 'import'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    service_id uuid,
    status text DEFAULT 'published'::text NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    notified_version integer DEFAULT 0 NOT NULL,
    published_at timestamp with time zone,
    updated_at timestamp with time zone,
    updated_by uuid,
    target_sec integer,
    deadline timestamp with time zone,
    pages smallint,
    changes jsonb,
    sheet_changes jsonb,
    sheet_told bigint[],
    playlist_id text,
    playlist_sig text,
    CONSTRAINT setlists_note_check CHECK ((length(note) <= 60)),
    CONSTRAINT setlists_pages_check CHECK (((pages >= 0) AND (pages <= 200))),
    CONSTRAINT setlists_playlist_id_check CHECK (((playlist_id IS NULL) OR (playlist_id ~ '^[A-Za-z0-9_-]{10,64}$'::text))),
    CONSTRAINT setlists_playlist_sig_check CHECK (((playlist_sig IS NULL) OR (length(playlist_sig) <= 80))),
    CONSTRAINT setlists_source_check CHECK ((source = ANY (ARRAY['import'::text, 'platform'::text]))),
    CONSTRAINT setlists_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text]))),
    CONSTRAINT setlists_target_sec_check CHECK (((target_sec >= 60) AND (target_sec <= 7200)))
);

--
-- Name: setlists_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.setlists ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.setlists_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: share_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.share_links (
    id bigint NOT NULL,
    token text NOT NULL,
    label text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone,
    live_topic text DEFAULT replace((gen_random_uuid())::text, '-'::text, ''::text) NOT NULL,
    CONSTRAINT share_links_label_check CHECK (((length(TRIM(BOTH FROM label)) >= 1) AND (length(TRIM(BOTH FROM label)) <= 30))),
    CONSTRAINT share_links_token_check CHECK ((token ~ '^[A-Za-z0-9_-]{20,64}$'::text))
);

--
-- Name: share_links_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.share_links ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.share_links_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: sheet_ink; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sheet_ink (
    id bigint NOT NULL,
    sheet_id bigint NOT NULL,
    page smallint NOT NULL,
    cid text NOT NULL,
    stroke jsonb NOT NULL,
    author uuid,
    author_name text,
    valid_from date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_from date,
    deleted_at timestamp with time zone,
    deleted_by uuid,
    CONSTRAINT sheet_ink_author_name_check CHECK ((length(author_name) <= 30)),
    CONSTRAINT sheet_ink_cid_check CHECK ((cid ~ '^[A-Za-z0-9_-]{8,40}$'::text)),
    CONSTRAINT sheet_ink_page_check CHECK (((page >= 1) AND (page <= 40))),
    CONSTRAINT sheet_ink_stroke_check CHECK (((jsonb_typeof(stroke) = 'object'::text) AND (pg_column_size(stroke) < 60000)))
);

--
-- Name: sheet_ink_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.sheet_ink ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.sheet_ink_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: sheet_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sheet_notes (
    member_id uuid DEFAULT auth.uid() NOT NULL,
    key text NOT NULL,
    page smallint NOT NULL,
    ver text,
    song_id bigint,
    strokes jsonb DEFAULT '[]'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    anorm text,
    CONSTRAINT sheet_notes_key_check CHECK ((key ~ '^(s:[0-9]{1,12}|p:[0-9]{1,12}|a:[0-9]{1,12}|x:[0-9]{1,12}|t:[0-9]{1,12}|q:[0-9]{1,12}|m:[0-9]{1,12}|b:[a-z0-9+]{1,8})$'::text)),
    CONSTRAINT sheet_notes_page_check CHECK (((page >= 1) AND (page <= 200))),
    CONSTRAINT sheet_notes_strokes_check CHECK (((jsonb_typeof(strokes) = 'array'::text) AND (pg_column_size(strokes) < 400000))),
    CONSTRAINT sheet_notes_ver_check CHECK ((length(ver) <= 40))
);

--
-- Name: sheet_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sheet_versions (
    id bigint NOT NULL,
    song_id bigint NOT NULL,
    kind text DEFAULT 'sheet'::text NOT NULL,
    name text NOT NULL,
    key text,
    pages smallint NOT NULL,
    path text NOT NULL,
    size_bytes integer,
    thumb text,
    setlist_id bigint,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    base_id bigint,
    medley_id bigint,
    added_for uuid,
    CONSTRAINT sheet_versions_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT sheet_versions_kind_check CHECK ((kind = ANY (ARRAY['sheet'::text, 'original'::text]))),
    CONSTRAINT sheet_versions_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 60))),
    CONSTRAINT sheet_versions_pages_check CHECK (((pages >= 1) AND (pages <= 40))),
    CONSTRAINT sheet_versions_path_check CHECK ((path ~ '^(sheets|originals)/[0-9]+/[0-9a-f-]{36}\.pdf(#[a-z0-9]{1,16})?$'::text)),
    CONSTRAINT sheet_versions_size_bytes_check CHECK (((size_bytes >= 1) AND (size_bytes <= 30000000))),
    CONSTRAINT sheet_versions_thumb_check CHECK ((length(thumb) <= 60000))
);

--
-- Name: COLUMN sheet_versions.added_for; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sheet_versions.added_for IS '콘티 쓰기 곡 칸에서 파일로 바로 더한 예배 (그 예배에선 콘티에 저장하기 전에도 공유 필기 가능)';

--
-- Name: sheet_versions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.sheet_versions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.sheet_versions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: song_aliases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.song_aliases (
    norm text NOT NULL,
    song_id bigint NOT NULL,
    label text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT song_aliases_label_check CHECK ((length(label) <= 120)),
    CONSTRAINT song_aliases_norm_check CHECK (((length(norm) >= 1) AND (length(norm) <= 120)))
);

--
-- Name: song_refs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.song_refs (
    song_id bigint NOT NULL,
    youtube_id text NOT NULL,
    start_sec integer DEFAULT 0 NOT NULL,
    end_sec integer,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT song_refs_check CHECK (((end_sec IS NULL) OR (end_sec > start_sec))),
    CONSTRAINT song_refs_end_sec_check CHECK (((end_sec >= 1) AND (end_sec <= 86400))),
    CONSTRAINT song_refs_start_sec_check CHECK (((start_sec >= 0) AND (start_sec <= 86400))),
    CONSTRAINT song_refs_youtube_id_check CHECK ((youtube_id ~ '^[A-Za-z0-9_-]{11}$'::text))
);

--
-- Name: songs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.songs (
    id bigint NOT NULL,
    title text NOT NULL,
    norm text NOT NULL,
    main_key text,
    memo text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    team_sec integer,
    team_bpm smallint,
    team_meter text,
    CONSTRAINT songs_main_key_check CHECK ((length(main_key) <= 12)),
    CONSTRAINT songs_memo_check CHECK ((length(memo) <= 300)),
    CONSTRAINT songs_norm_check CHECK (((length(norm) >= 1) AND (length(norm) <= 80))),
    CONSTRAINT songs_team_bpm_check CHECK (((team_bpm >= 20) AND (team_bpm <= 320))),
    CONSTRAINT songs_team_meter_check CHECK ((team_meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT songs_team_sec_check CHECK (((team_sec >= 10) AND (team_sec <= 1800))),
    CONSTRAINT songs_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 80)))
);

--
-- Name: songs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.songs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.songs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: stage_eval_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stage_eval_items (
    stage_id uuid NOT NULL,
    code text NOT NULL,
    area text NOT NULL,
    label text NOT NULL,
    sort_order integer NOT NULL,
    hidden_at timestamp with time zone,
    CONSTRAINT stage_eval_items_area_check CHECK (((length(TRIM(BOTH FROM area)) >= 1) AND (length(TRIM(BOTH FROM area)) <= 40))),
    CONSTRAINT stage_eval_items_code_check CHECK ((code ~ '^[A-Za-z0-9_-]{1,40}$'::text)),
    CONSTRAINT stage_eval_items_label_check CHECK (((length(TRIM(BOTH FROM label)) >= 1) AND (length(TRIM(BOTH FROM label)) <= 100)))
);

--
-- Name: team_meetings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.team_meetings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    meeting_date date NOT NULL,
    title text DEFAULT '팀모임'::text NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    meeting_status text DEFAULT 'tbd'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    practice_start time without time zone,
    practice_end time without time zone,
    practice_cancelled boolean DEFAULT false NOT NULL,
    CONSTRAINT team_meetings_meeting_status_check CHECK ((meeting_status = ANY (ARRAY['yes'::text, 'no'::text, 'tbd'::text])))
);

--
-- Name: team_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.team_settings (
    id integer DEFAULT 1 NOT NULL,
    sat_practice_start time without time zone DEFAULT '11:00:00'::time without time zone NOT NULL,
    sat_practice_end time without time zone DEFAULT '13:30:00'::time without time zone NOT NULL,
    sunday_start time without time zone DEFAULT '09:00:00'::time without time zone NOT NULL,
    sunday_end time without time zone DEFAULT '12:30:00'::time without time zone NOT NULL,
    rec_order text[] DEFAULT '{skill,balance,consecutive,gender}'::text[] NOT NULL,
    rec_basis text DEFAULT 'month'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    resend_warn_hours integer DEFAULT 24 NOT NULL,
    forecast jsonb,
    conti jsonb,
    lineup_cutover date DEFAULT '2026-10-25'::date NOT NULL,
    reason_tags text[],
    remove_reasons text[],
    exit_reasons jsonb,
    streak_limit smallint,
    flow_default text[],
    worship_dow integer DEFAULT 0 NOT NULL,
    worship_name text DEFAULT '주일'::text NOT NULL,
    features jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT team_settings_check CHECK (((sat_practice_end > sat_practice_start) AND (sunday_end > sunday_start))),
    CONSTRAINT team_settings_exit_reasons_check CHECK (public.exit_reasons_ok(exit_reasons)),
    CONSTRAINT team_settings_features_check CHECK ((jsonb_typeof(features) = 'object'::text)),
    CONSTRAINT team_settings_flow_default_check CHECK (public.flow_default_ok(flow_default)),
    CONSTRAINT team_settings_id_check CHECK ((id = 1)),
    CONSTRAINT team_settings_reason_tags_check CHECK (public.text_list_ok(reason_tags, 12, 20)),
    CONSTRAINT team_settings_rec_basis_check CHECK ((rec_basis = ANY (ARRAY['month'::text, 'quarter'::text]))),
    CONSTRAINT team_settings_rec_order_check CHECK (((rec_order <@ ARRAY['skill'::text, 'balance'::text, 'consecutive'::text, 'gender'::text]) AND (cardinality(rec_order) = 4))),
    CONSTRAINT team_settings_remove_reasons_check CHECK (public.text_list_ok(remove_reasons, 12, 20)),
    CONSTRAINT team_settings_resend_warn_hours_check CHECK (((resend_warn_hours >= 0) AND (resend_warn_hours <= 168))),
    CONSTRAINT team_settings_streak_limit_check CHECK (((streak_limit IS NULL) OR ((streak_limit >= 2) AND (streak_limit <= 20)))),
    CONSTRAINT team_settings_worship_check CHECK ((((worship_dow >= 0) AND (worship_dow <= 6)) AND (worship_name ~ '^[가-힣]{1,5}일$'::text)))
);

--
-- Name: trainee_postpones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trainee_postpones (
    id bigint NOT NULL,
    application_id uuid NOT NULL,
    from_week integer NOT NULL,
    weeks integer DEFAULT 1 NOT NULL,
    reason text,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT trainee_postpones_from_week_check CHECK (((from_week >= 1) AND (from_week <= 26))),
    CONSTRAINT trainee_postpones_reason_check CHECK ((length(reason) <= 200)),
    CONSTRAINT trainee_postpones_weeks_check CHECK (((weeks >= 1) AND (weeks <= 4)))
);

--
-- Name: trainee_postpones_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.trainee_postpones ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.trainee_postpones_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: trainee_weeks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trainee_weeks (
    application_id uuid NOT NULL,
    week integer NOT NULL,
    leader_id uuid,
    sat_attended boolean,
    sun_attended boolean,
    note text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    "values" jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT trainee_weeks_note_check CHECK ((length(note) <= 500)),
    CONSTRAINT trainee_weeks_week_check CHECK (((week >= 1) AND (week <= 26)))
);

--
-- Name: video_songs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.video_songs (
    video_id text NOT NULL,
    song_id bigint NOT NULL,
    start_sec integer DEFAULT 0 NOT NULL,
    end_sec integer,
    medley boolean DEFAULT false NOT NULL,
    located boolean DEFAULT true NOT NULL,
    seg text DEFAULT 'solo'::text NOT NULL,
    grp text,
    grp_sec integer,
    CONSTRAINT video_songs_check CHECK (((end_sec IS NULL) OR (end_sec > start_sec))),
    CONSTRAINT video_songs_end_sec_check CHECK (((end_sec >= 1) AND (end_sec <= 86400))),
    CONSTRAINT video_songs_grp_check CHECK (((grp IS NULL) OR (grp ~ '^[0-9]+(\+[0-9]+)+$'::text))),
    CONSTRAINT video_songs_grp_sec_check CHECK (((grp_sec IS NULL) OR ((grp_sec >= 1) AND (grp_sec <= 86400)))),
    CONSTRAINT video_songs_seg_check CHECK ((seg = ANY (ARRAY['solo'::text, 'medley'::text, 'split'::text, 'unsure'::text, 'odd'::text]))),
    CONSTRAINT video_songs_start_sec_check CHECK (((start_sec >= 0) AND (start_sec <= 86400)))
);

--
-- Name: video_sync; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.video_sync (
    id integer DEFAULT 1 NOT NULL,
    playlist text DEFAULT ''::text NOT NULL,
    page_token text,
    pending boolean DEFAULT true NOT NULL,
    full_done boolean DEFAULT false NOT NULL,
    last_run timestamp with time zone,
    last_day date,
    last_result jsonb,
    rule_ver integer DEFAULT 0 NOT NULL,
    CONSTRAINT video_sync_id_check CHECK ((id = 1))
);

--
-- Name: viewer_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.viewer_orders (
    member_id uuid DEFAULT auth.uid() NOT NULL,
    scope text NOT NULL,
    keys text[] NOT NULL,
    base text[],
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT viewer_orders_base_check CHECK (((base IS NULL) OR (cardinality(base) <= 200))),
    CONSTRAINT viewer_orders_keys_check CHECK ((cardinality(keys) <= 200)),
    CONSTRAINT viewer_orders_scope_check CHECK (((scope = 'default'::text) OR (scope ~ '^[0-9a-f-]{36}$'::text)))
);

--
-- Name: worship_proc; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.worship_proc (
    id bigint NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    key text,
    path text,
    pages smallint,
    images text[],
    start_date date DEFAULT CURRENT_DATE NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    removed boolean DEFAULT false NOT NULL,
    bpm smallint,
    meter text,
    CONSTRAINT worship_proc_bpm_check CHECK (((bpm >= 20) AND (bpm <= 320))),
    CONSTRAINT worship_proc_images_check CHECK (((images IS NULL) OR public.paths_ok(images, 'proc/'::text))),
    CONSTRAINT worship_proc_key_check CHECK ((length(key) <= 12)),
    CONSTRAINT worship_proc_meter_check CHECK ((meter = ANY (ARRAY['4/4'::text, '3/4'::text, '6/8'::text, '1/4'::text]))),
    CONSTRAINT worship_proc_pages_check CHECK (((pages >= 1) AND (pages <= 40))),
    CONSTRAINT worship_proc_path_check CHECK ((path ~ '^proc/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$'::text)),
    CONSTRAINT worship_proc_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 80)))
);

--
-- Name: COLUMN worship_proc.removed; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.worship_proc.removed IS '지움: 이 날짜(start_date)부터 이 종류는 없음 (지난 곡은 기록으로)';

--
-- Name: worship_proc_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.worship_proc ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.worship_proc_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: worship_videos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.worship_videos (
    id text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    published_at timestamp with time zone,
    duration_sec integer,
    service_date date,
    date_src text,
    status text DEFAULT 'review'::text NOT NULL,
    reasons text[] DEFAULT '{}'::text[] NOT NULL,
    skip_why text,
    marks jsonb DEFAULT '[]'::jsonb NOT NULL,
    leaders_said text[] DEFAULT '{}'::text[] NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    dismissed boolean DEFAULT false NOT NULL,
    linked_at timestamp with time zone,
    checked_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT worship_videos_date_src_check CHECK ((date_src = ANY (ARRAY['title'::text, 'title-short'::text, 'title-md'::text, 'upload'::text, 'manual'::text]))),
    CONSTRAINT worship_videos_description_check CHECK ((length(description) <= 8000)),
    CONSTRAINT worship_videos_duration_sec_check CHECK (((duration_sec >= 0) AND (duration_sec <= 86400))),
    CONSTRAINT worship_videos_id_check CHECK ((id ~ '^[A-Za-z0-9_-]{11}$'::text)),
    CONSTRAINT worship_videos_marks_check CHECK ((jsonb_typeof(marks) = 'array'::text)),
    CONSTRAINT worship_videos_skip_why_check CHECK ((skip_why = ANY (ARRAY['outside'::text, 'manual'::text, 'noconti'::text, 'sermon'::text, 'other'::text]))),
    CONSTRAINT worship_videos_status_check CHECK ((status = ANY (ARRAY['linked'::text, 'review'::text, 'skipped'::text]))),
    CONSTRAINT worship_videos_title_check CHECK ((length(title) <= 300))
);

--
-- Name: yt_videos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.yt_videos (
    id text NOT NULL,
    duration_sec integer,
    title text,
    fetched_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT yt_videos_duration_sec_check CHECK (((duration_sec >= 0) AND (duration_sec <= 86400))),
    CONSTRAINT yt_videos_id_check CHECK ((id ~ '^[A-Za-z0-9_-]{11}$'::text)),
    CONSTRAINT yt_videos_title_check CHECK ((length(title) <= 200))
);

--
-- Name: activity_days activity_days_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_days
    ADD CONSTRAINT activity_days_pkey PRIMARY KEY (meeting_id, kind);

--
-- Name: activity_types activity_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_types
    ADD CONSTRAINT activity_types_pkey PRIMARY KEY (code);

--
-- Name: alumni alumni_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alumni
    ADD CONSTRAINT alumni_pkey PRIMARY KEY (id);

--
-- Name: applications applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_pkey PRIMARY KEY (id);

--
-- Name: applied_meta applied_meta_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applied_meta
    ADD CONSTRAINT applied_meta_pkey PRIMARY KEY (service_id);

--
-- Name: applied_songs applied_songs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applied_songs
    ADD CONSTRAINT applied_songs_pkey PRIMARY KEY (id);

--
-- Name: assignments assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_pkey PRIMARY KEY (id);

--
-- Name: assignments assignments_service_id_position_code_slot_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_service_id_position_code_slot_key UNIQUE (service_id, position_code, slot);

--
-- Name: attendance attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_pkey PRIMARY KEY (meeting_id, member_id, kind);

--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);

--
-- Name: availability_months availability_months_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.availability_months
    ADD CONSTRAINT availability_months_pkey PRIMARY KEY (month);

--
-- Name: availability_notes availability_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.availability_notes
    ADD CONSTRAINT availability_notes_pkey PRIMARY KEY (member_id, month);

--
-- Name: availability availability_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.availability
    ADD CONSTRAINT availability_pkey PRIMARY KEY (member_id, date, kind);

--
-- Name: backup_books backup_books_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_books
    ADD CONSTRAINT backup_books_path_key UNIQUE (path);

--
-- Name: backup_books backup_books_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_books
    ADD CONSTRAINT backup_books_pkey PRIMARY KEY (id);

--
-- Name: backup_bpm backup_bpm_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_bpm
    ADD CONSTRAINT backup_bpm_pkey PRIMARY KEY (code);

--
-- Name: backup_live backup_live_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_live
    ADD CONSTRAINT backup_live_pkey PRIMARY KEY (id);

--
-- Name: backup_log backup_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_log
    ADD CONSTRAINT backup_log_pkey PRIMARY KEY (id);

--
-- Name: backup_songs backup_songs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_songs
    ADD CONSTRAINT backup_songs_pkey PRIMARY KEY (id);

--
-- Name: cue_sheets cue_sheets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cue_sheets
    ADD CONSTRAINT cue_sheets_pkey PRIMARY KEY (id);

--
-- Name: cue_sheets cue_sheets_service_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cue_sheets
    ADD CONSTRAINT cue_sheets_service_id_key UNIQUE (service_id);

--
-- Name: eval_items eval_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eval_items
    ADD CONSTRAINT eval_items_pkey PRIMARY KEY (code);

--
-- Name: forecast_exits forecast_exits_member_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_exits
    ADD CONSTRAINT forecast_exits_member_id_key UNIQUE (member_id);

--
-- Name: forecast_exits forecast_exits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_exits
    ADD CONSTRAINT forecast_exits_pkey PRIMARY KEY (id);

--
-- Name: forecast_heirs forecast_heirs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_heirs
    ADD CONSTRAINT forecast_heirs_pkey PRIMARY KEY (role_title, member_id);

--
-- Name: guests guests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.guests
    ADD CONSTRAINT guests_pkey PRIMARY KEY (id);

--
-- Name: ink_extra ink_extra_cid_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ink_extra
    ADD CONSTRAINT ink_extra_cid_key UNIQUE (cid);

--
-- Name: ink_extra ink_extra_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ink_extra
    ADD CONSTRAINT ink_extra_pkey PRIMARY KEY (id);

--
-- Name: interview_evaluations interview_evaluations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_pkey PRIMARY KEY (application_id, stage_id, interviewer_id);

--
-- Name: lineup_history lineup_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lineup_history
    ADD CONSTRAINT lineup_history_pkey PRIMARY KEY (id);

--
-- Name: live_changes live_changes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.live_changes
    ADD CONSTRAINT live_changes_pkey PRIMARY KEY (tbl);

--
-- Name: medley_songs medley_songs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medley_songs
    ADD CONSTRAINT medley_songs_pkey PRIMARY KEY (medley_id, ord);

--
-- Name: medleys medleys_norm_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medleys
    ADD CONSTRAINT medleys_norm_key UNIQUE (norm);

--
-- Name: medleys medleys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medleys
    ADD CONSTRAINT medleys_pkey PRIMARY KEY (id);

--
-- Name: member_extra_positions member_extra_positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_extra_positions
    ADD CONSTRAINT member_extra_positions_pkey PRIMARY KEY (member_id, position_code);

--
-- Name: member_notes member_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_notes
    ADD CONSTRAINT member_notes_pkey PRIMARY KEY (member_id);

--
-- Name: member_skills member_skills_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_skills
    ADD CONSTRAINT member_skills_pkey PRIMARY KEY (member_id, position_code);

--
-- Name: members members_application_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_application_id_key UNIQUE (application_id);

--
-- Name: members members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);

--
-- Name: message_log message_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_log
    ADD CONSTRAINT message_log_pkey PRIMARY KEY (id);

--
-- Name: message_templates message_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_templates
    ADD CONSTRAINT message_templates_pkey PRIMARY KEY (code);

--
-- Name: metro_live metro_live_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.metro_live
    ADD CONSTRAINT metro_live_pkey PRIMARY KEY (service_id);

--
-- Name: ministries ministries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministries
    ADD CONSTRAINT ministries_pkey PRIMARY KEY (id);

--
-- Name: ministry_availability ministry_availability_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_availability
    ADD CONSTRAINT ministry_availability_pkey PRIMARY KEY (service_id, member_id);

--
-- Name: ministry_poll ministry_poll_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_poll
    ADD CONSTRAINT ministry_poll_pkey PRIMARY KEY (ministry_id, member_id);

--
-- Name: ministry_practices ministry_practices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_practices
    ADD CONSTRAINT ministry_practices_pkey PRIMARY KEY (id);

--
-- Name: ministry_targets ministry_targets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_targets
    ADD CONSTRAINT ministry_targets_pkey PRIMARY KEY (ministry_id, member_id);

--
-- Name: my_pages my_pages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.my_pages
    ADD CONSTRAINT my_pages_pkey PRIMARY KEY (id);

--
-- Name: news_seen news_seen_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news_seen
    ADD CONSTRAINT news_seen_pkey PRIMARY KEY (member_id);

--
-- Name: notification_inbox notification_inbox_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_inbox
    ADD CONSTRAINT notification_inbox_pkey PRIMARY KEY (notification_id, member_id);

--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

--
-- Name: notify_sent notify_sent_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notify_sent
    ADD CONSTRAINT notify_sent_pkey PRIMARY KEY (key);

--
-- Name: notify_settings notify_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notify_settings
    ADD CONSTRAINT notify_settings_pkey PRIMARY KEY (kind);

--
-- Name: nurture_grades nurture_grades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nurture_grades
    ADD CONSTRAINT nurture_grades_pkey PRIMARY KEY (member_id);

--
-- Name: nurture_sync nurture_sync_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nurture_sync
    ADD CONSTRAINT nurture_sync_pkey PRIMARY KEY (id);

--
-- Name: occasions occasions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.occasions
    ADD CONSTRAINT occasions_pkey PRIMARY KEY (code);

--
-- Name: ops_secrets ops_secrets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ops_secrets
    ADD CONSTRAINT ops_secrets_pkey PRIMARY KEY (name);

--
-- Name: part_picks part_picks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_pkey PRIMARY KEY (member_id, service_id, tgt);

--
-- Name: part_sheets part_sheets_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_path_key UNIQUE (path);

--
-- Name: part_sheets part_sheets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_pkey PRIMARY KEY (id);

--
-- Name: pledge_talks pledge_talks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pledge_talks
    ADD CONSTRAINT pledge_talks_pkey PRIMARY KEY (id);

--
-- Name: pledge_versions pledge_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pledge_versions
    ADD CONSTRAINT pledge_versions_pkey PRIMARY KEY (id);

--
-- Name: pledges pledges_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pledges
    ADD CONSTRAINT pledges_pkey PRIMARY KEY (id);

--
-- Name: poll_options poll_options_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.poll_options
    ADD CONSTRAINT poll_options_pkey PRIMARY KEY (id);

--
-- Name: poll_votes poll_votes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.poll_votes
    ADD CONSTRAINT poll_votes_pkey PRIMARY KEY (poll_id, member_id, option_id);

--
-- Name: polls polls_notification_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.polls
    ADD CONSTRAINT polls_notification_id_key UNIQUE (notification_id);

--
-- Name: polls polls_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.polls
    ADD CONSTRAINT polls_pkey PRIMARY KEY (id);

--
-- Name: positions positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.positions
    ADD CONSTRAINT positions_pkey PRIMARY KEY (code);

--
-- Name: posting_questions posting_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.posting_questions
    ADD CONSTRAINT posting_questions_pkey PRIMARY KEY (id);

--
-- Name: posting_stages posting_stages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.posting_stages
    ADD CONSTRAINT posting_stages_pkey PRIMARY KEY (id);

--
-- Name: postings postings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.postings
    ADD CONSTRAINT postings_pkey PRIMARY KEY (id);

--
-- Name: postings postings_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.postings
    ADD CONSTRAINT postings_slug_key UNIQUE (slug);

--
-- Name: practice_answers practice_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_answers
    ADD CONSTRAINT practice_answers_pkey PRIMARY KEY (practice_id, member_id);

--
-- Name: practice_attendance practice_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_attendance
    ADD CONSTRAINT practice_attendance_pkey PRIMARY KEY (practice_id, member_id);

--
-- Name: practice_votes practice_votes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_votes
    ADD CONSTRAINT practice_votes_pkey PRIMARY KEY (meeting_date);

--
-- Name: prayer_taps prayer_taps_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prayer_taps
    ADD CONSTRAINT prayer_taps_pkey PRIMARY KEY (id);

--
-- Name: prayers prayers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prayers
    ADD CONSTRAINT prayers_pkey PRIMARY KEY (id);

--
-- Name: proc_kinds proc_kinds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proc_kinds
    ADD CONSTRAINT proc_kinds_pkey PRIMARY KEY (code);

--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (endpoint);

--
-- Name: role_titles role_titles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_titles
    ADD CONSTRAINT role_titles_pkey PRIMARY KEY (code);

--
-- Name: service_extras service_extras_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_extras
    ADD CONSTRAINT service_extras_pkey PRIMARY KEY (id);

--
-- Name: services services_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_pkey PRIMARY KEY (id);

--
-- Name: setlist_items setlist_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_items
    ADD CONSTRAINT setlist_items_pkey PRIMARY KEY (id);

--
-- Name: setlist_items setlist_items_setlist_id_ord_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_items
    ADD CONSTRAINT setlist_items_setlist_id_ord_key UNIQUE (setlist_id, ord);

--
-- Name: setlist_versions setlist_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_versions
    ADD CONSTRAINT setlist_versions_pkey PRIMARY KEY (setlist_id, version);

--
-- Name: setlists setlists_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlists
    ADD CONSTRAINT setlists_pkey PRIMARY KEY (id);

--
-- Name: setlists setlists_service_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlists
    ADD CONSTRAINT setlists_service_id_key UNIQUE (service_id);

--
-- Name: share_links share_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_pkey PRIMARY KEY (id);

--
-- Name: share_links share_links_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_token_key UNIQUE (token);

--
-- Name: sheet_ink sheet_ink_cid_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_ink
    ADD CONSTRAINT sheet_ink_cid_key UNIQUE (cid);

--
-- Name: sheet_ink sheet_ink_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_ink
    ADD CONSTRAINT sheet_ink_pkey PRIMARY KEY (id);

--
-- Name: sheet_notes sheet_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_notes
    ADD CONSTRAINT sheet_notes_pkey PRIMARY KEY (member_id, key, page);

--
-- Name: sheet_versions sheet_versions_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_path_key UNIQUE (path);

--
-- Name: sheet_versions sheet_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_pkey PRIMARY KEY (id);

--
-- Name: song_aliases song_aliases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.song_aliases
    ADD CONSTRAINT song_aliases_pkey PRIMARY KEY (norm);

--
-- Name: song_refs song_refs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.song_refs
    ADD CONSTRAINT song_refs_pkey PRIMARY KEY (song_id, youtube_id);

--
-- Name: songs songs_norm_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.songs
    ADD CONSTRAINT songs_norm_key UNIQUE (norm);

--
-- Name: songs songs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.songs
    ADD CONSTRAINT songs_pkey PRIMARY KEY (id);

--
-- Name: stage_eval_items stage_eval_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_eval_items
    ADD CONSTRAINT stage_eval_items_pkey PRIMARY KEY (stage_id, code);

--
-- Name: team_meetings team_meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team_meetings
    ADD CONSTRAINT team_meetings_pkey PRIMARY KEY (id);

--
-- Name: team_settings team_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team_settings
    ADD CONSTRAINT team_settings_pkey PRIMARY KEY (id);

--
-- Name: trainee_postpones trainee_postpones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_postpones
    ADD CONSTRAINT trainee_postpones_pkey PRIMARY KEY (id);

--
-- Name: trainee_weeks trainee_weeks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_weeks
    ADD CONSTRAINT trainee_weeks_pkey PRIMARY KEY (application_id, week);

--
-- Name: video_songs video_songs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_songs
    ADD CONSTRAINT video_songs_pkey PRIMARY KEY (video_id, song_id);

--
-- Name: video_sync video_sync_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_sync
    ADD CONSTRAINT video_sync_pkey PRIMARY KEY (id);

--
-- Name: viewer_orders viewer_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewer_orders
    ADD CONSTRAINT viewer_orders_pkey PRIMARY KEY (member_id, scope);

--
-- Name: worship_proc worship_proc_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worship_proc
    ADD CONSTRAINT worship_proc_pkey PRIMARY KEY (id);

--
-- Name: worship_videos worship_videos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worship_videos
    ADD CONSTRAINT worship_videos_pkey PRIMARY KEY (id);

--
-- Name: yt_videos yt_videos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.yt_videos
    ADD CONSTRAINT yt_videos_pkey PRIMARY KEY (id);

--
-- Name: applications_posting_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applications_posting_idx ON public.applications USING btree (posting_id);

--
-- Name: applications_stage_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applications_stage_idx ON public.applications USING btree (stage, created_at DESC);

--
-- Name: applications_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applications_user_idx ON public.applications USING btree (user_id);

--
-- Name: applied_songs_norm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applied_songs_norm_idx ON public.applied_songs USING btree (norm);

--
-- Name: applied_songs_svc_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applied_songs_svc_idx ON public.applied_songs USING btree (service_id, ord);

--
-- Name: assignments_one_band_master; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX assignments_one_band_master ON public.assignments USING btree (service_id) WHERE is_band_master;

--
-- Name: assignments_one_singer_leader; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX assignments_one_singer_leader ON public.assignments USING btree (service_id) WHERE is_singer_leader;

--
-- Name: attendance_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX attendance_member_idx ON public.attendance USING btree (member_id, kind);

--
-- Name: audit_log_app_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_app_idx ON public.audit_log USING btree (app_ref) WHERE (app_ref IS NOT NULL);

--
-- Name: audit_log_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_at_idx ON public.audit_log USING btree (at DESC);

--
-- Name: audit_log_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_member_idx ON public.audit_log USING btree (member_ref) WHERE (member_ref IS NOT NULL);

--
-- Name: audit_log_tbl_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_tbl_idx ON public.audit_log USING btree (tbl, at DESC);

--
-- Name: availability_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX availability_date_idx ON public.availability USING btree (date, kind);

--
-- Name: backup_books_active_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX backup_books_active_uniq ON public.backup_books USING btree (active) WHERE active;

--
-- Name: backup_songs_book_code_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX backup_songs_book_code_uniq ON public.backup_songs USING btree (book_id, code) WHERE (book_id IS NOT NULL);

--
-- Name: backup_songs_custom_code_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX backup_songs_custom_code_uniq ON public.backup_songs USING btree (code) WHERE ((book_id IS NULL) AND (NOT hidden));

--
-- Name: backup_songs_norm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX backup_songs_norm_idx ON public.backup_songs USING btree (norm);

--
-- Name: ink_extra_target_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ink_extra_target_idx ON public.ink_extra USING btree (target, ver, page);

--
-- Name: lineup_history_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lineup_history_date_idx ON public.lineup_history USING btree (service_date);

--
-- Name: lineup_history_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lineup_history_member_idx ON public.lineup_history USING btree (member_id, service_date) WHERE (member_id IS NOT NULL);

--
-- Name: medley_songs_song_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX medley_songs_song_idx ON public.medley_songs USING btree (song_id);

--
-- Name: members_one_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX members_one_owner ON public.members USING btree (is_owner) WHERE is_owner;

--
-- Name: members_one_role_title; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX members_one_role_title ON public.members USING btree (role_title) WHERE (role_title IS NOT NULL);

--
-- Name: message_log_app_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX message_log_app_idx ON public.message_log USING btree (application_id, sent_at);

--
-- Name: ministry_practices_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ministry_practices_idx ON public.ministry_practices USING btree (ministry_id, practice_date);

--
-- Name: ministry_practices_service_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ministry_practices_service_idx ON public.ministry_practices USING btree (service_id);

--
-- Name: my_pages_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX my_pages_member_idx ON public.my_pages USING btree (member_id);

--
-- Name: my_pages_part_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX my_pages_part_idx ON public.my_pages USING btree (share_part) WHERE (share_part IS NOT NULL);

--
-- Name: notification_inbox_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notification_inbox_member_idx ON public.notification_inbox USING btree (member_id, notification_id DESC);

--
-- Name: notifications_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_created_idx ON public.notifications USING btree (created_at DESC);

--
-- Name: notifications_ctx_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_ctx_idx ON public.notifications USING btree (ctx_key, created_at DESC);

--
-- Name: part_sheets_extra_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX part_sheets_extra_idx ON public.part_sheets USING btree (extra_id) WHERE (extra_id IS NOT NULL);

--
-- Name: part_sheets_proc_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX part_sheets_proc_idx ON public.part_sheets USING btree (proc_id) WHERE (proc_id IS NOT NULL);

--
-- Name: part_sheets_song_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX part_sheets_song_idx ON public.part_sheets USING btree (song_id, part, created_at DESC);

--
-- Name: pledge_talks_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pledge_talks_member_idx ON public.pledge_talks USING btree (member_id, talk_date DESC);

--
-- Name: pledge_versions_one_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX pledge_versions_one_active ON public.pledge_versions USING btree (is_active) WHERE is_active;

--
-- Name: pledges_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pledges_member_idx ON public.pledges USING btree (member_id, created_at DESC);

--
-- Name: pledges_one_current; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX pledges_one_current ON public.pledges USING btree (member_id) WHERE (ended_at IS NULL);

--
-- Name: poll_options_poll_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX poll_options_poll_idx ON public.poll_options USING btree (poll_id, sort_order);

--
-- Name: poll_votes_option_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX poll_votes_option_idx ON public.poll_votes USING btree (option_id);

--
-- Name: polls_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX polls_created_idx ON public.polls USING btree (created_at DESC);

--
-- Name: posting_questions_posting_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX posting_questions_posting_idx ON public.posting_questions USING btree (posting_id, sort_order);

--
-- Name: posting_stages_posting_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX posting_stages_posting_idx ON public.posting_stages USING btree (posting_id, sort_order);

--
-- Name: prayer_taps_week_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prayer_taps_week_idx ON public.prayer_taps USING btree (week_of, member_id, tapped_at DESC);

--
-- Name: prayers_hidden_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prayers_hidden_idx ON public.prayers USING btree (hidden_at) WHERE (hidden_at IS NOT NULL);

--
-- Name: prayers_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prayers_member_idx ON public.prayers USING btree (member_id);

--
-- Name: prayers_week_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prayers_week_idx ON public.prayers USING btree (week_of, created_at);

--
-- Name: push_subscriptions_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX push_subscriptions_member_idx ON public.push_subscriptions USING btree (member_id);

--
-- Name: service_extras_svc_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_extras_svc_idx ON public.service_extras USING btree (service_id, id);

--
-- Name: services_ministry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX services_ministry_idx ON public.services USING btree (ministry_id, service_date);

--
-- Name: services_sunday_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX services_sunday_uniq ON public.services USING btree (service_date) WHERE (ministry_id IS NULL);

--
-- Name: setlist_items_song_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX setlist_items_song_idx ON public.setlist_items USING btree (song_id);

--
-- Name: setlists_import_date_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX setlists_import_date_uniq ON public.setlists USING btree (service_date) WHERE (service_id IS NULL);

--
-- Name: share_links_topic_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX share_links_topic_uniq ON public.share_links USING btree (live_topic);

--
-- Name: sheet_ink_sheet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sheet_ink_sheet_idx ON public.sheet_ink USING btree (sheet_id, page);

--
-- Name: sheet_notes_anorm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sheet_notes_anorm_idx ON public.sheet_notes USING btree (member_id, anorm) WHERE (anorm IS NOT NULL);

--
-- Name: sheet_notes_song_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sheet_notes_song_idx ON public.sheet_notes USING btree (member_id, song_id) WHERE (song_id IS NOT NULL);

--
-- Name: sheet_versions_medley_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sheet_versions_medley_idx ON public.sheet_versions USING btree (medley_id) WHERE (medley_id IS NOT NULL);

--
-- Name: sheet_versions_song_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sheet_versions_song_idx ON public.sheet_versions USING btree (song_id, created_at DESC);

--
-- Name: team_meetings_date_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX team_meetings_date_uniq ON public.team_meetings USING btree (meeting_date);

--
-- Name: trainee_postpones_app_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX trainee_postpones_app_idx ON public.trainee_postpones USING btree (application_id, from_week);

--
-- Name: video_songs_song_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX video_songs_song_idx ON public.video_songs USING btree (song_id);

--
-- Name: worship_proc_kind_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX worship_proc_kind_idx ON public.worship_proc USING btree (kind, start_date DESC, id DESC);

--
-- Name: worship_videos_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX worship_videos_date_idx ON public.worship_videos USING btree (service_date) WHERE (status = 'linked'::text);

--
-- Name: worship_videos_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX worship_videos_status_idx ON public.worship_videos USING btree (status);

--
-- Name: activity_days activity_days_clear; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER activity_days_clear BEFORE INSERT OR UPDATE ON public.activity_days FOR EACH ROW EXECUTE FUNCTION public.activity_days_clear();

--
-- Name: activity_types activity_types_drop_answers; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER activity_types_drop_answers AFTER DELETE ON public.activity_types FOR EACH ROW EXECUTE FUNCTION public.activity_types_drop_answers();

--
-- Name: activity_types activity_types_keep; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER activity_types_keep BEFORE INSERT OR DELETE OR UPDATE ON public.activity_types FOR EACH ROW EXECUTE FUNCTION public.activity_types_keep();

--
-- Name: applications applications_before_insert; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER applications_before_insert BEFORE INSERT ON public.applications FOR EACH ROW EXECUTE FUNCTION public.applications_before_insert();

--
-- Name: applications applications_follow_stage; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER applications_follow_stage BEFORE UPDATE ON public.applications FOR EACH ROW EXECUTE FUNCTION public.applications_follow_stage();

--
-- Name: applications applications_guard_stage; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER applications_guard_stage BEFORE UPDATE ON public.applications FOR EACH ROW EXECUTE FUNCTION public.applications_guard_stage();

--
-- Name: applications applications_lock_pledge; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER applications_lock_pledge BEFORE UPDATE ON public.applications FOR EACH ROW EXECUTE FUNCTION public.applications_lock_pledge();

--
-- Name: applied_songs applied_bpm_fill; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER applied_bpm_fill BEFORE INSERT ON public.applied_songs FOR EACH ROW EXECUTE FUNCTION public.applied_bpm_fill();

--
-- Name: applied_songs applied_meta_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER applied_meta_touch AFTER INSERT OR DELETE OR UPDATE ON public.applied_songs FOR EACH ROW EXECUTE FUNCTION public.applied_meta_touch();

--
-- Name: assignments assignments_validate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER assignments_validate BEFORE INSERT OR UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.assignments_validate();

--
-- Name: attendance attendance_activity_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER attendance_activity_guard BEFORE INSERT OR UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.attendance_activity_guard();

--
-- Name: attendance attendance_practice_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER attendance_practice_guard BEFORE INSERT OR UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.attendance_practice_guard();

--
-- Name: attendance attendance_self_report_clear; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER attendance_self_report_clear BEFORE UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.attendance_self_report_clear();

--
-- Name: attendance attendance_validate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER attendance_validate BEFORE INSERT OR UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.attendance_validate();

--
-- Name: applications audit_forget_application; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_forget_application AFTER DELETE ON public.applications FOR EACH ROW EXECUTE FUNCTION public.audit_forget_application();

--
-- Name: members audit_forget_member; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_forget_member AFTER DELETE ON public.members FOR EACH ROW EXECUTE FUNCTION public.audit_forget_member();

--
-- Name: activity_types audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.activity_types FOR EACH ROW EXECUTE FUNCTION public.audit_row('code', '', '', '', '');

--
-- Name: applications audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR UPDATE ON public.applications FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', 'user_id', 'id', 'stage_changed_at,reviewed_at', 'user_id:members');

--
-- Name: assignments audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', 'member_id', '', '', 'service_id:services,member_id:members,guest_id:guests');

--
-- Name: attendance audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.audit_row('meeting_id,member_id,kind', 'member_id', '', 'updated_by', 'meeting_id:team_meetings,member_id:members');

--
-- Name: forecast_exits audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.forecast_exits FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', 'member_id', '', '', 'member_id:members');

--
-- Name: forecast_heirs audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.forecast_heirs FOR EACH ROW EXECUTE FUNCTION public.audit_row('role_title,member_id', 'member_id', '', '', 'member_id:members');

--
-- Name: guests audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.guests FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', '', '');

--
-- Name: interview_evaluations audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.interview_evaluations FOR EACH ROW EXECUTE FUNCTION public.audit_row('application_id,stage_id,interviewer_id', '', 'application_id', '', 'application_id:applications,interviewer_id:members');

--
-- Name: medleys audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.medleys FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', 'norm', '');

--
-- Name: member_extra_positions audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.member_extra_positions FOR EACH ROW EXECUTE FUNCTION public.audit_row('member_id,position_code', 'member_id', '', '', 'member_id:members');

--
-- Name: member_notes audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.member_notes FOR EACH ROW EXECUTE FUNCTION public.audit_row('member_id', 'member_id', '', 'updated_by', 'member_id:members');

--
-- Name: member_skills audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.member_skills FOR EACH ROW EXECUTE FUNCTION public.audit_row('member_id,position_code', 'member_id', '', '', 'member_id:members');

--
-- Name: members audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', 'id', 'application_id', 'must_change_password', '');

--
-- Name: message_templates audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.message_templates FOR EACH ROW EXECUTE FUNCTION public.audit_row('code', '', '', '', '');

--
-- Name: ministries audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.ministries FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', '', '');

--
-- Name: notify_settings audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.notify_settings FOR EACH ROW EXECUTE FUNCTION public.audit_row('kind', '', '', '', '');

--
-- Name: occasions audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.occasions FOR EACH ROW EXECUTE FUNCTION public.audit_row('code', '', '', '', '');

--
-- Name: positions audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.positions FOR EACH ROW EXECUTE FUNCTION public.audit_row('code', '', '', '', '');

--
-- Name: practice_attendance audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.practice_attendance FOR EACH ROW EXECUTE FUNCTION public.audit_row('practice_id,member_id', 'member_id', '', 'updated_by', 'practice_id:ministry_practices,member_id:members');

--
-- Name: proc_kinds audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.proc_kinds FOR EACH ROW EXECUTE FUNCTION public.audit_row('code', '', '', '', '');

--
-- Name: role_titles audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.role_titles FOR EACH ROW EXECUTE FUNCTION public.audit_row('code', '', '', '', '');

--
-- Name: services audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.services FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', 'published_at', 'ministry_id:ministries');

--
-- Name: songs audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.songs FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', 'norm', '');

--
-- Name: team_meetings audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.team_meetings FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', '', '');

--
-- Name: team_settings audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.team_settings FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', '', '', '');

--
-- Name: trainee_postpones audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.trainee_postpones FOR EACH ROW EXECUTE FUNCTION public.audit_row('id', '', 'application_id', '', 'application_id:applications');

--
-- Name: trainee_weeks audit_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_row AFTER INSERT OR DELETE OR UPDATE ON public.trainee_weeks FOR EACH ROW EXECUTE FUNCTION public.audit_row('application_id,week', '', 'application_id', 'updated_by', 'application_id:applications,leader_id:members');

--
-- Name: availability availability_kind_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER availability_kind_guard BEFORE INSERT OR UPDATE ON public.availability FOR EACH ROW EXECUTE FUNCTION public.availability_kind_guard();

--
-- Name: availability_notes availability_notes_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER availability_notes_touch BEFORE UPDATE ON public.availability_notes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: availability availability_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER availability_touch BEFORE UPDATE ON public.availability FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: cue_sheets cue_ink_cleanup; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER cue_ink_cleanup AFTER DELETE OR UPDATE ON public.cue_sheets FOR EACH ROW EXECUTE FUNCTION public.cue_ink_cleanup();

--
-- Name: cue_sheets cue_sheets_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER cue_sheets_touch BEFORE INSERT OR UPDATE ON public.cue_sheets FOR EACH ROW EXECUTE FUNCTION public.cue_sheets_touch();

--
-- Name: forecast_exits forecast_exits_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER forecast_exits_touch BEFORE UPDATE ON public.forecast_exits FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: forecast_heirs forecast_heirs_limit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER forecast_heirs_limit BEFORE INSERT ON public.forecast_heirs FOR EACH ROW EXECUTE FUNCTION public.forecast_heirs_limit();

--
-- Name: guests guests_validate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guests_validate BEFORE INSERT OR UPDATE ON public.guests FOR EACH ROW EXECUTE FUNCTION public.guests_validate();

--
-- Name: applied_songs ink_extra_cleanup; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ink_extra_cleanup AFTER DELETE OR UPDATE ON public.applied_songs FOR EACH ROW EXECUTE FUNCTION public.ink_extra_cleanup();

--
-- Name: service_extras ink_extra_cleanup; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ink_extra_cleanup AFTER DELETE OR UPDATE ON public.service_extras FOR EACH ROW EXECUTE FUNCTION public.ink_extra_cleanup();

--
-- Name: worship_proc ink_extra_cleanup; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ink_extra_cleanup AFTER DELETE OR UPDATE ON public.worship_proc FOR EACH ROW EXECUTE FUNCTION public.ink_extra_cleanup();

--
-- Name: interview_evaluations interview_evaluations_validate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER interview_evaluations_validate BEFORE INSERT OR UPDATE ON public.interview_evaluations FOR EACH ROW EXECUTE FUNCTION public.interview_evaluations_validate();

--
-- Name: activity_days live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.activity_days FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: applied_meta live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.applied_meta FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: applied_songs live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.applied_songs FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: assignments live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.assignments FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: attendance live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.attendance FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: availability live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.availability FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: availability_months live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.availability_months FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: availability_notes live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.availability_notes FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: cue_sheets live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.cue_sheets FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: guests live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.guests FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: medley_songs live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.medley_songs FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: medleys live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.medleys FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: member_extra_positions live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.member_extra_positions FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: member_notes live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.member_notes FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: member_skills live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.member_skills FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: members live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.members FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: ministries live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.ministries FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: ministry_availability live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.ministry_availability FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: ministry_poll live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.ministry_poll FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: ministry_practices live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.ministry_practices FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: ministry_targets live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.ministry_targets FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: occasions live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.occasions FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: part_sheets live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.part_sheets FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: practice_answers live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.practice_answers FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: practice_attendance live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.practice_attendance FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: practice_votes live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.practice_votes FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: proc_kinds live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.proc_kinds FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: service_extras live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.service_extras FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: services live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.services FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: setlist_items live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.setlist_items FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: setlists live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.setlists FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: sheet_versions live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.sheet_versions FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: song_aliases live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.song_aliases FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: song_refs live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.song_refs FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: songs live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.songs FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: team_meetings live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.team_meetings FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: worship_proc live_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER live_touch AFTER INSERT OR DELETE OR UPDATE ON public.worship_proc FOR EACH STATEMENT EXECUTE FUNCTION public.live_touch();

--
-- Name: medleys medleys_norm; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER medleys_norm BEFORE INSERT OR UPDATE ON public.medleys FOR EACH ROW EXECUTE FUNCTION public.medleys_norm();

--
-- Name: member_notes member_notes_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER member_notes_touch BEFORE UPDATE ON public.member_notes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: members members_copy_gender; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER members_copy_gender BEFORE INSERT ON public.members FOR EACH ROW EXECUTE FUNCTION public.members_copy_gender();

--
-- Name: members members_guard_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER members_guard_update BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.members_guard_update();

--
-- Name: members members_link_history; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER members_link_history AFTER INSERT OR UPDATE OF name ON public.members FOR EACH STATEMENT EXECUTE FUNCTION public.members_link_history();

--
-- Name: members members_observer_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER members_observer_guard BEFORE INSERT OR UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.members_observer_guard();

--
-- Name: members members_title_until_reset; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER members_title_until_reset BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.members_title_until_reset();

--
-- Name: message_templates message_templates_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER message_templates_touch BEFORE UPDATE ON public.message_templates FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: ministries ministries_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ministries_touch BEFORE UPDATE ON public.ministries FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: ministry_availability ministry_availability_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ministry_availability_touch BEFORE UPDATE ON public.ministry_availability FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: ministry_poll ministry_poll_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ministry_poll_touch BEFORE UPDATE ON public.ministry_poll FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: notify_settings notify_settings_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER notify_settings_touch BEFORE UPDATE ON public.notify_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: part_sheets part_sheets_cleanup; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER part_sheets_cleanup AFTER DELETE ON public.part_sheets FOR EACH ROW EXECUTE FUNCTION public.part_sheets_cleanup();

--
-- Name: part_sheets part_sheets_fill; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER part_sheets_fill BEFORE INSERT OR UPDATE ON public.part_sheets FOR EACH ROW EXECUTE FUNCTION public.part_sheets_fill();

--
-- Name: pledge_talks pledge_talks_author; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER pledge_talks_author BEFORE INSERT OR UPDATE ON public.pledge_talks FOR EACH ROW EXECUTE FUNCTION public.pledge_talks_author();

--
-- Name: pledges pledges_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER pledges_guard BEFORE UPDATE ON public.pledges FOR EACH ROW EXECUTE FUNCTION public.pledges_guard();

--
-- Name: postings postings_sync_recruiting; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER postings_sync_recruiting AFTER INSERT OR DELETE OR UPDATE ON public.postings FOR EACH STATEMENT EXECUTE FUNCTION public.postings_sync_recruiting();

--
-- Name: practice_attendance practice_attendance_validate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER practice_attendance_validate BEFORE INSERT OR UPDATE ON public.practice_attendance FOR EACH ROW EXECUTE FUNCTION public.practice_attendance_validate();

--
-- Name: practice_votes practice_votes_week_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER practice_votes_week_row BEFORE INSERT OR UPDATE OF meeting_date ON public.practice_votes FOR EACH ROW EXECUTE FUNCTION public.week_row_guard();

--
-- Name: prayers prayers_before_write; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER prayers_before_write BEFORE INSERT OR UPDATE ON public.prayers FOR EACH ROW EXECUTE FUNCTION public.prayers_before_write();

--
-- Name: proc_kinds proc_kinds_occ_gone; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER proc_kinds_occ_gone BEFORE UPDATE ON public.proc_kinds FOR EACH ROW EXECUTE FUNCTION public.proc_kinds_occ_gone();

--
-- Name: service_extras service_extras_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER service_extras_touch BEFORE INSERT OR UPDATE ON public.service_extras FOR EACH ROW EXECUTE FUNCTION public.service_extras_touch();

--
-- Name: services services_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER services_touch BEFORE UPDATE ON public.services FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: services services_worship_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER services_worship_guard BEFORE INSERT OR UPDATE OF service_date, ministry_id ON public.services FOR EACH ROW EXECUTE FUNCTION public.services_worship_guard();

--
-- Name: setlists setlists_quiet_past; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER setlists_quiet_past BEFORE UPDATE ON public.setlists FOR EACH ROW EXECUTE FUNCTION public.setlists_quiet_past();

--
-- Name: applied_songs share_broadcast; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER share_broadcast AFTER INSERT OR DELETE OR UPDATE ON public.applied_songs FOR EACH STATEMENT EXECUTE FUNCTION public.share_broadcast();

--
-- Name: backup_live share_broadcast; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER share_broadcast AFTER UPDATE ON public.backup_live FOR EACH ROW EXECUTE FUNCTION public.share_broadcast();

--
-- Name: service_extras share_broadcast; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER share_broadcast AFTER INSERT OR DELETE OR UPDATE ON public.service_extras FOR EACH STATEMENT EXECUTE FUNCTION public.share_broadcast();

--
-- Name: setlists share_broadcast; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER share_broadcast AFTER UPDATE OF version, status, sheet_changes ON public.setlists FOR EACH ROW WHEN ((new.status = 'published'::text)) EXECUTE FUNCTION public.share_broadcast();

--
-- Name: services share_broadcast_flow; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER share_broadcast_flow AFTER UPDATE OF flow, entrance_on ON public.services FOR EACH STATEMENT EXECUTE FUNCTION public.share_broadcast();

--
-- Name: share_links share_links_topic; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER share_links_topic BEFORE UPDATE ON public.share_links FOR EACH ROW EXECUTE FUNCTION public.share_links_topic();

--
-- Name: sheet_notes sheet_notes_anorm; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER sheet_notes_anorm BEFORE INSERT OR UPDATE ON public.sheet_notes FOR EACH ROW EXECUTE FUNCTION public.sheet_notes_anorm();

--
-- Name: songs songs_norm; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER songs_norm BEFORE INSERT OR UPDATE OF title ON public.songs FOR EACH ROW EXECUTE FUNCTION public.songs_norm();

--
-- Name: team_meetings team_meetings_clear_on_no; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_meetings_clear_on_no AFTER UPDATE ON public.team_meetings FOR EACH ROW EXECUTE FUNCTION public.team_meetings_clear_on_no();

--
-- Name: team_meetings team_meetings_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_meetings_touch BEFORE UPDATE ON public.team_meetings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: team_meetings team_meetings_week_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_meetings_week_row BEFORE INSERT OR UPDATE OF meeting_date ON public.team_meetings FOR EACH ROW EXECUTE FUNCTION public.week_row_guard();

--
-- Name: team_settings team_settings_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_settings_touch BEFORE UPDATE ON public.team_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: team_settings team_settings_worship_lock; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER team_settings_worship_lock BEFORE UPDATE ON public.team_settings FOR EACH ROW EXECUTE FUNCTION public.team_settings_worship_lock();

--
-- Name: trainee_postpones trainee_postpones_validate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trainee_postpones_validate BEFORE INSERT ON public.trainee_postpones FOR EACH ROW EXECUTE FUNCTION public.trainee_postpones_validate();

--
-- Name: trainee_weeks trainee_weeks_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trainee_weeks_touch BEFORE UPDATE ON public.trainee_weeks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

--
-- Name: activity_days activity_days_kind_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_days
    ADD CONSTRAINT activity_days_kind_fkey FOREIGN KEY (kind) REFERENCES public.activity_types(code) ON UPDATE CASCADE ON DELETE CASCADE;

--
-- Name: activity_days activity_days_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_days
    ADD CONSTRAINT activity_days_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.team_meetings(id) ON DELETE CASCADE;

--
-- Name: activity_days activity_days_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_days
    ADD CONSTRAINT activity_days_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: alumni alumni_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alumni
    ADD CONSTRAINT alumni_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: alumni alumni_main_position_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alumni
    ADD CONSTRAINT alumni_main_position_fkey FOREIGN KEY (main_position) REFERENCES public.positions(code);

--
-- Name: applications applications_applied_position_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_applied_position_fkey FOREIGN KEY (applied_position) REFERENCES public.positions(code);

--
-- Name: applications applications_pledge_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_pledge_version_id_fkey FOREIGN KEY (pledge_version_id) REFERENCES public.pledge_versions(id);

--
-- Name: applications applications_posting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_posting_id_fkey FOREIGN KEY (posting_id) REFERENCES public.postings(id) ON DELETE SET NULL;

--
-- Name: applications applications_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_stage_id_fkey FOREIGN KEY (stage_id) REFERENCES public.posting_stages(id) ON DELETE SET NULL;

--
-- Name: applications applications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

--
-- Name: applied_meta applied_meta_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applied_meta
    ADD CONSTRAINT applied_meta_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: applied_songs applied_songs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applied_songs
    ADD CONSTRAINT applied_songs_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: applied_songs applied_songs_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applied_songs
    ADD CONSTRAINT applied_songs_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: assignments assignments_guest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_guest_id_fkey FOREIGN KEY (guest_id) REFERENCES public.guests(id) ON DELETE SET NULL;

--
-- Name: assignments assignments_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: assignments assignments_position_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_position_code_fkey FOREIGN KEY (position_code) REFERENCES public.positions(code);

--
-- Name: assignments assignments_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: attendance attendance_kind_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_kind_fkey FOREIGN KEY (kind) REFERENCES public.activity_types(code) ON UPDATE CASCADE ON DELETE RESTRICT;

--
-- Name: attendance attendance_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.team_meetings(id) ON DELETE CASCADE;

--
-- Name: attendance attendance_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: attendance attendance_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: availability availability_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.availability
    ADD CONSTRAINT availability_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: availability_notes availability_notes_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.availability_notes
    ADD CONSTRAINT availability_notes_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: backup_books backup_books_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_books
    ADD CONSTRAINT backup_books_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: backup_live backup_live_confirmed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_live
    ADD CONSTRAINT backup_live_confirmed_by_fkey FOREIGN KEY (confirmed_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: backup_live backup_live_leader_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_live
    ADD CONSTRAINT backup_live_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: backup_live backup_live_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_live
    ADD CONSTRAINT backup_live_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE SET NULL;

--
-- Name: backup_songs backup_songs_book_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_songs
    ADD CONSTRAINT backup_songs_book_id_fkey FOREIGN KEY (book_id) REFERENCES public.backup_books(id) ON DELETE CASCADE;

--
-- Name: backup_songs backup_songs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_songs
    ADD CONSTRAINT backup_songs_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: cue_sheets cue_sheets_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cue_sheets
    ADD CONSTRAINT cue_sheets_by_id_fkey FOREIGN KEY (by_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: cue_sheets cue_sheets_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cue_sheets
    ADD CONSTRAINT cue_sheets_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: forecast_exits forecast_exits_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_exits
    ADD CONSTRAINT forecast_exits_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: forecast_exits forecast_exits_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_exits
    ADD CONSTRAINT forecast_exits_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: forecast_heirs forecast_heirs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_heirs
    ADD CONSTRAINT forecast_heirs_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: forecast_heirs forecast_heirs_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_heirs
    ADD CONSTRAINT forecast_heirs_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: forecast_heirs forecast_heirs_role_title_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_heirs
    ADD CONSTRAINT forecast_heirs_role_title_fkey FOREIGN KEY (role_title) REFERENCES public.role_titles(code) ON UPDATE CASCADE ON DELETE CASCADE;

--
-- Name: ink_extra ink_extra_author_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ink_extra
    ADD CONSTRAINT ink_extra_author_fkey FOREIGN KEY (author) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: ink_extra ink_extra_deleted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ink_extra
    ADD CONSTRAINT ink_extra_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: ink_extra ink_extra_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ink_extra
    ADD CONSTRAINT ink_extra_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE SET NULL;

--
-- Name: interview_evaluations interview_evaluations_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id) ON DELETE CASCADE;

--
-- Name: interview_evaluations interview_evaluations_interviewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_interviewer_id_fkey FOREIGN KEY (interviewer_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: interview_evaluations interview_evaluations_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interview_evaluations
    ADD CONSTRAINT interview_evaluations_stage_id_fkey FOREIGN KEY (stage_id) REFERENCES public.posting_stages(id) ON DELETE CASCADE;

--
-- Name: lineup_history lineup_history_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lineup_history
    ADD CONSTRAINT lineup_history_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: lineup_history lineup_history_position_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lineup_history
    ADD CONSTRAINT lineup_history_position_fkey FOREIGN KEY ("position") REFERENCES public.positions(code);

--
-- Name: medley_songs medley_songs_medley_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medley_songs
    ADD CONSTRAINT medley_songs_medley_id_fkey FOREIGN KEY (medley_id) REFERENCES public.medleys(id) ON DELETE CASCADE;

--
-- Name: medley_songs medley_songs_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medley_songs
    ADD CONSTRAINT medley_songs_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id);

--
-- Name: medleys medleys_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medleys
    ADD CONSTRAINT medleys_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: member_extra_positions member_extra_positions_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_extra_positions
    ADD CONSTRAINT member_extra_positions_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: member_extra_positions member_extra_positions_position_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_extra_positions
    ADD CONSTRAINT member_extra_positions_position_code_fkey FOREIGN KEY (position_code) REFERENCES public.positions(code);

--
-- Name: member_notes member_notes_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_notes
    ADD CONSTRAINT member_notes_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: member_notes member_notes_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_notes
    ADD CONSTRAINT member_notes_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: member_skills member_skills_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_skills
    ADD CONSTRAINT member_skills_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: member_skills member_skills_position_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_skills
    ADD CONSTRAINT member_skills_position_code_fkey FOREIGN KEY (position_code) REFERENCES public.positions(code);

--
-- Name: members members_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id) ON DELETE SET NULL;

--
-- Name: members members_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

--
-- Name: members members_main_position_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_main_position_fkey FOREIGN KEY (main_position) REFERENCES public.positions(code);

--
-- Name: members members_role_title_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_role_title_fkey FOREIGN KEY (role_title) REFERENCES public.role_titles(code) ON UPDATE CASCADE ON DELETE RESTRICT;

--
-- Name: message_log message_log_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_log
    ADD CONSTRAINT message_log_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id) ON DELETE CASCADE;

--
-- Name: message_log message_log_sent_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_log
    ADD CONSTRAINT message_log_sent_by_fkey FOREIGN KEY (sent_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: message_log message_log_template_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.message_log
    ADD CONSTRAINT message_log_template_code_fkey FOREIGN KEY (template_code) REFERENCES public.message_templates(code);

--
-- Name: metro_live metro_live_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.metro_live
    ADD CONSTRAINT metro_live_by_id_fkey FOREIGN KEY (by_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: metro_live metro_live_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.metro_live
    ADD CONSTRAINT metro_live_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: ministries ministries_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministries
    ADD CONSTRAINT ministries_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: ministry_availability ministry_availability_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_availability
    ADD CONSTRAINT ministry_availability_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: ministry_availability ministry_availability_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_availability
    ADD CONSTRAINT ministry_availability_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: ministry_poll ministry_poll_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_poll
    ADD CONSTRAINT ministry_poll_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: ministry_poll ministry_poll_ministry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_poll
    ADD CONSTRAINT ministry_poll_ministry_id_fkey FOREIGN KEY (ministry_id) REFERENCES public.ministries(id) ON DELETE CASCADE;

--
-- Name: ministry_practices ministry_practices_ministry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_practices
    ADD CONSTRAINT ministry_practices_ministry_id_fkey FOREIGN KEY (ministry_id) REFERENCES public.ministries(id) ON DELETE CASCADE;

--
-- Name: ministry_practices ministry_practices_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_practices
    ADD CONSTRAINT ministry_practices_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: ministry_targets ministry_targets_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_targets
    ADD CONSTRAINT ministry_targets_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: ministry_targets ministry_targets_ministry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ministry_targets
    ADD CONSTRAINT ministry_targets_ministry_id_fkey FOREIGN KEY (ministry_id) REFERENCES public.ministries(id) ON DELETE CASCADE;

--
-- Name: my_pages my_pages_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.my_pages
    ADD CONSTRAINT my_pages_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: my_pages my_pages_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.my_pages
    ADD CONSTRAINT my_pages_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: my_pages my_pages_share_part_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.my_pages
    ADD CONSTRAINT my_pages_share_part_fkey FOREIGN KEY (share_part) REFERENCES public.positions(code);

--
-- Name: my_pages my_pages_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.my_pages
    ADD CONSTRAINT my_pages_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: news_seen news_seen_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news_seen
    ADD CONSTRAINT news_seen_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: notification_inbox notification_inbox_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_inbox
    ADD CONSTRAINT notification_inbox_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: notification_inbox notification_inbox_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_inbox
    ADD CONSTRAINT notification_inbox_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON DELETE CASCADE;

--
-- Name: notifications notifications_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: nurture_grades nurture_grades_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nurture_grades
    ADD CONSTRAINT nurture_grades_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: ops_secrets ops_secrets_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ops_secrets
    ADD CONSTRAINT ops_secrets_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: part_picks part_picks_extra_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_extra_id_fkey FOREIGN KEY (extra_id) REFERENCES public.service_extras(id) ON DELETE CASCADE;

--
-- Name: part_picks part_picks_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: part_picks part_picks_part_sheet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_part_sheet_id_fkey FOREIGN KEY (part_sheet_id) REFERENCES public.part_sheets(id) ON DELETE CASCADE;

--
-- Name: part_picks part_picks_proc_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_proc_id_fkey FOREIGN KEY (proc_id) REFERENCES public.worship_proc(id) ON DELETE CASCADE;

--
-- Name: part_picks part_picks_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: part_picks part_picks_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_picks
    ADD CONSTRAINT part_picks_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: part_sheets part_sheets_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: part_sheets part_sheets_extra_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_extra_id_fkey FOREIGN KEY (extra_id) REFERENCES public.service_extras(id) ON DELETE CASCADE;

--
-- Name: part_sheets part_sheets_part_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_part_fkey FOREIGN KEY (part) REFERENCES public.positions(code);

--
-- Name: part_sheets part_sheets_proc_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_proc_id_fkey FOREIGN KEY (proc_id) REFERENCES public.worship_proc(id) ON DELETE CASCADE;

--
-- Name: part_sheets part_sheets_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_sheets
    ADD CONSTRAINT part_sheets_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: pledge_talks pledge_talks_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pledge_talks
    ADD CONSTRAINT pledge_talks_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: pledge_talks pledge_talks_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pledge_talks
    ADD CONSTRAINT pledge_talks_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: pledges pledges_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pledges
    ADD CONSTRAINT pledges_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: poll_options poll_options_poll_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.poll_options
    ADD CONSTRAINT poll_options_poll_id_fkey FOREIGN KEY (poll_id) REFERENCES public.polls(id) ON DELETE CASCADE;

--
-- Name: poll_votes poll_votes_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.poll_votes
    ADD CONSTRAINT poll_votes_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: poll_votes poll_votes_option_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.poll_votes
    ADD CONSTRAINT poll_votes_option_id_fkey FOREIGN KEY (option_id) REFERENCES public.poll_options(id) ON DELETE CASCADE;

--
-- Name: poll_votes poll_votes_poll_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.poll_votes
    ADD CONSTRAINT poll_votes_poll_id_fkey FOREIGN KEY (poll_id) REFERENCES public.polls(id) ON DELETE CASCADE;

--
-- Name: polls polls_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.polls
    ADD CONSTRAINT polls_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: polls polls_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.polls
    ADD CONSTRAINT polls_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON DELETE CASCADE;

--
-- Name: posting_questions posting_questions_posting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.posting_questions
    ADD CONSTRAINT posting_questions_posting_id_fkey FOREIGN KEY (posting_id) REFERENCES public.postings(id) ON DELETE CASCADE;

--
-- Name: posting_stages posting_stages_posting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.posting_stages
    ADD CONSTRAINT posting_stages_posting_id_fkey FOREIGN KEY (posting_id) REFERENCES public.postings(id) ON DELETE CASCADE;

--
-- Name: postings postings_copied_from_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.postings
    ADD CONSTRAINT postings_copied_from_fkey FOREIGN KEY (copied_from) REFERENCES public.postings(id) ON DELETE SET NULL;

--
-- Name: practice_answers practice_answers_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_answers
    ADD CONSTRAINT practice_answers_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: practice_answers practice_answers_practice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_answers
    ADD CONSTRAINT practice_answers_practice_id_fkey FOREIGN KEY (practice_id) REFERENCES public.ministry_practices(id) ON DELETE CASCADE;

--
-- Name: practice_attendance practice_attendance_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_attendance
    ADD CONSTRAINT practice_attendance_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: practice_attendance practice_attendance_practice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_attendance
    ADD CONSTRAINT practice_attendance_practice_id_fkey FOREIGN KEY (practice_id) REFERENCES public.ministry_practices(id) ON DELETE CASCADE;

--
-- Name: practice_attendance practice_attendance_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_attendance
    ADD CONSTRAINT practice_attendance_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: practice_votes practice_votes_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_votes
    ADD CONSTRAINT practice_votes_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: practice_votes practice_votes_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_votes
    ADD CONSTRAINT practice_votes_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: practice_votes practice_votes_poll_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.practice_votes
    ADD CONSTRAINT practice_votes_poll_id_fkey FOREIGN KEY (poll_id) REFERENCES public.polls(id) ON DELETE SET NULL;

--
-- Name: prayer_taps prayer_taps_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prayer_taps
    ADD CONSTRAINT prayer_taps_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: prayers prayers_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prayers
    ADD CONSTRAINT prayers_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: prayers prayers_hidden_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prayers
    ADD CONSTRAINT prayers_hidden_by_fkey FOREIGN KEY (hidden_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: prayers prayers_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prayers
    ADD CONSTRAINT prayers_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: proc_kinds proc_kinds_occasion_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proc_kinds
    ADD CONSTRAINT proc_kinds_occasion_fkey FOREIGN KEY (occasion) REFERENCES public.occasions(code) ON UPDATE CASCADE ON DELETE SET NULL;

--
-- Name: push_subscriptions push_subscriptions_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: service_extras service_extras_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_extras
    ADD CONSTRAINT service_extras_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: service_extras service_extras_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_extras
    ADD CONSTRAINT service_extras_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: services services_ministry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_ministry_id_fkey FOREIGN KEY (ministry_id) REFERENCES public.ministries(id) ON DELETE CASCADE;

--
-- Name: setlist_items setlist_items_medley_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_items
    ADD CONSTRAINT setlist_items_medley_id_fkey FOREIGN KEY (medley_id) REFERENCES public.medleys(id) ON DELETE SET NULL;

--
-- Name: setlist_items setlist_items_setlist_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_items
    ADD CONSTRAINT setlist_items_setlist_id_fkey FOREIGN KEY (setlist_id) REFERENCES public.setlists(id) ON DELETE CASCADE;

--
-- Name: setlist_items setlist_items_sheet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_items
    ADD CONSTRAINT setlist_items_sheet_id_fkey FOREIGN KEY (sheet_id) REFERENCES public.sheet_versions(id) ON DELETE SET NULL;

--
-- Name: setlist_items setlist_items_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_items
    ADD CONSTRAINT setlist_items_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id);

--
-- Name: setlist_versions setlist_versions_saved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_versions
    ADD CONSTRAINT setlist_versions_saved_by_fkey FOREIGN KEY (saved_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: setlist_versions setlist_versions_setlist_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlist_versions
    ADD CONSTRAINT setlist_versions_setlist_id_fkey FOREIGN KEY (setlist_id) REFERENCES public.setlists(id) ON DELETE CASCADE;

--
-- Name: setlists setlists_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlists
    ADD CONSTRAINT setlists_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;

--
-- Name: setlists setlists_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.setlists
    ADD CONSTRAINT setlists_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: share_links share_links_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: sheet_ink sheet_ink_author_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_ink
    ADD CONSTRAINT sheet_ink_author_fkey FOREIGN KEY (author) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: sheet_ink sheet_ink_deleted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_ink
    ADD CONSTRAINT sheet_ink_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: sheet_ink sheet_ink_sheet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_ink
    ADD CONSTRAINT sheet_ink_sheet_id_fkey FOREIGN KEY (sheet_id) REFERENCES public.sheet_versions(id) ON DELETE CASCADE;

--
-- Name: sheet_notes sheet_notes_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_notes
    ADD CONSTRAINT sheet_notes_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: sheet_notes sheet_notes_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_notes
    ADD CONSTRAINT sheet_notes_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE SET NULL;

--
-- Name: sheet_versions sheet_versions_added_for_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_added_for_fkey FOREIGN KEY (added_for) REFERENCES public.services(id) ON DELETE SET NULL;

--
-- Name: sheet_versions sheet_versions_base_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_base_id_fkey FOREIGN KEY (base_id) REFERENCES public.sheet_versions(id) ON DELETE SET NULL;

--
-- Name: sheet_versions sheet_versions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: sheet_versions sheet_versions_medley_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_medley_id_fkey FOREIGN KEY (medley_id) REFERENCES public.medleys(id) ON DELETE SET NULL;

--
-- Name: sheet_versions sheet_versions_setlist_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_setlist_fkey FOREIGN KEY (setlist_id) REFERENCES public.setlists(id) ON DELETE SET NULL;

--
-- Name: sheet_versions sheet_versions_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sheet_versions
    ADD CONSTRAINT sheet_versions_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: song_aliases song_aliases_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.song_aliases
    ADD CONSTRAINT song_aliases_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: song_aliases song_aliases_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.song_aliases
    ADD CONSTRAINT song_aliases_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: song_refs song_refs_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.song_refs
    ADD CONSTRAINT song_refs_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: stage_eval_items stage_eval_items_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_eval_items
    ADD CONSTRAINT stage_eval_items_stage_id_fkey FOREIGN KEY (stage_id) REFERENCES public.posting_stages(id) ON DELETE CASCADE;

--
-- Name: trainee_postpones trainee_postpones_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_postpones
    ADD CONSTRAINT trainee_postpones_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id) ON DELETE CASCADE;

--
-- Name: trainee_postpones trainee_postpones_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_postpones
    ADD CONSTRAINT trainee_postpones_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: trainee_weeks trainee_weeks_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_weeks
    ADD CONSTRAINT trainee_weeks_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id) ON DELETE CASCADE;

--
-- Name: trainee_weeks trainee_weeks_leader_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_weeks
    ADD CONSTRAINT trainee_weeks_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: trainee_weeks trainee_weeks_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainee_weeks
    ADD CONSTRAINT trainee_weeks_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: video_songs video_songs_song_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_songs
    ADD CONSTRAINT video_songs_song_id_fkey FOREIGN KEY (song_id) REFERENCES public.songs(id) ON DELETE CASCADE;

--
-- Name: video_songs video_songs_video_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_songs
    ADD CONSTRAINT video_songs_video_id_fkey FOREIGN KEY (video_id) REFERENCES public.worship_videos(id) ON DELETE CASCADE;

--
-- Name: viewer_orders viewer_orders_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewer_orders
    ADD CONSTRAINT viewer_orders_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

--
-- Name: worship_proc worship_proc_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worship_proc
    ADD CONSTRAINT worship_proc_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.members(id) ON DELETE SET NULL;

--
-- Name: worship_proc worship_proc_kind_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worship_proc
    ADD CONSTRAINT worship_proc_kind_fkey FOREIGN KEY (kind) REFERENCES public.proc_kinds(code) ON UPDATE CASCADE ON DELETE RESTRICT;

--
-- Name: activity_days; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_days ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_days activity_days_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_days_admin ON public.activity_days USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: activity_days activity_days_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_days_read ON public.activity_days FOR SELECT USING (public.is_member());

--
-- Name: activity_types; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_types ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_types activity_types_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_types_admin ON public.activity_types USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: activity_types activity_types_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_types_read ON public.activity_types FOR SELECT USING (public.is_member());

--
-- Name: alumni; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.alumni ENABLE ROW LEVEL SECURITY;

--
-- Name: alumni alumni_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY alumni_admin ON public.alumni USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: applications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;

--
-- Name: applications applications_admin_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applications_admin_delete ON public.applications FOR DELETE USING (public.is_admin());

--
-- Name: applications applications_admin_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applications_admin_update ON public.applications FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: applications applications_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applications_insert ON public.applications FOR INSERT TO anon, authenticated WITH CHECK (true);

--
-- Name: applications applications_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applications_read_own ON public.applications FOR SELECT USING (((user_id = auth.uid()) OR public.is_admin()));

--
-- Name: applied_meta; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.applied_meta ENABLE ROW LEVEL SECURITY;

--
-- Name: applied_meta applied_meta_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applied_meta_read ON public.applied_meta FOR SELECT USING (public.is_member());

--
-- Name: applied_songs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.applied_songs ENABLE ROW LEVEL SECURITY;

--
-- Name: applied_songs applied_songs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applied_songs_read ON public.applied_songs FOR SELECT USING ((public.is_member() AND (EXISTS ( SELECT 1
   FROM public.services s
  WHERE ((s.id = applied_songs.service_id) AND ((s.status = 'published'::text) OR public.is_admin()))))));

--
-- Name: applied_songs applied_songs_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY applied_songs_write ON public.applied_songs USING ((public.is_admin() OR public.can_edit_conti(service_id))) WITH CHECK ((public.is_admin() OR public.can_edit_conti(service_id)));

--
-- Name: assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: assignments assignments_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY assignments_admin ON public.assignments USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: attendance; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

--
-- Name: attendance attendance_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY attendance_admin ON public.attendance USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: attendance attendance_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY attendance_read_own ON public.attendance FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log audit_log_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_log_read ON public.audit_log FOR SELECT USING (public.is_admin());

--
-- Name: availability_months avail_months_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY avail_months_admin ON public.availability_months USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: availability_months avail_months_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY avail_months_read ON public.availability_months FOR SELECT USING (public.is_member());

--
-- Name: availability_notes avail_notes_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY avail_notes_delete ON public.availability_notes FOR DELETE USING (((member_id = auth.uid()) AND public.is_month_open_for(month, 'sunday'::text)));

--
-- Name: availability_notes avail_notes_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY avail_notes_insert ON public.availability_notes FOR INSERT WITH CHECK (((member_id = auth.uid()) AND public.is_active_member() AND public.is_month_open_for(month, 'sunday'::text)));

--
-- Name: availability_notes avail_notes_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY avail_notes_read ON public.availability_notes FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: availability_notes avail_notes_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY avail_notes_update ON public.availability_notes FOR UPDATE USING (((member_id = auth.uid()) AND public.is_month_open_for(month, 'sunday'::text))) WITH CHECK (((member_id = auth.uid()) AND public.is_month_open_for(month, 'sunday'::text)));

--
-- Name: availability; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.availability ENABLE ROW LEVEL SECURITY;

--
-- Name: availability availability_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY availability_admin ON public.availability USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: availability availability_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY availability_delete_own ON public.availability FOR DELETE USING (((member_id = auth.uid()) AND public.is_month_open_for(date, kind)));

--
-- Name: availability availability_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY availability_insert_own ON public.availability FOR INSERT WITH CHECK (((member_id = auth.uid()) AND public.is_active_member() AND public.is_month_open_for(date, kind)));

--
-- Name: availability_months; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.availability_months ENABLE ROW LEVEL SECURITY;

--
-- Name: availability_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.availability_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: availability availability_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY availability_read ON public.availability FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: availability availability_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY availability_update_own ON public.availability FOR UPDATE USING (((member_id = auth.uid()) AND public.is_month_open_for(date, kind))) WITH CHECK (((member_id = auth.uid()) AND public.is_active_member() AND public.is_month_open_for(date, kind)));

--
-- Name: backup_books; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.backup_books ENABLE ROW LEVEL SECURITY;

--
-- Name: backup_books backup_books_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_books_admin ON public.backup_books USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: backup_books backup_books_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_books_read ON public.backup_books FOR SELECT USING (public.is_member());

--
-- Name: backup_bpm; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.backup_bpm ENABLE ROW LEVEL SECURITY;

--
-- Name: backup_bpm backup_bpm_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_bpm_read ON public.backup_bpm FOR SELECT USING (public.is_member());

--
-- Name: backup_live; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.backup_live ENABLE ROW LEVEL SECURITY;

--
-- Name: backup_live backup_live_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_live_read ON public.backup_live FOR SELECT USING (public.is_member());

--
-- Name: backup_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.backup_log ENABLE ROW LEVEL SECURITY;

--
-- Name: backup_log backup_log_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_log_read ON public.backup_log FOR SELECT USING (public.is_admin());

--
-- Name: backup_songs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.backup_songs ENABLE ROW LEVEL SECURITY;

--
-- Name: backup_songs backup_songs_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_songs_admin ON public.backup_songs USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: backup_songs backup_songs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY backup_songs_read ON public.backup_songs FOR SELECT USING (public.is_member());

--
-- Name: cue_sheets cue_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cue_delete ON public.cue_sheets FOR DELETE USING (public.can_cue(service_id));

--
-- Name: cue_sheets cue_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cue_insert ON public.cue_sheets FOR INSERT WITH CHECK (public.can_cue(service_id));

--
-- Name: cue_sheets cue_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cue_read ON public.cue_sheets FOR SELECT USING (public.is_member());

--
-- Name: cue_sheets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.cue_sheets ENABLE ROW LEVEL SECURITY;

--
-- Name: cue_sheets cue_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cue_update ON public.cue_sheets FOR UPDATE USING (public.can_cue(service_id)) WITH CHECK (public.can_cue(service_id));

--
-- Name: eval_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.eval_items ENABLE ROW LEVEL SECURITY;

--
-- Name: eval_items eval_items_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY eval_items_admin ON public.eval_items USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: interview_evaluations evals_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evals_delete_own ON public.interview_evaluations FOR DELETE USING ((public.is_admin() AND (interviewer_id = auth.uid())));

--
-- Name: interview_evaluations evals_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evals_read ON public.interview_evaluations FOR SELECT USING (public.is_admin());

--
-- Name: interview_evaluations evals_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evals_update_own ON public.interview_evaluations FOR UPDATE USING ((public.is_admin() AND (interviewer_id = auth.uid()))) WITH CHECK ((public.is_admin() AND (interviewer_id = auth.uid())));

--
-- Name: interview_evaluations evals_write_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evals_write_own ON public.interview_evaluations FOR INSERT WITH CHECK ((public.is_admin() AND (interviewer_id = auth.uid())));

--
-- Name: member_extra_positions extra_pos_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY extra_pos_admin ON public.member_extra_positions USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: member_extra_positions extra_pos_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY extra_pos_read ON public.member_extra_positions FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: forecast_exits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.forecast_exits ENABLE ROW LEVEL SECURITY;

--
-- Name: forecast_exits forecast_exits_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY forecast_exits_admin ON public.forecast_exits USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: forecast_heirs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.forecast_heirs ENABLE ROW LEVEL SECURITY;

--
-- Name: forecast_heirs forecast_heirs_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY forecast_heirs_admin ON public.forecast_heirs USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: guests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;

--
-- Name: guests guests_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY guests_admin ON public.guests USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: notification_inbox inbox_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY inbox_read ON public.notification_inbox FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: ink_extra; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ink_extra ENABLE ROW LEVEL SECURITY;

--
-- Name: ink_extra ink_extra_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ink_extra_read ON public.ink_extra FOR SELECT USING (public.is_member());

--
-- Name: interview_evaluations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.interview_evaluations ENABLE ROW LEVEL SECURITY;

--
-- Name: lineup_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.lineup_history ENABLE ROW LEVEL SECURITY;

--
-- Name: lineup_history lineup_history_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY lineup_history_admin ON public.lineup_history USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: lineup_history lineup_history_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY lineup_history_read ON public.lineup_history FOR SELECT USING (public.is_member());

--
-- Name: live_changes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.live_changes ENABLE ROW LEVEL SECURITY;

--
-- Name: live_changes live_changes_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY live_changes_read ON public.live_changes FOR SELECT TO authenticated USING ((public.is_admin() OR (public.is_member() AND public.live_member_table(tbl))));

--
-- Name: ministry_availability m_avail_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_avail_admin ON public.ministry_availability USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: ministry_availability m_avail_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_avail_delete ON public.ministry_availability FOR DELETE USING (((member_id = auth.uid()) AND public.ministry_service_open(service_id)));

--
-- Name: ministry_availability m_avail_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_avail_insert ON public.ministry_availability FOR INSERT WITH CHECK (((member_id = auth.uid()) AND public.ministry_service_open(service_id)));

--
-- Name: ministry_availability m_avail_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_avail_read ON public.ministry_availability FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: ministry_availability m_avail_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_avail_update ON public.ministry_availability FOR UPDATE USING (((member_id = auth.uid()) AND public.ministry_service_open(service_id))) WITH CHECK (((member_id = auth.uid()) AND public.ministry_service_open(service_id)));

--
-- Name: ministry_poll m_poll_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_poll_admin ON public.ministry_poll USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: ministry_poll m_poll_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_poll_delete ON public.ministry_poll FOR DELETE USING (((member_id = auth.uid()) AND public.ministry_poll_open_for_me(ministry_id)));

--
-- Name: ministry_poll m_poll_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_poll_insert ON public.ministry_poll FOR INSERT WITH CHECK (((member_id = auth.uid()) AND public.ministry_poll_open_for_me(ministry_id)));

--
-- Name: ministry_poll m_poll_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_poll_read ON public.ministry_poll FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: ministry_poll m_poll_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_poll_update ON public.ministry_poll FOR UPDATE USING (((member_id = auth.uid()) AND public.ministry_poll_open_for_me(ministry_id))) WITH CHECK (((member_id = auth.uid()) AND public.ministry_poll_open_for_me(ministry_id)));

--
-- Name: ministry_practices m_practice_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_practice_admin ON public.ministry_practices USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: ministry_practices m_practice_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY m_practice_read ON public.ministry_practices FOR SELECT USING (public.is_member());

--
-- Name: medley_songs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.medley_songs ENABLE ROW LEVEL SECURITY;

--
-- Name: medley_songs medley_songs_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY medley_songs_admin ON public.medley_songs USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: medley_songs medley_songs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY medley_songs_read ON public.medley_songs FOR SELECT USING (public.is_member());

--
-- Name: medleys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.medleys ENABLE ROW LEVEL SECURITY;

--
-- Name: medleys medleys_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY medleys_admin ON public.medleys USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: medleys medleys_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY medleys_read ON public.medleys FOR SELECT USING (public.is_member());

--
-- Name: team_meetings meetings_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY meetings_admin ON public.team_meetings USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: team_meetings meetings_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY meetings_read ON public.team_meetings FOR SELECT USING (public.is_member());

--
-- Name: member_extra_positions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.member_extra_positions ENABLE ROW LEVEL SECURITY;

--
-- Name: member_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.member_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: member_notes member_notes_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY member_notes_admin ON public.member_notes USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: member_skills; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.member_skills ENABLE ROW LEVEL SECURITY;

--
-- Name: members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

--
-- Name: members members_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY members_admin ON public.members USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: members members_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY members_read ON public.members FOR SELECT USING (((id = auth.uid()) OR public.is_admin()));

--
-- Name: members members_update_self; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY members_update_self ON public.members FOR UPDATE USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));

--
-- Name: message_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.message_log ENABLE ROW LEVEL SECURITY;

--
-- Name: message_log message_log_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY message_log_insert ON public.message_log FOR INSERT WITH CHECK ((public.is_admin() AND (sent_by = auth.uid())));

--
-- Name: message_log message_log_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY message_log_read ON public.message_log FOR SELECT USING (public.is_admin());

--
-- Name: message_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: metro_live; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.metro_live ENABLE ROW LEVEL SECURITY;

--
-- Name: metro_live metro_live_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY metro_live_read ON public.metro_live FOR SELECT USING (public.is_member());

--
-- Name: ministries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ministries ENABLE ROW LEVEL SECURITY;

--
-- Name: ministries ministries_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ministries_admin ON public.ministries USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: ministries ministries_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ministries_read ON public.ministries FOR SELECT USING (public.is_member());

--
-- Name: ministry_availability; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ministry_availability ENABLE ROW LEVEL SECURITY;

--
-- Name: ministry_poll; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ministry_poll ENABLE ROW LEVEL SECURITY;

--
-- Name: ministry_practices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ministry_practices ENABLE ROW LEVEL SECURITY;

--
-- Name: ministry_targets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ministry_targets ENABLE ROW LEVEL SECURITY;

--
-- Name: ministry_targets ministry_targets_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ministry_targets_admin ON public.ministry_targets USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: ministry_targets ministry_targets_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ministry_targets_read ON public.ministry_targets FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: my_pages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.my_pages ENABLE ROW LEVEL SECURITY;

--
-- Name: my_pages my_pages_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY my_pages_delete ON public.my_pages FOR DELETE USING ((member_id = auth.uid()));

--
-- Name: my_pages my_pages_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY my_pages_insert ON public.my_pages FOR INSERT WITH CHECK (((member_id = auth.uid()) AND public.is_member() AND ((share_part IS NULL) OR public.has_part(share_part)) AND ((path IS NULL) OR (path ~~ (('mine/'::text || (auth.uid())::text) || '/%'::text))) AND ((images IS NULL) OR (NOT (EXISTS ( SELECT 1
   FROM unnest(my_pages.images) u(u)
  WHERE (u.u !~~ (('mine/'::text || (auth.uid())::text) || '/%'::text))))))));

--
-- Name: my_pages my_pages_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY my_pages_read ON public.my_pages FOR SELECT USING (((member_id = auth.uid()) OR ((share_part IS NOT NULL) AND public.is_member() AND public.has_part(share_part))));

--
-- Name: my_pages my_pages_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY my_pages_update ON public.my_pages FOR UPDATE USING ((member_id = auth.uid())) WITH CHECK (((member_id = auth.uid()) AND ((share_part IS NULL) OR public.has_part(share_part)) AND ((path IS NULL) OR (path ~~ (('mine/'::text || (auth.uid())::text) || '/%'::text))) AND ((images IS NULL) OR (NOT (EXISTS ( SELECT 1
   FROM unnest(my_pages.images) u(u)
  WHERE (u.u !~~ (('mine/'::text || (auth.uid())::text) || '/%'::text))))))));

--
-- Name: news_seen; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.news_seen ENABLE ROW LEVEL SECURITY;

--
-- Name: news_seen news_seen_admin_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY news_seen_admin_read ON public.news_seen FOR SELECT USING (public.is_admin());

--
-- Name: news_seen news_seen_self; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY news_seen_self ON public.news_seen USING ((member_id = auth.uid())) WITH CHECK ((member_id = auth.uid()));

--
-- Name: notification_inbox; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notification_inbox ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications notifications_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notifications_read ON public.notifications FOR SELECT USING ((public.is_admin() OR (EXISTS ( SELECT 1
   FROM public.notification_inbox i
  WHERE ((i.notification_id = notifications.id) AND (i.member_id = auth.uid()))))));

--
-- Name: notify_sent; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notify_sent ENABLE ROW LEVEL SECURITY;

--
-- Name: notify_sent notify_sent_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notify_sent_read ON public.notify_sent FOR SELECT USING (public.is_admin());

--
-- Name: notify_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notify_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: notify_settings notify_settings_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notify_settings_admin ON public.notify_settings USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: nurture_grades; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nurture_grades ENABLE ROW LEVEL SECURITY;

--
-- Name: nurture_grades nurture_grades_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY nurture_grades_read ON public.nurture_grades FOR SELECT USING (public.is_admin());

--
-- Name: nurture_sync; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nurture_sync ENABLE ROW LEVEL SECURITY;

--
-- Name: nurture_sync nurture_sync_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY nurture_sync_read ON public.nurture_sync FOR SELECT USING (public.is_admin());

--
-- Name: occasions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.occasions ENABLE ROW LEVEL SECURITY;

--
-- Name: occasions occasions_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY occasions_admin ON public.occasions USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: occasions occasions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY occasions_read ON public.occasions FOR SELECT USING (public.is_member());

--
-- Name: ops_secrets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ops_secrets ENABLE ROW LEVEL SECURITY;

--
-- Name: practice_answers p_answer_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_answer_admin ON public.practice_answers USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: practice_answers p_answer_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_answer_delete ON public.practice_answers FOR DELETE USING (((member_id = auth.uid()) AND public.practice_answer_open(practice_id)));

--
-- Name: practice_answers p_answer_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_answer_insert ON public.practice_answers FOR INSERT WITH CHECK (((member_id = auth.uid()) AND public.practice_answer_open(practice_id)));

--
-- Name: practice_answers p_answer_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_answer_read ON public.practice_answers FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: practice_answers p_answer_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_answer_update ON public.practice_answers FOR UPDATE USING (((member_id = auth.uid()) AND public.practice_answer_open(practice_id))) WITH CHECK (((member_id = auth.uid()) AND public.practice_answer_open(practice_id)));

--
-- Name: practice_attendance p_att_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_att_admin ON public.practice_attendance USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: practice_attendance p_att_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY p_att_read ON public.practice_attendance FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: part_picks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.part_picks ENABLE ROW LEVEL SECURITY;

--
-- Name: part_picks part_picks_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_picks_own ON public.part_picks USING ((member_id = auth.uid())) WITH CHECK (((member_id = auth.uid()) AND public.is_member()));

--
-- Name: part_sheets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.part_sheets ENABLE ROW LEVEL SECURITY;

--
-- Name: part_sheets part_sheets_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_sheets_delete ON public.part_sheets FOR DELETE USING ((public.has_part(part) AND ((created_by = auth.uid()) OR public.is_admin())));

--
-- Name: part_sheets part_sheets_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_sheets_insert ON public.part_sheets FOR INSERT WITH CHECK ((public.is_member() AND public.has_part(part)));

--
-- Name: part_sheets part_sheets_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_sheets_read ON public.part_sheets FOR SELECT USING ((public.is_member() AND public.has_part(part)));

--
-- Name: part_sheets part_sheets_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_sheets_update ON public.part_sheets FOR UPDATE USING ((public.has_part(part) AND ((created_by = auth.uid()) OR public.is_admin()))) WITH CHECK (public.has_part(part));

--
-- Name: pledge_versions pledge_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pledge_admin ON public.pledge_versions USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: pledge_versions pledge_read_active; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pledge_read_active ON public.pledge_versions FOR SELECT USING ((is_active OR public.is_admin()));

--
-- Name: pledge_talks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pledge_talks ENABLE ROW LEVEL SECURITY;

--
-- Name: pledge_talks pledge_talks_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pledge_talks_admin ON public.pledge_talks TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: pledge_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pledge_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: pledges; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pledges ENABLE ROW LEVEL SECURITY;

--
-- Name: pledges pledges_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pledges_read ON public.pledges FOR SELECT TO authenticated USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: pledges pledges_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pledges_update ON public.pledges FOR UPDATE TO authenticated USING (((member_id = auth.uid()) AND (ended_at IS NULL))) WITH CHECK (((member_id = auth.uid()) AND (ended_at IS NULL)));

--
-- Name: poll_options; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;

--
-- Name: poll_options poll_options_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY poll_options_read ON public.poll_options FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.polls p
  WHERE ((p.id = poll_options.poll_id) AND (public.is_admin() OR public.poll_targeted(p.notification_id))))));

--
-- Name: poll_votes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

--
-- Name: polls; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;

--
-- Name: polls polls_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY polls_read ON public.polls FOR SELECT USING ((public.is_admin() OR public.poll_targeted(notification_id)));

--
-- Name: positions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.positions ENABLE ROW LEVEL SECURITY;

--
-- Name: positions positions_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY positions_admin ON public.positions USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: positions positions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY positions_read ON public.positions FOR SELECT USING (true);

--
-- Name: posting_questions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.posting_questions ENABLE ROW LEVEL SECURITY;

--
-- Name: posting_questions posting_questions_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY posting_questions_admin ON public.posting_questions TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: posting_questions posting_questions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY posting_questions_read ON public.posting_questions FOR SELECT TO anon, authenticated USING ((public.is_admin() OR (EXISTS ( SELECT 1
   FROM public.postings p
  WHERE ((p.id = posting_questions.posting_id) AND (p.status = 'open'::text))))));

--
-- Name: posting_stages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.posting_stages ENABLE ROW LEVEL SECURITY;

--
-- Name: posting_stages posting_stages_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY posting_stages_admin ON public.posting_stages TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: posting_stages posting_stages_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY posting_stages_read ON public.posting_stages FOR SELECT TO anon, authenticated USING ((public.is_admin() OR (EXISTS ( SELECT 1
   FROM public.postings p
  WHERE ((p.id = posting_stages.posting_id) AND (p.status = 'open'::text))))));

--
-- Name: postings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.postings ENABLE ROW LEVEL SECURITY;

--
-- Name: postings postings_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY postings_admin ON public.postings TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: postings postings_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY postings_read ON public.postings FOR SELECT TO anon, authenticated USING (((status = 'open'::text) OR public.is_admin()));

--
-- Name: trainee_postpones postpones_admin_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY postpones_admin_delete ON public.trainee_postpones FOR DELETE USING (public.is_admin());

--
-- Name: trainee_postpones postpones_admin_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY postpones_admin_insert ON public.trainee_postpones FOR INSERT WITH CHECK ((public.is_admin() AND (created_by = auth.uid())));

--
-- Name: trainee_postpones postpones_admin_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY postpones_admin_read ON public.trainee_postpones FOR SELECT USING (public.is_admin());

--
-- Name: practice_answers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.practice_answers ENABLE ROW LEVEL SECURITY;

--
-- Name: practice_attendance; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.practice_attendance ENABLE ROW LEVEL SECURITY;

--
-- Name: practice_votes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.practice_votes ENABLE ROW LEVEL SECURITY;

--
-- Name: practice_votes practice_votes_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY practice_votes_read ON public.practice_votes FOR SELECT USING (public.is_admin());

--
-- Name: prayer_taps; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prayer_taps ENABLE ROW LEVEL SECURITY;

--
-- Name: prayers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prayers ENABLE ROW LEVEL SECURITY;

--
-- Name: prayers prayers_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prayers_delete ON public.prayers FOR DELETE USING ((public.is_member() AND ((author_id = auth.uid()) OR public.is_admin())));

--
-- Name: prayers prayers_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prayers_insert ON public.prayers FOR INSERT WITH CHECK ((public.is_member() AND (author_id = auth.uid())));

--
-- Name: prayers prayers_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prayers_read ON public.prayers FOR SELECT USING ((public.is_member() AND ((hidden_at IS NULL) OR public.is_admin())));

--
-- Name: prayers prayers_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prayers_update ON public.prayers FOR UPDATE USING ((public.is_member() AND ((author_id = auth.uid()) OR public.is_admin()))) WITH CHECK ((public.is_member() AND ((author_id = auth.uid()) OR public.is_admin())));

--
-- Name: proc_kinds; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proc_kinds ENABLE ROW LEVEL SECURITY;

--
-- Name: proc_kinds proc_kinds_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY proc_kinds_admin ON public.proc_kinds USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: proc_kinds proc_kinds_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY proc_kinds_read ON public.proc_kinds FOR SELECT USING (public.is_member());

--
-- Name: push_subscriptions push_subs_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY push_subs_delete ON public.push_subscriptions FOR DELETE USING ((member_id = auth.uid()));

--
-- Name: push_subscriptions push_subs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY push_subs_read ON public.push_subscriptions FOR SELECT USING (((member_id = auth.uid()) OR public.is_admin()));

--
-- Name: push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: role_titles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.role_titles ENABLE ROW LEVEL SECURITY;

--
-- Name: role_titles role_titles_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY role_titles_admin ON public.role_titles USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: role_titles role_titles_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY role_titles_read ON public.role_titles FOR SELECT USING (public.is_member());

--
-- Name: service_extras; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_extras ENABLE ROW LEVEL SECURITY;

--
-- Name: service_extras service_extras_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_extras_read ON public.service_extras FOR SELECT USING ((public.is_member() AND (EXISTS ( SELECT 1
   FROM public.services s
  WHERE ((s.id = service_extras.service_id) AND ((s.status = 'published'::text) OR public.is_admin()))))));

--
-- Name: service_extras service_extras_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_extras_write ON public.service_extras USING (public.can_edit_conti(service_id)) WITH CHECK (public.can_edit_conti(service_id));

--
-- Name: services; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

--
-- Name: services services_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY services_admin ON public.services USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: services services_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY services_read ON public.services FOR SELECT USING ((((status = 'published'::text) AND public.is_member()) OR public.is_admin()));

--
-- Name: services services_read_ministry; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY services_read_ministry ON public.services FOR SELECT USING (((ministry_id IS NOT NULL) AND public.is_member()));

--
-- Name: setlist_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.setlist_items ENABLE ROW LEVEL SECURITY;

--
-- Name: setlist_items setlist_items_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY setlist_items_admin ON public.setlist_items USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: setlist_items setlist_items_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY setlist_items_read ON public.setlist_items FOR SELECT USING ((public.is_member() AND (EXISTS ( SELECT 1
   FROM public.setlists sl
  WHERE ((sl.id = setlist_items.setlist_id) AND ((sl.status = 'published'::text) OR ((sl.service_id IS NOT NULL) AND public.can_edit_conti(sl.service_id))))))));

--
-- Name: setlist_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.setlist_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: setlist_versions setlist_versions_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY setlist_versions_admin ON public.setlist_versions USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: setlist_versions setlist_versions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY setlist_versions_read ON public.setlist_versions FOR SELECT USING (public.is_member());

--
-- Name: setlists; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.setlists ENABLE ROW LEVEL SECURITY;

--
-- Name: setlists setlists_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY setlists_admin ON public.setlists USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: setlists setlists_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY setlists_read ON public.setlists FOR SELECT USING ((public.is_member() AND ((status = 'published'::text) OR ((service_id IS NOT NULL) AND public.can_edit_conti(service_id)))));

--
-- Name: team_settings settings_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY settings_admin ON public.team_settings USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: team_settings settings_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY settings_read ON public.team_settings FOR SELECT USING (public.is_member());

--
-- Name: share_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.share_links ENABLE ROW LEVEL SECURITY;

--
-- Name: share_links share_links_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY share_links_admin ON public.share_links USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: sheet_ink; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sheet_ink ENABLE ROW LEVEL SECURITY;

--
-- Name: sheet_ink sheet_ink_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sheet_ink_read ON public.sheet_ink FOR SELECT USING (public.is_member());

--
-- Name: sheet_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sheet_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: sheet_notes sheet_notes_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sheet_notes_own ON public.sheet_notes USING ((member_id = auth.uid())) WITH CHECK (((member_id = auth.uid()) AND public.is_member()));

--
-- Name: sheet_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sheet_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: sheet_versions sheet_versions_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sheet_versions_admin ON public.sheet_versions USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: sheet_versions sheet_versions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sheet_versions_read ON public.sheet_versions FOR SELECT USING (public.is_member());

--
-- Name: member_skills skills_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY skills_admin ON public.member_skills USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: song_aliases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.song_aliases ENABLE ROW LEVEL SECURITY;

--
-- Name: song_aliases song_aliases_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY song_aliases_read ON public.song_aliases FOR SELECT USING (public.is_admin());

--
-- Name: song_refs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.song_refs ENABLE ROW LEVEL SECURITY;

--
-- Name: song_refs song_refs_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY song_refs_admin ON public.song_refs USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: song_refs song_refs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY song_refs_read ON public.song_refs FOR SELECT USING (public.is_member());

--
-- Name: songs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.songs ENABLE ROW LEVEL SECURITY;

--
-- Name: songs songs_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY songs_admin ON public.songs USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: songs songs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY songs_read ON public.songs FOR SELECT USING (public.is_member());

--
-- Name: stage_eval_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stage_eval_items ENABLE ROW LEVEL SECURITY;

--
-- Name: stage_eval_items stage_eval_items_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY stage_eval_items_admin ON public.stage_eval_items TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: team_meetings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.team_meetings ENABLE ROW LEVEL SECURITY;

--
-- Name: team_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.team_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: message_templates templates_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY templates_admin ON public.message_templates USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: trainee_postpones; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.trainee_postpones ENABLE ROW LEVEL SECURITY;

--
-- Name: trainee_weeks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.trainee_weeks ENABLE ROW LEVEL SECURITY;

--
-- Name: trainee_weeks trainee_weeks_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY trainee_weeks_admin ON public.trainee_weeks USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: video_songs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.video_songs ENABLE ROW LEVEL SECURITY;

--
-- Name: video_songs video_songs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY video_songs_read ON public.video_songs FOR SELECT USING (public.is_member());

--
-- Name: video_sync; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.video_sync ENABLE ROW LEVEL SECURITY;

--
-- Name: video_sync video_sync_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY video_sync_read ON public.video_sync FOR SELECT USING (public.is_admin());

--
-- Name: viewer_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.viewer_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: viewer_orders viewer_orders_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY viewer_orders_own ON public.viewer_orders USING ((member_id = auth.uid())) WITH CHECK (((member_id = auth.uid()) AND public.is_member()));

--
-- Name: worship_proc; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.worship_proc ENABLE ROW LEVEL SECURITY;

--
-- Name: worship_proc worship_proc_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY worship_proc_admin ON public.worship_proc USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: worship_proc worship_proc_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY worship_proc_read ON public.worship_proc FOR SELECT USING (public.is_member());

--
-- Name: worship_videos; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.worship_videos ENABLE ROW LEVEL SECURITY;

--
-- Name: worship_videos worship_videos_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY worship_videos_read ON public.worship_videos FOR SELECT USING (public.is_member());

--
-- Name: yt_videos; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.yt_videos ENABLE ROW LEVEL SECURITY;

--
-- Name: yt_videos yt_videos_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY yt_videos_admin ON public.yt_videos USING (public.is_admin()) WITH CHECK (public.is_admin());

--
-- Name: yt_videos yt_videos_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY yt_videos_read ON public.yt_videos FOR SELECT USING (public.is_member());

--
-- Name: FUNCTION _settings_put(p_tbl text, p_pk text[], p_rows jsonb, p_missing text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION activity_days_clear(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION activity_types_drop_answers(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION activity_types_keep(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION add_medley_original(p_medley bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION add_original_sheet(p_song bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION add_song(p_title text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION add_song_sheet(p_service uuid, p_song bigint, p_medley bigint, p_name text, p_key text, p_path text, p_pages integer, p_size integer, p_thumb text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION advance_application(p_id uuid, p_to text, p_reason text, p_interview_at timestamp with time zone, p_interview_place text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION applications_before_insert(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION applications_follow_stage(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION applications_guard_stage(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION applications_lock_pledge(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION applied_bpm_fill(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION applied_meta_touch(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION assignments_validate(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION attendance_activity_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION attendance_practice_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION attendance_self_report_clear(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION attendance_validate(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION audit_forget_application(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION audit_forget_member(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION audit_mine_last(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION audit_mine_since(p_after bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION audit_row(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION audit_undo_ok(p_tbl text, p_op text, p_changed text[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION availability_kind_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION availability_month(d date, k text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_add_custom(p_title text, p_key text, p_code text, p_images text[], p_topic integer); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_book_save(p_label text, p_path text, p_pages integer, p_size integer, p_topics jsonb, p_songs jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_code_used(p_code text, p_except bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_confirm(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_confirmed(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_counts(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_counts_admin(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_ctx_service(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_delete_custom(p_id bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_edit_custom(p_id bigint, p_title text, p_key text, p_topic integer, p_code text, p_images text[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_service_pick(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_state_live(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_status(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION backup_update(p jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_add_song(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_control_metro(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_cue(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_edit_conti(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_edit_sheets(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_ink_sheets(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_lead_backup(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_upload_object(p_name text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION can_upload_sheet(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION cancel_application(p_phone text, p_code text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION cancel_meeting_absence(p_date date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION claim_notify(p_key text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION close_poll(p_poll bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION communion_on(p_date date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION conti_deadline(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION conti_one(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION conti_share_links(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION conti_target(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION conti_week(p_from date, p_to date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION convert_plus_song(p_song bigint, p_parts jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION cue_ink_cleanup(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION cue_sheets_touch(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION decide_practice(p_date date, p_decision text, p_sun_start time without time zone, p_sun_end time without time zone); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION delete_medley(p_id bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION delete_sheet(p_id bigint, p_service uuid, p_dry boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION demo_set_stage(p_id uuid, p_stage text, p_reason text, p_interview_at timestamp with time zone, p_place text, p_changed_at timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION edit_sheet(p_id bigint, p_name text, p_delete boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION exit_reasons_ok(j jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION flow_default_ok(p text[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION flow_ok(p text[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION forecast_heirs_limit(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION guests_validate(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION has_communion(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION has_entrance(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION has_part(p_part text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION history_bundle(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION import_settings(p jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ink_extra_cleanup(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ink_put(p_service uuid, p_target text, p_ver text, p_ops jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION interview_evaluations_validate(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_active_member(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_band_member(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_band_of(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_member(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_month_open(d date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_month_open_for(d date, k text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_owner(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_week_row(d date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_worship_day(d date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION is_worship_service(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION jnull(v jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION kst_today(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION lineup_cutover(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION lineup_rows(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION link_lineup_history(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION live_member_table(t text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION live_touch(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION mark_notifications_read(p_ids bigint[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION medley_list(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION medley_sheets(p_ids bigint[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION medleys_norm(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION meeting_report_until(p_date date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION members_copy_gender(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION members_guard_update(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION members_link_history(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION members_observer_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION members_title_until_reset(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION meter_ok(p text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION metro_now(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION metro_set(p_service uuid, p jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ministry_poll_open_for_me(p_ministry uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ministry_service_open(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ministry_targeted(p_ministry uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION move_eval_stage(p_id uuid, p_stage_id uuid, p_at timestamp with time zone, p_place text, p_result text, p_condition text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION my_parts(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION my_trainee_plan(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION my_trainee_postpones(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION occ_map_ok(j jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION occasions_of(p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION occasions_on(p_date date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ops_secret_list(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION ops_secret_set(p_name text, p_value text, p_note text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION part_sheets_cleanup(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION part_sheets_fill(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION paths_ok(p_paths text[], p_prefix text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION pledge_new(p_body text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION pledge_talks_author(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION pledges_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION plus_song_candidates(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE polls; Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION poll_ends_at(p public.polls); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION poll_targeted(p_notification bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION poll_view(p_poll bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION poll_views(p_ids bigint[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION postings_sync_recruiting(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION practice_answer_open(p_practice uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION practice_attendance_validate(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION practice_vote_board(p_dates date[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION pray(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION prayer_rows(p_from date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION prayer_share(p_id bigint, p_share boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION prayer_status(p_from date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION prayer_week(ts timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION prayers_before_write(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION proc_kinds_occ_gone(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION proc_list(p_date date, p_communion boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION proc_list_occ(p_date date, p_occ text[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION proc_on(p_date date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION purge_closed_applications(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION purgeable_applications(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION reason_tag_list(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION remove_push_subscription(p_endpoint text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION report_meeting_absence(p_date date, p_tag text, p_reason text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION reset_team_data(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION restore_audit(p_id bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION rule_hits(r jsonb, d date); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION rule_ok(r jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_fields(p_table text, p_key jsonb, p_before jsonb, p_after jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_medley(p_id bigint, p_data jsonb, p_service uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_member(p_id uuid, p_before jsonb, p_after jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_setlist(p_service uuid, p_data jsonb, p_publish boolean, p_base integer); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_setlist_sheets(p_service uuid, p_data jsonb, p_base integer); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION save_trainee_week(p_application_id uuid, p_week integer, p_before jsonb, p_after jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION serve_off(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION service_extras_touch(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION services_worship_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_bpm(p_service uuid, p_ord integer, p_bpm integer, p_meter text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_communion(p_service uuid, p_on boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_conti_meta(p_service uuid, p_deadline timestamp with time zone, p_target integer); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_entrance(p_service uuid, p_on boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_flow(p_service uuid, p_flow text[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_item_bpm(p_service uuid, p_target text, p_bpm integer, p_meter text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_medley_refs(p_id bigint, p_refs jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_occasion(p_service uuid, p_code text, p_on boolean); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION set_video_playlist(p_playlist text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION setlists_quiet_past(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION settings_fresh(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION share_broadcast(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION share_links_topic(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE backup_live; Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION share_live_payload(l public.backup_live); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION sheet_fork(p_service uuid, p_ord integer, p_name text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION sheet_in_service(p_service uuid, p_sheet bigint); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION sheet_ink_put(p_service uuid, p_sheet bigint, p_ops jsonb); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION sheet_notes_anorm(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION song_sheets(p_songs bigint[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION songs_norm(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION start_member_direct(p_application_id uuid, p_user_id uuid, p_main_position text, p_result text, p_condition text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION start_rejoin(p_application_id uuid, p_user_id uuid, p_main_position text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION start_trainee(p_application_id uuid, p_user_id uuid, p_main_position text, p_start date, p_result text, p_condition text); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION team_meetings_clear_on_no(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION team_roster(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION team_settings_worship_lock(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION text_list_ok(a text[], n integer, len integer); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION touch_updated_at(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION trainee_postpones_validate(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION trainee_weeks_of(p_application_id uuid); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION undo_audit(p_ids bigint[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION video_bundle(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION vote(p_poll bigint, p_options bigint[]); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION week_row_guard(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: FUNCTION worship_dow(); Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE activity_days; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE activity_types; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE alumni; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE alumni_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE applications; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE applied_meta; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE applied_songs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE applied_songs_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE assignments; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE attendance; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE members; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE attendance_rates; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE audit_log_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE availability; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE availability_months; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE availability_notes; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE availability_summary; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE backup_books; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE backup_books_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE backup_bpm; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE backup_log; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE backup_log_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE backup_songs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE backup_songs_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE cue_sheets; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE cue_sheets_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE eval_items; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE forecast_exits; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE forecast_exits_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE forecast_heirs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE guests; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ink_extra; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE ink_extra_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE interview_evaluations; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE lineup_history; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE lineup_history_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE live_changes; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE medley_songs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE medleys; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE medleys_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE member_extra_positions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE member_notes; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE member_skills; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE message_log; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE message_log_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE message_templates; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE metro_live; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ministries; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ministry_availability; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ministry_poll; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ministry_practices; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ministry_targets; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE my_pages; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE my_pages_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE news_seen; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE notification_inbox; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE notifications; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE notifications_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE notify_sent; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE notify_settings; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE nurture_grades; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE nurture_sync; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE occasions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE ops_secrets; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE part_picks; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE part_sheets; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE part_sheets_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE pledge_talks; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE pledge_versions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE pledge_versions_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE pledges; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE poll_options; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE poll_options_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE poll_votes; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE polls_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE positions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE posting_questions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE posting_stages; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE postings; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE practice_answers; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE practice_attendance; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE practice_votes; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE prayer_taps; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE prayer_taps_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE prayers; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.id; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.body; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.urgent; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.week_of; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.created_at; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.updated_at; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.hidden_at; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.anon; Type: ACL; Schema: public; Owner: -
--

--
-- Name: COLUMN prayers.share; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE prayers_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE proc_kinds; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE services; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE published_lineups; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE push_subscriptions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE role_titles; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE service_extras; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE service_extras_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE setlist_items; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE setlist_items_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE setlist_versions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE setlists; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE setlists_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE share_links; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE share_links_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE sheet_ink; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE sheet_ink_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE sheet_notes; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE sheet_versions; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE sheet_versions_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE song_aliases; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE song_refs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE songs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE songs_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE stage_eval_items; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE team_meetings; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE team_settings; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE trainee_postpones; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE trainee_postpones_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE trainee_weeks; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE video_songs; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE video_sync; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE viewer_orders; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE worship_proc; Type: ACL; Schema: public; Owner: -
--

--
-- Name: SEQUENCE worship_proc_id_seq; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE worship_videos; Type: ACL; Schema: public; Owner: -
--

--
-- Name: TABLE yt_videos; Type: ACL; Schema: public; Owner: -
--

--
-- PostgreSQL database dump complete
--


-- ---------------------------------------------------------------------
-- 처음 값 · 바탕
-- ---------------------------------------------------------------------
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: positions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('singer', '싱어', 'vocal', 6, 2, true, 4, '싱어', true, false, false);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('key_second', '세컨건반', 'band', 1, 4, true, 1, '세컨', true, false, false);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('e_guitar', '일렉기타', 'band', 2, 5, true, 1, '일렉', true, false, false);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('acoustic', '어쿠스틱', 'band', 1, 8, false, 0, '어쿠', true, false, false);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('bass', '베이스기타', 'band', 1, 6, true, 1, '베이스', true, false, false);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('key_main', '메인건반', 'band', 1, 3, true, 1, '메인', true, true, false);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('leader', '인도자', 'leader', 2, 1, true, 1, '인도', true, true, true);
INSERT INTO public.positions (code, name, kind, max_count, sort_order, is_recruiting, base_count, short_name, active, can_cue, can_metro) VALUES ('drum', '드럼', 'band', 1, 7, true, 1, '드럼', true, false, true);


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: role_titles; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.role_titles (code, name, short, sort_order, created_at) VALUES ('team_lead', '팀장', '팀장', 1, '2026-12-04 07:52:55.224805+00');
INSERT INTO public.role_titles (code, name, short, sort_order, created_at) VALUES ('singer_lead', '싱어팀장', '싱팀', 2, '2026-12-04 07:52:55.224805+00');
INSERT INTO public.role_titles (code, name, short, sort_order, created_at) VALUES ('band_lead', '밴드팀장', '밴팀', 3, '2026-12-04 07:52:55.224805+00');
INSERT INTO public.role_titles (code, name, short, sort_order, created_at) VALUES ('treasurer', '총무', '총무', 4, '2026-12-04 07:52:55.224805+00');


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: team_settings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.team_settings (id, sat_practice_start, sat_practice_end, sunday_start, sunday_end, rec_order, rec_basis, updated_at, resend_warn_hours, forecast, conti, lineup_cutover, reason_tags, remove_reasons, exit_reasons, streak_limit, flow_default, worship_dow, worship_name, features) VALUES (1, '11:00:00', '13:30:00', '09:00:00', '12:30:00', '{skill,balance,consecutive,gender}', 'month', '2026-12-04 07:52:55.369539+00', 24, NULL, '{"rt_moved_058": true}', '2026-10-25', '{직장,학업·시험,"가족 일정",건강,여행·지방,"교회 다른 섬김"}', '{졸업·파송,"MC 콜링","휴면 연장 의사 미전달","본인 요청",기타}', '[{"away": "복무", "back": 2, "code": "military", "label": "군입대", "away_label": "군복무 중"}, {"code": "abroad", "label": "유학"}, {"code": "move", "label": "지방·이직"}, {"code": "etc", "label": "기타"}]', 5, '{conti,blessing,entrance,applied,backup,communion,communion2,offering,benediction}', 0, '주일', '{}');


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: notify_settings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('open', true, '{월} 섬김 응답을 받고 있어요', '{마감일}까지 연습·주일 가능 여부를 체크해 주세요', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('minopen', true, '{사역} 섬김 응답을 받고 있어요', '{마감일}까지 가능 여부를 체크해 주세요', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('poll', true, '{사역} 연습 시간을 골라 주세요', '{마감일}까지 · 되는 칸을 눌러 주세요', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('remind', true, '[{마감일} 마감] {무엇}', '{남은 것}. 지금 체크해 주세요', '[{"days": 1, "hour": 18}, {"days": 0, "hour": 10}]', '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('lineup', true, '{월} 배치표가 나왔어요', '{내 섬김}', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('practice', true, '{사역} 연습 시간이 정해졌어요', '{연습 일시}', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('apply', true, '새 지원서가 들어왔어요', '{지원자} · {포지션} · 모집에서 확인하세요', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('trainee', true, '{수습생}님 수습 {주차}주차 기록을 남겨 주세요', '오늘 나눔 내용을 적어 주세요', '{"dow": 6, "hour": 18}', '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('notice', true, '[공지] {제목}', '{내용}', NULL, '2026-12-04 07:52:54.809641+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('prayer_new', true, '이번 주 기도제목이 올라왔어요', '{인원}명의 기도제목을 함께 품어요', '{"dow": 6, "hour": 21}', '2026-12-04 07:52:54.831869+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('prayer_remind', true, '오늘 저녁, 함께 기도해요', '이번 주 기도제목 {개수}개를 함께 기도해요', '{"days": [2, 4], "hour": 20}', '2026-12-04 07:52:54.831869+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('prayer_urgent', true, '급한 기도제목이 올라왔어요', '{대상}님을 위해 함께 기도해 주세요', NULL, '2026-12-04 07:52:54.831869+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('birthday_soon', true, '{생일자}님 생일이 {며칠} 남았어요', '{날짜} · {정산}', '{"days": 3, "hour": 9}', '2026-12-04 07:52:54.853521+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('birthday_today', true, '오늘은 {생일자}님 생일이에요', '{정산} · 축하 메시지를 보내 주세요', '{"hour": 9}', '2026-12-04 07:52:54.853521+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('conti_up', true, '{예배} 콘티가 올라왔어요', '{곡}', NULL, '2026-12-04 07:52:54.945101+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('conti_edit', true, '{예배} 콘티가 수정됐어요', '{바뀐 것}', NULL, '2026-12-04 07:52:54.945101+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('conti_open', true, '{예배} 콘티를 준비해 주세요', '{마감}까지 올려 주세요 · 섬김자 {인원}명', '{"days": 7, "hour": 18}', '2026-12-04 07:52:54.945101+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('conti_remind', true, '[{마감일} 마감] {예배} 콘티', '아직 콘티가 올라오지 않았어요. {마감}까지 올려 주세요', '[{"days": 1, "hour": 18}, {"days": 0, "hour": 18}]', '2026-12-04 07:52:54.945101+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('sat_vote', true, '[투표] {날짜} 연습 시간이 바뀌었어요', '{시간}에 연습할 수 있는지 알려 주세요 · {마감} 마감', NULL, '2026-12-04 07:52:54.990366+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('sat_decide', true, '{날짜} 연습 {결정}', '{내용}', NULL, '2026-12-04 07:52:54.990366+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('proc', true, '예배 진행곡이 바뀌었어요', '{곡}', NULL, '2026-12-04 07:52:54.990366+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('applied_up', true, '{예배} 적용찬양이 올라왔어요', '{곡}', NULL, '2026-12-04 07:52:55.099665+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('backup_pick', true, '{예배} 백업찬양 후보가 정해졌어요', '{곡}', NULL, '2026-12-04 07:52:55.099665+00');
INSERT INTO public.notify_settings (kind, enabled, title, body, schedule, updated_at) VALUES ('backup_edit', true, '{예배} 백업찬양 후보가 바뀌었어요', '{바뀐 것}', NULL, '2026-12-04 07:52:55.099665+00');


--
-- PostgreSQL database dump complete
--

-- ---------------------------------------------------------------------
-- 처음 값 · 찬양
-- ---------------------------------------------------------------------
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: occasions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.occasions (code, name, rule, sort_order, active, created_at, rt_sec) VALUES ('communion', '성찬식', '{"type": "monthly", "weeks": [1]}', 1, true, '2026-12-04 07:52:55.257895+00', 1200);


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: proc_kinds; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.proc_kinds (code, name, tag, rule, sort_order, active, created_at, occasion) VALUES ('blessing', '축복송', '축복', 'always', 1, true, '2026-12-04 07:52:55.246599+00', NULL);
INSERT INTO public.proc_kinds (code, name, tag, rule, sort_order, active, created_at, occasion) VALUES ('offering', '봉헌송', '봉헌', 'always', 4, true, '2026-12-04 07:52:55.246599+00', NULL);
INSERT INTO public.proc_kinds (code, name, tag, rule, sort_order, active, created_at, occasion) VALUES ('benediction', '축도송', '축도', 'always', 5, true, '2026-12-04 07:52:55.246599+00', NULL);
INSERT INTO public.proc_kinds (code, name, tag, rule, sort_order, active, created_at, occasion) VALUES ('entrance', '등단송', '등단', 'toggle', 6, true, '2026-12-04 07:52:55.246599+00', NULL);
INSERT INTO public.proc_kinds (code, name, tag, rule, sort_order, active, created_at, occasion) VALUES ('communion', '성찬 찬양 1', '성찬 1', 'occasion', 2, true, '2026-12-04 07:52:55.246599+00', 'communion');
INSERT INTO public.proc_kinds (code, name, tag, rule, sort_order, active, created_at, occasion) VALUES ('communion2', '성찬 찬양 2', '성찬 2', 'occasion', 3, true, '2026-12-04 07:52:55.246599+00', 'communion');


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: backup_live; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.backup_live (id, active, leader_id, candidates, now_ref, next_ref, seq, started_at, updated_at, service_id, pub_candidates, confirmed_at, confirmed_by, pub_ver, notified_ver, pub_changes) VALUES (1, false, NULL, '{}', NULL, NULL, 0, NULL, '2026-12-04 07:52:54.980531+00', NULL, '{}', NULL, NULL, 0, 0, NULL);


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: video_sync; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.video_sync (id, playlist, page_token, pending, full_done, last_run, last_day, last_result, rule_ver) VALUES (1, '', NULL, true, false, NULL, NULL, NULL, 0);


--
-- PostgreSQL database dump complete
--

-- ---------------------------------------------------------------------
-- 처음 값 · 팀 운영
-- ---------------------------------------------------------------------
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: activity_types; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.activity_types (code, name, short, offset_days, rule, target, has_status, asks_response, serve_required, streak, self_report, time_vote, sort_order, active, created_at, start_time, end_time) VALUES ('practice', '연습', '연습', -1, '{"type": "weekly"}', 'lineup', false, true, true, false, false, true, 1, true, '2026-12-04 07:52:55.272413+00', NULL, NULL);
INSERT INTO public.activity_types (code, name, short, offset_days, rule, target, has_status, asks_response, serve_required, streak, self_report, time_vote, sort_order, active, created_at, start_time, end_time) VALUES ('meeting', '팀모임', '모임', -1, '{"type": "weekly"}', 'all', true, false, false, true, true, false, 2, true, '2026-12-04 07:52:55.272413+00', NULL, NULL);
INSERT INTO public.activity_types (code, name, short, offset_days, rule, target, has_status, asks_response, serve_required, streak, self_report, time_vote, sort_order, active, created_at, start_time, end_time) VALUES ('rehearsal', '리허설', '리허설', 0, '{"type": "weekly"}', 'lineup', false, false, false, false, false, false, 3, true, '2026-12-04 07:52:55.272413+00', NULL, NULL);


--
-- PostgreSQL database dump complete
--

-- ---------------------------------------------------------------------
-- 처음 값 · 사람
-- ---------------------------------------------------------------------
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: eval_items; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('rhythm', '실기', '박자·리듬 유지력', 1);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('chords', '실기', '코드 진행 이행', 2);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('listening', '실기', '합주 시 타 파트 청취', 3);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('recovery', '실기', '실수 회복력', 4);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('sincerity', '신앙·인성', '지원 동기의 진정성', 5);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('belonging', '신앙·인성', '공동체 소속감', 6);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('feedback', '신앙·인성', '피드백 수용 태도', 7);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('serving', '신앙·인성', '섬김에 대한 이해', 8);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('saturday', '헌신 가능성', '연습 참석 가능성', 9);
INSERT INTO public.eval_items (code, area, label, sort_order) VALUES ('practice', '헌신 가능성', '주중 개인 연습 가능 여부', 10);


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: message_templates; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('1', '① 접수 확인', '지원서 제출 직후 · 전체 지원자 · 담당자', false, '안녕하세요, [이름]님.
찬양팀장입니다.

우선 찬양팀에 지원해주셔서 감사합니다.
[이름]님의 마음이 담긴 지원서는 접수되었습니다.

해당 지원서는 리더십이 검토한 이후 개별적으로 [날짜]까지 안내드릴 예정입니다.
다만, 내부 일정으로 인해 지연될 수 있다는 점 참고 부탁드리며, 지연될 경우 별도로 안내드리도록 하겠습니다.

지원해주셔서 다시 한번 감사드리며, 곧 만나게 될 날들을 기대하며 기도하겠습니다.
오늘 하루도 주와 함께 동행하는 날 되기를 소망합니다.

감사합니다.
찬양팀장 드림', 1, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('2', '② 면접 일정 안내', '서류 확인 후 · 면접 대상자 · 담당자', false, '안녕하세요, [이름]님.
찬양팀장입니다.

보내주신 지원서를 리더십이 함께 읽었습니다. 아래 일정으로 면접을 진행하려고 합니다.

· 일시: [면접 일시]
· 장소: [면접 장소]
· 준비: 지정곡 [곡명], 자유곡 1곡

실기는 무대 수준이 아니라 팀 합주를 함께 따라올 수 있는지를 봅니다. 편하게 준비해 주세요. 일정이 어려우면 미리 말씀 부탁드립니다.

만나서 나눌 이야기를 기대하며 기도하겠습니다.

찬양팀장 드림', 2, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('2-1', '②-1 결과 안내 (미해당·미선발)', '서류 확인 후 · 미해당·미선발자 · 담당자 · 전화 먼저', true, '안녕하세요, [이름]님.
찬양팀장입니다.

찬양팀에 마음을 내어 지원해 주셔서 감사합니다. 리더십이 함께 검토한 결과, 이번 모집에서는 함께하기 어렵게 되었습니다. [사유]

다음 모집 때 다시 만날 수 있기를 기대합니다. 공동체 안에서의 [이름]님의 걸음을 응원하며 기도하겠습니다.

찬양팀장 드림', 3, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('3-hold', '③ 면접 결과 (보류)', '면접 후 2일 내 · 면접 응시자 · 담당자 · 전화 먼저', true, '안녕하세요, [이름]님.
찬양팀장입니다.

통화로 나눈 내용을 정리해 드립니다. 이번에는 수습 전환을 잠시 보류하고, [보완할 부분]을 함께 준비한 뒤 [시점]에 다시 이야기 나누려고 합니다.

[이름]님의 마음과 시간을 귀하게 여깁니다. 함께 기도하겠습니다.

찬양팀장 드림', 4, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('3-reapply', '③ 면접 결과 (추후 재지원 권유)', '면접 후 2일 내 · 면접 응시자 · 담당자 · 전화 먼저', true, '안녕하세요, [이름]님.
찬양팀장입니다.

통화로 나눈 내용을 정리해 드립니다. 이번 모집에서는 함께하기 어렵지만, [시점] 이후 다시 지원해 주시기를 권합니다.

지원해 주셔서 감사하고, [이름]님의 걸음을 응원하며 기도하겠습니다.

찬양팀장 드림', 5, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('4', '③ 합격 + ④ 수습 시작 안내', '면접 후 2일 내 · 수습 전환자 · 담당자 · 계정 정보 포함', false, '안녕하세요, [이름]님.
찬양팀장입니다.

면접에 함께해 주셔서 감사합니다. 리더십이 함께 논의한 결과, [이름]님과 수습 5주를 시작하게 되었습니다.

· 수습 시작: [수습 시작일] 연습부터
· 예배 날에는 [모이는 시간]까지 와서 세팅을 함께 지켜봐 주세요
· 1~2주는 참관, 3주차부터 연습에 함께해요

로그인해서 수습 일정을 확인할 수 있어요.
· 주소: [사이트 주소]
· 아이디: [아이디]
· 임시 비밀번호: [임시 비밀번호]
(첫 로그인 때 비밀번호를 바꿔 주세요)

새로운 걸음을 축복하며 기도하겠습니다.

찬양팀장 드림', 6, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('5', '⑤ 3주차 실전 투입 예고', '3주차 시작 전 · 수습생 · 담당자', false, '안녕하세요, [이름]님.
찬양팀장입니다.

수습 2주 동안 함께해 주셔서 감사합니다. 이번 주부터는 연습 시간에 직접 함께해요.

· 3주차: 축도·봉헌송 연습 시간에 연주로 참여
· 4주차: 지정곡 1곡을 맡아 연습 시간에 투입 (곡: [곡명])

부담 갖지 않으셔도 괜찮아요. 함께 맞춰 가는 시간입니다.

[이름]님의 걸음을 응원하며 기도하겠습니다.

찬양팀장 드림', 7, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('6', '⑥ 인터뷰 일정 안내', '5주차 시작 전 · 수습생 · 담당자', false, '안녕하세요, [이름]님.
찬양팀장입니다.

어느덧 수습 마지막 주가 되었습니다. 5주 동안의 이야기를 리더십과 함께 나누는 시간을 가지려고 해요.

· 일시: [날짜·시간]
· 장소: [장소]

평가 자리가 아니라 지난 5주를 함께 돌아보는 커피챗이에요. 편하게 와 주세요.

함께 걸어온 시간에 감사하며 기도하겠습니다.

찬양팀장 드림', 8, '2026-12-04 07:52:54.702221+00');
INSERT INTO public.message_templates (code, title, timing, sensitive, body, sort_order, updated_at) VALUES ('7', '⑦ 전환 통보·환영', '인터뷰 직후 · 전환 확정자 · 리더십', false, '안녕하세요, [이름]님.

5주 동안 함께 걸어 주셔서 감사합니다. 커피챗에서 나눈 이야기를 바탕으로, [이름]님을 찬양팀의 정식 팀원으로 맞이하게 되었습니다.

[날짜] 팀모임에서 팀 앞에 소개하고 함께 기도로 환영하려고 합니다.

합격 통보가 아니라, 공동체로 함께 걸어가는 시작이기를 소망합니다.

찬양팀 리더십 드림', 9, '2026-12-04 07:52:54.702221+00');


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: pledge_versions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.pledge_versions (id, title, content, is_active, created_at) OVERRIDING SYSTEM VALUE VALUES (1, '찬양팀 서약서 (v1)', '[여기에 실제 서약서 문구를 넣어주세요]

1. 나는 예배자로서 ...
2. 나는 팀 모임과 연습에 성실히 참여하겠습니다.
3. ...', false, '2026-12-04 07:52:54.647777+00');
INSERT INTO public.pledge_versions (id, title, content, is_active, created_at) OVERRIDING SYSTEM VALUE VALUES (2, '찬양팀 서약서 (찬양팀 규정)', '본인은 찬양팀 규정을 읽고 이해하였으며, 하나님을 섬기는 자리로 부르심 받은 은사팀의 멤버로서 다음을 지킬 것을 서약합니다. 찬양팀의 모든 사항은 교회의 지침을 우선하여 따릅니다.

1. 예배자의 자세
 · 기도로 예배를 준비하고, 라인업이 아닌 주에도 회중 가운데서 예배의 분위기를 함께 세우겠습니다.
 · 라인업 중 하품, 기지개 등 성도들의 마음을 어지럽히는 행동을 삼가겠습니다.

2. 공동체 정신
 · 신입 멤버를 비롯한 팀원들과 활발히 교류하며 조화로운 공동체를 이루겠습니다.

3. 성실 의무
 · 라인업 조사(섬김 응답) 마감 시간을 지키겠습니다. 늦게 제출해 생기는 불이익은 본인이 감수합니다.
 · 라인업 연습 시간과 토요 팀모임 시간을 지키겠습니다.
 · 콘티곡을 충분히 숙지하겠습니다.
 · 은사팀 경건회와 아침 QT 모임에 참여하겠습니다.

4. 라인업 복장 (밴드·싱어 공통)
 · 과한 노출이 있는 의상(반바지, 짧은 치마, 크롭티, 시스루 등)을 입지 않겠습니다.
 · 성의 없는 의상(잠옷, 추리닝, 슬리퍼, 발가락이 보이는 샌들 등)을 입지 않겠습니다.
 · 과한 액세서리(피어싱, 눈에 띄는 귀걸이 등)와 부적절한 메시지가 담긴 의상(해골, 악마, 선정적인 문구·그림 등)을 피하겠습니다.
 · 타투는 라인업 중 보이지 않도록 하겠습니다.
 · 선글라스나 모자를 쓰지 않겠습니다.
 · 판단이 어려운 경우 리더십의 결정을 따르겠습니다.

5. 참여와 연락
 · 라인업이나 팀모임에 참여하지 못할 때는 리더십에게 미리 알리겠습니다.
 · 3개월 이상 불참이 불가피할 때는 리더십 및 교역자와 논의하여 휴면 전환을 요청하겠습니다.
 · 휴면 중에는 연장 의사를 매월 전하겠습니다. 3회 이상 전하지 않으면 리더십과의 논의를 거쳐 탈퇴 멤버로 간주될 수 있음을 알고 있습니다.

6. 수습과 정식 전환
 · 정식 멤버로 전환되기 전까지 정해진 수습 기간을 성실히 거치겠습니다.

7. 규정 준수
 · 위 내용을 포함한 찬양팀 규정을 준수하며, 맡은 의무를 성실히 수행하겠습니다.', true, '2026-12-04 07:52:54.7232+00');


--
-- Name: pledge_versions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.pledge_versions_id_seq', 2, true);


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: postings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.postings (id, title, cohort, status, opens_on, closes_on, positions, intro, agree_note, privacy_items, slug, copied_from, sort_order, created_at) VALUES ('6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', '지금 모집', NULL, 'open', NULL, NULL, '{leader,singer,key_main,key_second,e_guitar,bass,drum}', '문항은 짧게 써도 괜찮아요.', '연주 실력보다 공동체 소속과 시간 헌신을 먼저 확인해요. 세 가지 모두 해당해야 지원할 수 있어요.', '이름, 성별, 기수, 생년월일, 연락처, 이메일, 소그룹, 포지션, 지원 동기, 이루고 싶은 것', 'now', NULL, 0, '2026-12-04 07:52:55.334195+00');


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: posting_stages; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.posting_stages (id, posting_id, sort_order, kind, name, config, hidden_at) VALUES ('b4d25416-a179-47db-9c69-f9b67818671f', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 10, 'doc', '서류 접수', '{}', NULL);
INSERT INTO public.posting_stages (id, posting_id, sort_order, kind, name, config, hidden_at) VALUES ('706b4b22-83b5-45fb-a24f-804798941a88', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 40, 'final', '정식 전환', '{}', NULL);
INSERT INTO public.posting_stages (id, posting_id, sort_order, kind, name, config, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 20, 'eval', '면접', '{"rules": {"weak": {"k": "weak", "count": 1}}, "scale": {"type": "grade", "grades": [{"k": "ok", "pts": 3, "name": "충분"}, {"k": "mid", "pts": 2, "name": "보완 필요"}, {"k": "weak", "pts": 1, "name": "미흡"}]}, "schedule": true, "evaluators": []}', NULL);
INSERT INTO public.posting_stages (id, posting_id, sort_order, kind, name, config, hidden_at) VALUES ('046a28d3-582b-4084-aaad-7b6573814443', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 30, 'trainee', '수습', '{"items": [{"desc": "팀 문화에 적응하며 함께 지켜봐요.", "plan": "연습을 함께 지켜보며 팀 문화에 적응해요", "week": 1, "title": "참관 + 적응", "leader_note": "", "template_code": ""}, {"desc": "팀 문화에 적응하며 함께 지켜봐요.", "plan": "연습을 함께 지켜보며 팀 문화에 적응해요", "week": 2, "title": "참관 + 적응", "leader_note": "", "template_code": "5"}, {"desc": "축도·봉헌송 연습 시간에 연주로 참여해요.", "plan": "", "week": 3, "title": "부담 적은 투입", "leader_note": "", "template_code": ""}, {"desc": "지정곡 1곡을 맡아 연습 시간에 함께해요.", "plan": "", "week": 4, "title": "실전 연주", "leader_note": "", "template_code": "6"}, {"desc": "리더십과 커피챗으로 5주를 함께 돌아봐요.", "plan": "", "week": 5, "title": "전환 면접", "leader_note": "", "template_code": ""}], "weeks": 5, "fields": [{"key": "sat_attended", "kind": "check", "label": "토 연습"}, {"key": "sun_attended", "kind": "check", "label": "주일 9시 참관"}, {"key": "leader_id", "kind": "person", "label": "나눔 리더"}, {"key": "note", "hint": "나눔 후 3줄로 남겨 주세요", "kind": "memo", "label": "주간 기록"}], "remind": true, "week_start": "practice", "service_row": {"sub": "예배 후 리더십과 나눔", "title": "오전 9시 세팅 참관"}}', NULL);


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: posting_questions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('c42be0d0-398e-4677-b41a-fa2c40043f47', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 10, 'agree', '연습 후 팀모임에 성실히 참여하겠습니다', '팀모임은 모든 팀원의 필수 모임이에요. 못 오면 미리 사유와 함께 알려 주세요', '[]', true, NULL, 'q_practice', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('8a08cd95-d3b1-4d4e-a06f-7535e20b4a0e', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 20, 'agree', '주일 예배에 함께 참여할 수 있어요', NULL, '[]', true, NULL, 'q_sunday', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('22be9849-d827-4da1-829d-dc9f8c4fbef0', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 30, 'agree', '소그룹에 소속되어 있고, 활동 중에도 계속 참여하겠습니다', '배정된 소그룹에 꾸준히 참여해 주세요', '[]', true, NULL, 'q_group', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('2d328580-0e82-4eac-83ba-d7aa2ae9a6ee', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 40, 'number', '기수', NULL, '[]', true, NULL, 'cohort', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('02268d61-ed1b-468b-9374-db640d37427d', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 50, 'date', '생년월일', NULL, '[]', true, NULL, 'birth_date', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('5addeb3c-3a20-44f5-a6e1-8c097d3aef1f', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 60, 'short', '소속 소그룹', NULL, '[]', true, NULL, 'small_group', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('f5870f99-b64a-44a7-99fc-01db36cb56bf', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 70, 'one', '성별', NULL, '[{"t": "남", "v": "m"}, {"t": "여", "v": "f"}]', true, NULL, 'gender', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('c7330940-50d1-417c-9737-d721e5b0dd0f', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 80, 'long', '지원 동기', '면접에서 함께 나눌 이야기예요. 짧아도 괜찮아요.', '[]', false, NULL, 'motivation', NULL, '2026-12-04 07:52:55.334195+00');
INSERT INTO public.posting_questions (id, posting_id, sort_order, kind, label, help, options, required, positions, field, hidden_at, created_at) VALUES ('bf0230ee-2f85-4c90-8443-0e226364f0f9', '6bbb2a10-657f-4e59-8efa-6f2cf5694b8b', 90, 'long', '찬양팀을 통해 이루고 싶은 것', '짧아도 괜찮아요.', '[]', false, NULL, 'goal', NULL, '2026-12-04 07:52:55.334195+00');


--
-- PostgreSQL database dump complete
--
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Data for Name: stage_eval_items; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'rhythm', '실기', '박자·리듬 유지력', 1, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'chords', '실기', '코드 진행 이행', 2, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'listening', '실기', '합주 시 타 파트 청취', 3, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'recovery', '실기', '실수 회복력', 4, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'sincerity', '신앙·인성', '지원 동기의 진정성', 5, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'belonging', '신앙·인성', '공동체 소속감', 6, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'feedback', '신앙·인성', '피드백 수용 태도', 7, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'serving', '신앙·인성', '섬김에 대한 이해', 8, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'saturday', '헌신 가능성', '연습 참석 가능성', 9, NULL);
INSERT INTO public.stage_eval_items (stage_id, code, area, label, sort_order, hidden_at) VALUES ('d6b0356c-780b-4c26-b6fe-fe24dc102daf', 'practice', '헌신 가능성', '주중 개인 연습 가능 여부', 10, NULL);


--
-- PostgreSQL database dump complete
--

-- 서약서는 빈칸 안내가 있는 처음 버전만 (설치 뒤 관리 화면에서 우리 팀 문구로 새 버전을 만들어요)
DELETE FROM public.pledge_versions WHERE id <> 1;
UPDATE public.pledge_versions SET is_active = true WHERE id = 1;

-- 새 설치는 설정의 '고급 설정'을 접은 채로 시작해요 (리더가 펼치면 기기마다 기억)
UPDATE public.team_settings SET features = features || '{"settings.simple": true}'::jsonb WHERE id = 1;

-- 처음 값을 넣으면서 남은 기록은 비워요 (새 팀은 빈 기록에서 시작)
TRUNCATE public.audit_log, public.live_changes;

-- ---------------------------------------------------------------------
-- 권한: 한 번 비우고 migration이 남긴 그대로 다시 줘요 (Supabase가 새 표 · 함수에 자동으로 준 권한 중 일부러 뺀 것이 있어요)
-- ---------------------------------------------------------------------
DO $acl$
DECLARE r record;
BEGIN
  FOR r IN SELECT format('%I.%I', n.nspname, c.relname) AS o, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'm', 'S', 'p') LOOP
    EXECUTE format('REVOKE ALL ON %s %s FROM PUBLIC, anon, authenticated, service_role', CASE WHEN r.relkind = 'S' THEN 'SEQUENCE' ELSE 'TABLE' END, r.o);
  END LOOP;
  FOR r IN SELECT p.oid::regprocedure AS o FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated, service_role', r.o);   -- PUBLIC은 Postgres 기본(실행 가능) 그대로 — 뺀 함수는 아래 REVOKE … FROM PUBLIC이 다시 빼요
  END LOOP;
END $acl$;
REVOKE ALL ON FUNCTION public._settings_put(p_tbl text, p_pk text[], p_rows jsonb, p_missing text) FROM PUBLIC;
GRANT ALL ON FUNCTION public._settings_put(p_tbl text, p_pk text[], p_rows jsonb, p_missing text) TO service_role;
GRANT ALL ON FUNCTION public.activity_days_clear() TO anon;
GRANT ALL ON FUNCTION public.activity_days_clear() TO authenticated;
GRANT ALL ON FUNCTION public.activity_days_clear() TO service_role;
GRANT ALL ON FUNCTION public.activity_types_drop_answers() TO anon;
GRANT ALL ON FUNCTION public.activity_types_drop_answers() TO authenticated;
GRANT ALL ON FUNCTION public.activity_types_drop_answers() TO service_role;
GRANT ALL ON FUNCTION public.activity_types_keep() TO anon;
GRANT ALL ON FUNCTION public.activity_types_keep() TO authenticated;
GRANT ALL ON FUNCTION public.activity_types_keep() TO service_role;
REVOKE ALL ON FUNCTION public.add_medley_original(p_medley bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_medley_original(p_medley bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) TO authenticated;
GRANT ALL ON FUNCTION public.add_medley_original(p_medley bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) TO service_role;
REVOKE ALL ON FUNCTION public.add_original_sheet(p_song bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_original_sheet(p_song bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) TO authenticated;
GRANT ALL ON FUNCTION public.add_original_sheet(p_song bigint, p_key text, p_name text, p_path text, p_pages integer, p_size integer, p_thumb text) TO service_role;
REVOKE ALL ON FUNCTION public.add_song(p_title text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_song(p_title text) TO authenticated;
GRANT ALL ON FUNCTION public.add_song(p_title text) TO service_role;
REVOKE ALL ON FUNCTION public.add_song_sheet(p_service uuid, p_song bigint, p_medley bigint, p_name text, p_key text, p_path text, p_pages integer, p_size integer, p_thumb text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_song_sheet(p_service uuid, p_song bigint, p_medley bigint, p_name text, p_key text, p_path text, p_pages integer, p_size integer, p_thumb text) TO authenticated;
GRANT ALL ON FUNCTION public.add_song_sheet(p_service uuid, p_song bigint, p_medley bigint, p_name text, p_key text, p_path text, p_pages integer, p_size integer, p_thumb text) TO service_role;
REVOKE ALL ON FUNCTION public.advance_application(p_id uuid, p_to text, p_reason text, p_interview_at timestamp with time zone, p_interview_place text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.advance_application(p_id uuid, p_to text, p_reason text, p_interview_at timestamp with time zone, p_interview_place text) TO authenticated;
GRANT ALL ON FUNCTION public.advance_application(p_id uuid, p_to text, p_reason text, p_interview_at timestamp with time zone, p_interview_place text) TO service_role;
GRANT ALL ON FUNCTION public.applications_before_insert() TO anon;
GRANT ALL ON FUNCTION public.applications_before_insert() TO authenticated;
GRANT ALL ON FUNCTION public.applications_before_insert() TO service_role;
GRANT ALL ON FUNCTION public.applications_follow_stage() TO anon;
GRANT ALL ON FUNCTION public.applications_follow_stage() TO authenticated;
GRANT ALL ON FUNCTION public.applications_follow_stage() TO service_role;
GRANT ALL ON FUNCTION public.applications_guard_stage() TO anon;
GRANT ALL ON FUNCTION public.applications_guard_stage() TO authenticated;
GRANT ALL ON FUNCTION public.applications_guard_stage() TO service_role;
GRANT ALL ON FUNCTION public.applications_lock_pledge() TO anon;
GRANT ALL ON FUNCTION public.applications_lock_pledge() TO authenticated;
GRANT ALL ON FUNCTION public.applications_lock_pledge() TO service_role;
GRANT ALL ON FUNCTION public.applied_bpm_fill() TO anon;
GRANT ALL ON FUNCTION public.applied_bpm_fill() TO authenticated;
GRANT ALL ON FUNCTION public.applied_bpm_fill() TO service_role;
GRANT ALL ON FUNCTION public.applied_meta_touch() TO anon;
GRANT ALL ON FUNCTION public.applied_meta_touch() TO authenticated;
GRANT ALL ON FUNCTION public.applied_meta_touch() TO service_role;
GRANT ALL ON FUNCTION public.assignments_validate() TO anon;
GRANT ALL ON FUNCTION public.assignments_validate() TO authenticated;
GRANT ALL ON FUNCTION public.assignments_validate() TO service_role;
GRANT ALL ON FUNCTION public.attendance_activity_guard() TO anon;
GRANT ALL ON FUNCTION public.attendance_activity_guard() TO authenticated;
GRANT ALL ON FUNCTION public.attendance_activity_guard() TO service_role;
GRANT ALL ON FUNCTION public.attendance_practice_guard() TO anon;
GRANT ALL ON FUNCTION public.attendance_practice_guard() TO authenticated;
GRANT ALL ON FUNCTION public.attendance_practice_guard() TO service_role;
GRANT ALL ON FUNCTION public.attendance_self_report_clear() TO anon;
GRANT ALL ON FUNCTION public.attendance_self_report_clear() TO authenticated;
GRANT ALL ON FUNCTION public.attendance_self_report_clear() TO service_role;
GRANT ALL ON FUNCTION public.attendance_validate() TO anon;
GRANT ALL ON FUNCTION public.attendance_validate() TO authenticated;
GRANT ALL ON FUNCTION public.attendance_validate() TO service_role;
GRANT ALL ON FUNCTION public.audit_forget_application() TO anon;
GRANT ALL ON FUNCTION public.audit_forget_application() TO authenticated;
GRANT ALL ON FUNCTION public.audit_forget_application() TO service_role;
GRANT ALL ON FUNCTION public.audit_forget_member() TO anon;
GRANT ALL ON FUNCTION public.audit_forget_member() TO authenticated;
GRANT ALL ON FUNCTION public.audit_forget_member() TO service_role;
REVOKE ALL ON FUNCTION public.audit_mine_last() FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_mine_last() TO authenticated;
GRANT ALL ON FUNCTION public.audit_mine_last() TO service_role;
REVOKE ALL ON FUNCTION public.audit_mine_since(p_after bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_mine_since(p_after bigint) TO authenticated;
GRANT ALL ON FUNCTION public.audit_mine_since(p_after bigint) TO service_role;
GRANT ALL ON FUNCTION public.audit_row() TO anon;
GRANT ALL ON FUNCTION public.audit_row() TO authenticated;
GRANT ALL ON FUNCTION public.audit_row() TO service_role;
REVOKE ALL ON FUNCTION public.audit_undo_ok(p_tbl text, p_op text, p_changed text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_undo_ok(p_tbl text, p_op text, p_changed text[]) TO authenticated;
GRANT ALL ON FUNCTION public.audit_undo_ok(p_tbl text, p_op text, p_changed text[]) TO service_role;
GRANT ALL ON FUNCTION public.availability_kind_guard() TO anon;
GRANT ALL ON FUNCTION public.availability_kind_guard() TO authenticated;
GRANT ALL ON FUNCTION public.availability_kind_guard() TO service_role;
GRANT ALL ON FUNCTION public.availability_month(d date, k text) TO anon;
GRANT ALL ON FUNCTION public.availability_month(d date, k text) TO authenticated;
GRANT ALL ON FUNCTION public.availability_month(d date, k text) TO service_role;
REVOKE ALL ON FUNCTION public.backup_add_custom(p_title text, p_key text, p_code text, p_images text[], p_topic integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_add_custom(p_title text, p_key text, p_code text, p_images text[], p_topic integer) TO authenticated;
GRANT ALL ON FUNCTION public.backup_add_custom(p_title text, p_key text, p_code text, p_images text[], p_topic integer) TO service_role;
REVOKE ALL ON FUNCTION public.backup_book_save(p_label text, p_path text, p_pages integer, p_size integer, p_topics jsonb, p_songs jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_book_save(p_label text, p_path text, p_pages integer, p_size integer, p_topics jsonb, p_songs jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.backup_book_save(p_label text, p_path text, p_pages integer, p_size integer, p_topics jsonb, p_songs jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.backup_code_used(p_code text, p_except bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_code_used(p_code text, p_except bigint) TO service_role;
REVOKE ALL ON FUNCTION public.backup_confirm() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_confirm() TO authenticated;
GRANT ALL ON FUNCTION public.backup_confirm() TO service_role;
REVOKE ALL ON FUNCTION public.backup_confirmed() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_confirmed() TO authenticated;
GRANT ALL ON FUNCTION public.backup_confirmed() TO service_role;
REVOKE ALL ON FUNCTION public.backup_counts() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_counts() TO service_role;
REVOKE ALL ON FUNCTION public.backup_counts_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_counts_admin() TO authenticated;
GRANT ALL ON FUNCTION public.backup_counts_admin() TO service_role;
REVOKE ALL ON FUNCTION public.backup_ctx_service() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_ctx_service() TO authenticated;
GRANT ALL ON FUNCTION public.backup_ctx_service() TO service_role;
REVOKE ALL ON FUNCTION public.backup_delete_custom(p_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_delete_custom(p_id bigint) TO authenticated;
GRANT ALL ON FUNCTION public.backup_delete_custom(p_id bigint) TO service_role;
REVOKE ALL ON FUNCTION public.backup_edit_custom(p_id bigint, p_title text, p_key text, p_topic integer, p_code text, p_images text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_edit_custom(p_id bigint, p_title text, p_key text, p_topic integer, p_code text, p_images text[]) TO authenticated;
GRANT ALL ON FUNCTION public.backup_edit_custom(p_id bigint, p_title text, p_key text, p_topic integer, p_code text, p_images text[]) TO service_role;
REVOKE ALL ON FUNCTION public.backup_service_pick() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_service_pick() TO authenticated;
GRANT ALL ON FUNCTION public.backup_service_pick() TO service_role;
REVOKE ALL ON FUNCTION public.backup_state_live() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_state_live() TO authenticated;
GRANT ALL ON FUNCTION public.backup_state_live() TO service_role;
REVOKE ALL ON FUNCTION public.backup_status() FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_status() TO authenticated;
GRANT ALL ON FUNCTION public.backup_status() TO service_role;
REVOKE ALL ON FUNCTION public.backup_update(p jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.backup_update(p jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.backup_update(p jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.can_add_song() FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_add_song() TO authenticated;
GRANT ALL ON FUNCTION public.can_add_song() TO service_role;
REVOKE ALL ON FUNCTION public.can_control_metro(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_control_metro(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_control_metro(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.can_cue(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_cue(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_cue(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.can_edit_conti(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_edit_conti(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_edit_conti(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.can_edit_sheets(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_edit_sheets(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_edit_sheets(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.can_ink_sheets(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_ink_sheets(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_ink_sheets(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.can_lead_backup() FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_lead_backup() TO authenticated;
GRANT ALL ON FUNCTION public.can_lead_backup() TO service_role;
REVOKE ALL ON FUNCTION public.can_upload_object(p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_upload_object(p_name text) TO authenticated;
GRANT ALL ON FUNCTION public.can_upload_object(p_name text) TO service_role;
REVOKE ALL ON FUNCTION public.can_upload_sheet() FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_upload_sheet() TO authenticated;
GRANT ALL ON FUNCTION public.can_upload_sheet() TO service_role;
REVOKE ALL ON FUNCTION public.cancel_application(p_phone text, p_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_application(p_phone text, p_code text) TO anon;
GRANT ALL ON FUNCTION public.cancel_application(p_phone text, p_code text) TO authenticated;
GRANT ALL ON FUNCTION public.cancel_application(p_phone text, p_code text) TO service_role;
REVOKE ALL ON FUNCTION public.cancel_meeting_absence(p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_meeting_absence(p_date date) TO authenticated;
GRANT ALL ON FUNCTION public.cancel_meeting_absence(p_date date) TO service_role;
REVOKE ALL ON FUNCTION public.claim_notify(p_key text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.claim_notify(p_key text) TO service_role;
REVOKE ALL ON FUNCTION public.close_poll(p_poll bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.close_poll(p_poll bigint) TO authenticated;
GRANT ALL ON FUNCTION public.close_poll(p_poll bigint) TO service_role;
REVOKE ALL ON FUNCTION public.communion_on(p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.communion_on(p_date date) TO authenticated;
GRANT ALL ON FUNCTION public.communion_on(p_date date) TO service_role;
REVOKE ALL ON FUNCTION public.conti_deadline(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.conti_deadline(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.conti_deadline(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.conti_one(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.conti_one(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.conti_one(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.conti_share_links(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.conti_share_links(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.conti_share_links(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.conti_target(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.conti_target(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.conti_target(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.conti_week(p_from date, p_to date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.conti_week(p_from date, p_to date) TO authenticated;
GRANT ALL ON FUNCTION public.conti_week(p_from date, p_to date) TO service_role;
REVOKE ALL ON FUNCTION public.convert_plus_song(p_song bigint, p_parts jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.convert_plus_song(p_song bigint, p_parts jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.convert_plus_song(p_song bigint, p_parts jsonb) TO service_role;
GRANT ALL ON FUNCTION public.cue_ink_cleanup() TO anon;
GRANT ALL ON FUNCTION public.cue_ink_cleanup() TO authenticated;
GRANT ALL ON FUNCTION public.cue_ink_cleanup() TO service_role;
GRANT ALL ON FUNCTION public.cue_sheets_touch() TO anon;
GRANT ALL ON FUNCTION public.cue_sheets_touch() TO authenticated;
GRANT ALL ON FUNCTION public.cue_sheets_touch() TO service_role;
REVOKE ALL ON FUNCTION public.decide_practice(p_date date, p_decision text, p_sun_start time without time zone, p_sun_end time without time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.decide_practice(p_date date, p_decision text, p_sun_start time without time zone, p_sun_end time without time zone) TO authenticated;
GRANT ALL ON FUNCTION public.decide_practice(p_date date, p_decision text, p_sun_start time without time zone, p_sun_end time without time zone) TO service_role;
REVOKE ALL ON FUNCTION public.delete_medley(p_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_medley(p_id bigint) TO authenticated;
GRANT ALL ON FUNCTION public.delete_medley(p_id bigint) TO service_role;
REVOKE ALL ON FUNCTION public.delete_sheet(p_id bigint, p_service uuid, p_dry boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_sheet(p_id bigint, p_service uuid, p_dry boolean) TO authenticated;
GRANT ALL ON FUNCTION public.delete_sheet(p_id bigint, p_service uuid, p_dry boolean) TO service_role;
REVOKE ALL ON FUNCTION public.demo_set_stage(p_id uuid, p_stage text, p_reason text, p_interview_at timestamp with time zone, p_place text, p_changed_at timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.demo_set_stage(p_id uuid, p_stage text, p_reason text, p_interview_at timestamp with time zone, p_place text, p_changed_at timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.edit_sheet(p_id bigint, p_name text, p_delete boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.edit_sheet(p_id bigint, p_name text, p_delete boolean) TO authenticated;
GRANT ALL ON FUNCTION public.edit_sheet(p_id bigint, p_name text, p_delete boolean) TO service_role;
GRANT ALL ON FUNCTION public.exit_reasons_ok(j jsonb) TO anon;
GRANT ALL ON FUNCTION public.exit_reasons_ok(j jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.exit_reasons_ok(j jsonb) TO service_role;
GRANT ALL ON FUNCTION public.flow_default_ok(p text[]) TO anon;
GRANT ALL ON FUNCTION public.flow_default_ok(p text[]) TO authenticated;
GRANT ALL ON FUNCTION public.flow_default_ok(p text[]) TO service_role;
GRANT ALL ON FUNCTION public.flow_ok(p text[]) TO anon;
GRANT ALL ON FUNCTION public.flow_ok(p text[]) TO authenticated;
GRANT ALL ON FUNCTION public.flow_ok(p text[]) TO service_role;
GRANT ALL ON FUNCTION public.forecast_heirs_limit() TO anon;
GRANT ALL ON FUNCTION public.forecast_heirs_limit() TO authenticated;
GRANT ALL ON FUNCTION public.forecast_heirs_limit() TO service_role;
GRANT ALL ON FUNCTION public.guests_validate() TO anon;
GRANT ALL ON FUNCTION public.guests_validate() TO authenticated;
GRANT ALL ON FUNCTION public.guests_validate() TO service_role;
REVOKE ALL ON FUNCTION public.has_communion(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_communion(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.has_communion(p_service uuid) TO service_role;
GRANT ALL ON FUNCTION public.has_entrance(p_service uuid) TO anon;
GRANT ALL ON FUNCTION public.has_entrance(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.has_entrance(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.has_part(p_part text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_part(p_part text) TO authenticated;
GRANT ALL ON FUNCTION public.has_part(p_part text) TO service_role;
REVOKE ALL ON FUNCTION public.history_bundle() FROM PUBLIC;
GRANT ALL ON FUNCTION public.history_bundle() TO authenticated;
GRANT ALL ON FUNCTION public.history_bundle() TO service_role;
REVOKE ALL ON FUNCTION public.import_settings(p jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.import_settings(p jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.import_settings(p jsonb) TO service_role;
GRANT ALL ON FUNCTION public.ink_extra_cleanup() TO anon;
GRANT ALL ON FUNCTION public.ink_extra_cleanup() TO authenticated;
GRANT ALL ON FUNCTION public.ink_extra_cleanup() TO service_role;
REVOKE ALL ON FUNCTION public.ink_put(p_service uuid, p_target text, p_ver text, p_ops jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ink_put(p_service uuid, p_target text, p_ver text, p_ops jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.ink_put(p_service uuid, p_target text, p_ver text, p_ops jsonb) TO service_role;
GRANT ALL ON FUNCTION public.interview_evaluations_validate() TO anon;
GRANT ALL ON FUNCTION public.interview_evaluations_validate() TO authenticated;
GRANT ALL ON FUNCTION public.interview_evaluations_validate() TO service_role;
GRANT ALL ON FUNCTION public.is_active_member() TO anon;
GRANT ALL ON FUNCTION public.is_active_member() TO authenticated;
GRANT ALL ON FUNCTION public.is_active_member() TO service_role;
GRANT ALL ON FUNCTION public.is_admin() TO anon;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;
GRANT ALL ON FUNCTION public.is_admin() TO service_role;
REVOKE ALL ON FUNCTION public.is_band_member() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_band_member() TO authenticated;
GRANT ALL ON FUNCTION public.is_band_member() TO service_role;
REVOKE ALL ON FUNCTION public.is_band_of(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_band_of(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_band_of(p_service uuid) TO service_role;
GRANT ALL ON FUNCTION public.is_member() TO anon;
GRANT ALL ON FUNCTION public.is_member() TO authenticated;
GRANT ALL ON FUNCTION public.is_member() TO service_role;
GRANT ALL ON FUNCTION public.is_month_open(d date) TO anon;
GRANT ALL ON FUNCTION public.is_month_open(d date) TO authenticated;
GRANT ALL ON FUNCTION public.is_month_open(d date) TO service_role;
GRANT ALL ON FUNCTION public.is_month_open_for(d date, k text) TO anon;
GRANT ALL ON FUNCTION public.is_month_open_for(d date, k text) TO authenticated;
GRANT ALL ON FUNCTION public.is_month_open_for(d date, k text) TO service_role;
GRANT ALL ON FUNCTION public.is_owner() TO authenticated;
GRANT ALL ON FUNCTION public.is_owner() TO service_role;
GRANT ALL ON FUNCTION public.is_week_row(d date) TO anon;
GRANT ALL ON FUNCTION public.is_week_row(d date) TO authenticated;
GRANT ALL ON FUNCTION public.is_week_row(d date) TO service_role;
GRANT ALL ON FUNCTION public.is_worship_day(d date) TO anon;
GRANT ALL ON FUNCTION public.is_worship_day(d date) TO authenticated;
GRANT ALL ON FUNCTION public.is_worship_day(d date) TO service_role;
REVOKE ALL ON FUNCTION public.is_worship_service(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_worship_service(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_worship_service(p_service uuid) TO service_role;
GRANT ALL ON FUNCTION public.jnull(v jsonb) TO anon;
GRANT ALL ON FUNCTION public.jnull(v jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.jnull(v jsonb) TO service_role;
GRANT ALL ON FUNCTION public.kst_today() TO anon;
GRANT ALL ON FUNCTION public.kst_today() TO authenticated;
GRANT ALL ON FUNCTION public.kst_today() TO service_role;
REVOKE ALL ON FUNCTION public.lineup_cutover() FROM PUBLIC;
GRANT ALL ON FUNCTION public.lineup_cutover() TO authenticated;
GRANT ALL ON FUNCTION public.lineup_cutover() TO service_role;
REVOKE ALL ON FUNCTION public.lineup_rows() FROM PUBLIC;
GRANT ALL ON FUNCTION public.lineup_rows() TO authenticated;
GRANT ALL ON FUNCTION public.lineup_rows() TO service_role;
REVOKE ALL ON FUNCTION public.link_lineup_history() FROM PUBLIC;
GRANT ALL ON FUNCTION public.link_lineup_history() TO authenticated;
GRANT ALL ON FUNCTION public.link_lineup_history() TO service_role;
GRANT ALL ON FUNCTION public.live_member_table(t text) TO anon;
GRANT ALL ON FUNCTION public.live_member_table(t text) TO authenticated;
GRANT ALL ON FUNCTION public.live_member_table(t text) TO service_role;
REVOKE ALL ON FUNCTION public.live_touch() FROM PUBLIC;
GRANT ALL ON FUNCTION public.live_touch() TO service_role;
REVOKE ALL ON FUNCTION public.mark_notifications_read(p_ids bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.mark_notifications_read(p_ids bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.mark_notifications_read(p_ids bigint[]) TO service_role;
REVOKE ALL ON FUNCTION public.medley_list() FROM PUBLIC;
GRANT ALL ON FUNCTION public.medley_list() TO authenticated;
GRANT ALL ON FUNCTION public.medley_list() TO service_role;
REVOKE ALL ON FUNCTION public.medley_sheets(p_ids bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.medley_sheets(p_ids bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.medley_sheets(p_ids bigint[]) TO service_role;
GRANT ALL ON FUNCTION public.medleys_norm() TO anon;
GRANT ALL ON FUNCTION public.medleys_norm() TO authenticated;
GRANT ALL ON FUNCTION public.medleys_norm() TO service_role;
GRANT ALL ON FUNCTION public.meeting_report_until(p_date date) TO anon;
GRANT ALL ON FUNCTION public.meeting_report_until(p_date date) TO authenticated;
GRANT ALL ON FUNCTION public.meeting_report_until(p_date date) TO service_role;
GRANT ALL ON FUNCTION public.members_copy_gender() TO anon;
GRANT ALL ON FUNCTION public.members_copy_gender() TO authenticated;
GRANT ALL ON FUNCTION public.members_copy_gender() TO service_role;
GRANT ALL ON FUNCTION public.members_guard_update() TO anon;
GRANT ALL ON FUNCTION public.members_guard_update() TO authenticated;
GRANT ALL ON FUNCTION public.members_guard_update() TO service_role;
GRANT ALL ON FUNCTION public.members_link_history() TO anon;
GRANT ALL ON FUNCTION public.members_link_history() TO authenticated;
GRANT ALL ON FUNCTION public.members_link_history() TO service_role;
GRANT ALL ON FUNCTION public.members_observer_guard() TO anon;
GRANT ALL ON FUNCTION public.members_observer_guard() TO authenticated;
GRANT ALL ON FUNCTION public.members_observer_guard() TO service_role;
GRANT ALL ON FUNCTION public.members_title_until_reset() TO anon;
GRANT ALL ON FUNCTION public.members_title_until_reset() TO authenticated;
GRANT ALL ON FUNCTION public.members_title_until_reset() TO service_role;
GRANT ALL ON FUNCTION public.meter_ok(p text) TO anon;
GRANT ALL ON FUNCTION public.meter_ok(p text) TO authenticated;
GRANT ALL ON FUNCTION public.meter_ok(p text) TO service_role;
REVOKE ALL ON FUNCTION public.metro_now() FROM PUBLIC;
GRANT ALL ON FUNCTION public.metro_now() TO authenticated;
GRANT ALL ON FUNCTION public.metro_now() TO service_role;
REVOKE ALL ON FUNCTION public.metro_set(p_service uuid, p jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.metro_set(p_service uuid, p jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.metro_set(p_service uuid, p jsonb) TO service_role;
GRANT ALL ON FUNCTION public.ministry_poll_open_for_me(p_ministry uuid) TO authenticated;
GRANT ALL ON FUNCTION public.ministry_poll_open_for_me(p_ministry uuid) TO service_role;
GRANT ALL ON FUNCTION public.ministry_service_open(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.ministry_service_open(p_service uuid) TO service_role;
GRANT ALL ON FUNCTION public.ministry_targeted(p_ministry uuid) TO authenticated;
GRANT ALL ON FUNCTION public.ministry_targeted(p_ministry uuid) TO service_role;
REVOKE ALL ON FUNCTION public.move_eval_stage(p_id uuid, p_stage_id uuid, p_at timestamp with time zone, p_place text, p_result text, p_condition text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.move_eval_stage(p_id uuid, p_stage_id uuid, p_at timestamp with time zone, p_place text, p_result text, p_condition text) TO authenticated;
GRANT ALL ON FUNCTION public.move_eval_stage(p_id uuid, p_stage_id uuid, p_at timestamp with time zone, p_place text, p_result text, p_condition text) TO service_role;
REVOKE ALL ON FUNCTION public.my_parts() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_parts() TO authenticated;
GRANT ALL ON FUNCTION public.my_parts() TO service_role;
REVOKE ALL ON FUNCTION public.my_trainee_plan() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_trainee_plan() TO authenticated;
GRANT ALL ON FUNCTION public.my_trainee_plan() TO service_role;
REVOKE ALL ON FUNCTION public.my_trainee_postpones() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_trainee_postpones() TO authenticated;
GRANT ALL ON FUNCTION public.my_trainee_postpones() TO service_role;
GRANT ALL ON FUNCTION public.occ_map_ok(j jsonb) TO anon;
GRANT ALL ON FUNCTION public.occ_map_ok(j jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.occ_map_ok(j jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.occasions_of(p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.occasions_of(p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.occasions_of(p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.occasions_on(p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.occasions_on(p_date date) TO authenticated;
GRANT ALL ON FUNCTION public.occasions_on(p_date date) TO service_role;
REVOKE ALL ON FUNCTION public.ops_secret_list() FROM PUBLIC;
GRANT ALL ON FUNCTION public.ops_secret_list() TO authenticated;
GRANT ALL ON FUNCTION public.ops_secret_list() TO service_role;
REVOKE ALL ON FUNCTION public.ops_secret_set(p_name text, p_value text, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ops_secret_set(p_name text, p_value text, p_note text) TO authenticated;
GRANT ALL ON FUNCTION public.ops_secret_set(p_name text, p_value text, p_note text) TO service_role;
GRANT ALL ON FUNCTION public.part_sheets_cleanup() TO anon;
GRANT ALL ON FUNCTION public.part_sheets_cleanup() TO authenticated;
GRANT ALL ON FUNCTION public.part_sheets_cleanup() TO service_role;
GRANT ALL ON FUNCTION public.part_sheets_fill() TO anon;
GRANT ALL ON FUNCTION public.part_sheets_fill() TO authenticated;
GRANT ALL ON FUNCTION public.part_sheets_fill() TO service_role;
GRANT ALL ON FUNCTION public.paths_ok(p_paths text[], p_prefix text) TO anon;
GRANT ALL ON FUNCTION public.paths_ok(p_paths text[], p_prefix text) TO authenticated;
GRANT ALL ON FUNCTION public.paths_ok(p_paths text[], p_prefix text) TO service_role;
REVOKE ALL ON FUNCTION public.pledge_new(p_body text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.pledge_new(p_body text) TO authenticated;
GRANT ALL ON FUNCTION public.pledge_new(p_body text) TO service_role;
GRANT ALL ON FUNCTION public.pledge_talks_author() TO anon;
GRANT ALL ON FUNCTION public.pledge_talks_author() TO authenticated;
GRANT ALL ON FUNCTION public.pledge_talks_author() TO service_role;
GRANT ALL ON FUNCTION public.pledges_guard() TO anon;
GRANT ALL ON FUNCTION public.pledges_guard() TO authenticated;
GRANT ALL ON FUNCTION public.pledges_guard() TO service_role;
REVOKE ALL ON FUNCTION public.plus_song_candidates() FROM PUBLIC;
GRANT ALL ON FUNCTION public.plus_song_candidates() TO authenticated;
GRANT ALL ON FUNCTION public.plus_song_candidates() TO service_role;
GRANT ALL ON TABLE public.polls TO anon;
GRANT ALL ON TABLE public.polls TO authenticated;
GRANT ALL ON TABLE public.polls TO service_role;
GRANT ALL ON FUNCTION public.poll_ends_at(p public.polls) TO anon;
GRANT ALL ON FUNCTION public.poll_ends_at(p public.polls) TO authenticated;
GRANT ALL ON FUNCTION public.poll_ends_at(p public.polls) TO service_role;
REVOKE ALL ON FUNCTION public.poll_targeted(p_notification bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.poll_targeted(p_notification bigint) TO authenticated;
GRANT ALL ON FUNCTION public.poll_targeted(p_notification bigint) TO service_role;
REVOKE ALL ON FUNCTION public.poll_view(p_poll bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.poll_view(p_poll bigint) TO authenticated;
GRANT ALL ON FUNCTION public.poll_view(p_poll bigint) TO service_role;
REVOKE ALL ON FUNCTION public.poll_views(p_ids bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.poll_views(p_ids bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.poll_views(p_ids bigint[]) TO service_role;
GRANT ALL ON FUNCTION public.postings_sync_recruiting() TO anon;
GRANT ALL ON FUNCTION public.postings_sync_recruiting() TO authenticated;
GRANT ALL ON FUNCTION public.postings_sync_recruiting() TO service_role;
GRANT ALL ON FUNCTION public.practice_answer_open(p_practice uuid) TO authenticated;
GRANT ALL ON FUNCTION public.practice_answer_open(p_practice uuid) TO service_role;
GRANT ALL ON FUNCTION public.practice_attendance_validate() TO anon;
GRANT ALL ON FUNCTION public.practice_attendance_validate() TO authenticated;
GRANT ALL ON FUNCTION public.practice_attendance_validate() TO service_role;
REVOKE ALL ON FUNCTION public.practice_vote_board(p_dates date[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.practice_vote_board(p_dates date[]) TO authenticated;
GRANT ALL ON FUNCTION public.practice_vote_board(p_dates date[]) TO service_role;
REVOKE ALL ON FUNCTION public.pray() FROM PUBLIC;
GRANT ALL ON FUNCTION public.pray() TO authenticated;
GRANT ALL ON FUNCTION public.pray() TO service_role;
REVOKE ALL ON FUNCTION public.prayer_rows(p_from date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.prayer_rows(p_from date) TO authenticated;
GRANT ALL ON FUNCTION public.prayer_rows(p_from date) TO service_role;
REVOKE ALL ON FUNCTION public.prayer_share(p_id bigint, p_share boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.prayer_share(p_id bigint, p_share boolean) TO authenticated;
GRANT ALL ON FUNCTION public.prayer_share(p_id bigint, p_share boolean) TO service_role;
REVOKE ALL ON FUNCTION public.prayer_status(p_from date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.prayer_status(p_from date) TO authenticated;
GRANT ALL ON FUNCTION public.prayer_status(p_from date) TO service_role;
GRANT ALL ON FUNCTION public.prayer_week(ts timestamp with time zone) TO anon;
GRANT ALL ON FUNCTION public.prayer_week(ts timestamp with time zone) TO authenticated;
GRANT ALL ON FUNCTION public.prayer_week(ts timestamp with time zone) TO service_role;
GRANT ALL ON FUNCTION public.prayers_before_write() TO anon;
GRANT ALL ON FUNCTION public.prayers_before_write() TO authenticated;
GRANT ALL ON FUNCTION public.prayers_before_write() TO service_role;
GRANT ALL ON FUNCTION public.proc_kinds_occ_gone() TO anon;
GRANT ALL ON FUNCTION public.proc_kinds_occ_gone() TO authenticated;
GRANT ALL ON FUNCTION public.proc_kinds_occ_gone() TO service_role;
REVOKE ALL ON FUNCTION public.proc_list(p_date date, p_communion boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.proc_list(p_date date, p_communion boolean) TO authenticated;
GRANT ALL ON FUNCTION public.proc_list(p_date date, p_communion boolean) TO service_role;
REVOKE ALL ON FUNCTION public.proc_list_occ(p_date date, p_occ text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.proc_list_occ(p_date date, p_occ text[]) TO authenticated;
GRANT ALL ON FUNCTION public.proc_list_occ(p_date date, p_occ text[]) TO service_role;
REVOKE ALL ON FUNCTION public.proc_on(p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.proc_on(p_date date) TO authenticated;
GRANT ALL ON FUNCTION public.proc_on(p_date date) TO service_role;
REVOKE ALL ON FUNCTION public.purge_closed_applications() FROM PUBLIC;
GRANT ALL ON FUNCTION public.purge_closed_applications() TO authenticated;
GRANT ALL ON FUNCTION public.purge_closed_applications() TO service_role;
REVOKE ALL ON FUNCTION public.purgeable_applications() FROM PUBLIC;
GRANT ALL ON FUNCTION public.purgeable_applications() TO authenticated;
GRANT ALL ON FUNCTION public.purgeable_applications() TO service_role;
REVOKE ALL ON FUNCTION public.reason_tag_list() FROM PUBLIC;
GRANT ALL ON FUNCTION public.reason_tag_list() TO authenticated;
GRANT ALL ON FUNCTION public.reason_tag_list() TO service_role;
REVOKE ALL ON FUNCTION public.remove_push_subscription(p_endpoint text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.remove_push_subscription(p_endpoint text) TO authenticated;
GRANT ALL ON FUNCTION public.remove_push_subscription(p_endpoint text) TO service_role;
REVOKE ALL ON FUNCTION public.report_meeting_absence(p_date date, p_tag text, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.report_meeting_absence(p_date date, p_tag text, p_reason text) TO authenticated;
GRANT ALL ON FUNCTION public.report_meeting_absence(p_date date, p_tag text, p_reason text) TO service_role;
REVOKE ALL ON FUNCTION public.reset_team_data() FROM PUBLIC;
GRANT ALL ON FUNCTION public.reset_team_data() TO service_role;
REVOKE ALL ON FUNCTION public.restore_audit(p_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.restore_audit(p_id bigint) TO authenticated;
GRANT ALL ON FUNCTION public.restore_audit(p_id bigint) TO service_role;
GRANT ALL ON FUNCTION public.rule_hits(r jsonb, d date) TO anon;
GRANT ALL ON FUNCTION public.rule_hits(r jsonb, d date) TO authenticated;
GRANT ALL ON FUNCTION public.rule_hits(r jsonb, d date) TO service_role;
GRANT ALL ON FUNCTION public.rule_ok(r jsonb) TO anon;
GRANT ALL ON FUNCTION public.rule_ok(r jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.rule_ok(r jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.save_fields(p_table text, p_key jsonb, p_before jsonb, p_after jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_fields(p_table text, p_key jsonb, p_before jsonb, p_after jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.save_fields(p_table text, p_key jsonb, p_before jsonb, p_after jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.save_medley(p_id bigint, p_data jsonb, p_service uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_medley(p_id bigint, p_data jsonb, p_service uuid) TO authenticated;
GRANT ALL ON FUNCTION public.save_medley(p_id bigint, p_data jsonb, p_service uuid) TO service_role;
REVOKE ALL ON FUNCTION public.save_member(p_id uuid, p_before jsonb, p_after jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_member(p_id uuid, p_before jsonb, p_after jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.save_member(p_id uuid, p_before jsonb, p_after jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text) TO authenticated;
GRANT ALL ON FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text) TO service_role;
REVOKE ALL ON FUNCTION public.save_setlist(p_service uuid, p_data jsonb, p_publish boolean, p_base integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_setlist(p_service uuid, p_data jsonb, p_publish boolean, p_base integer) TO authenticated;
GRANT ALL ON FUNCTION public.save_setlist(p_service uuid, p_data jsonb, p_publish boolean, p_base integer) TO service_role;
REVOKE ALL ON FUNCTION public.save_setlist_sheets(p_service uuid, p_data jsonb, p_base integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_setlist_sheets(p_service uuid, p_data jsonb, p_base integer) TO authenticated;
GRANT ALL ON FUNCTION public.save_setlist_sheets(p_service uuid, p_data jsonb, p_base integer) TO service_role;
REVOKE ALL ON FUNCTION public.save_trainee_week(p_application_id uuid, p_week integer, p_before jsonb, p_after jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_trainee_week(p_application_id uuid, p_week integer, p_before jsonb, p_after jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.save_trainee_week(p_application_id uuid, p_week integer, p_before jsonb, p_after jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.serve_off() FROM PUBLIC;
GRANT ALL ON FUNCTION public.serve_off() TO authenticated;
GRANT ALL ON FUNCTION public.serve_off() TO service_role;
GRANT ALL ON FUNCTION public.service_extras_touch() TO anon;
GRANT ALL ON FUNCTION public.service_extras_touch() TO authenticated;
GRANT ALL ON FUNCTION public.service_extras_touch() TO service_role;
GRANT ALL ON FUNCTION public.services_worship_guard() TO anon;
GRANT ALL ON FUNCTION public.services_worship_guard() TO authenticated;
GRANT ALL ON FUNCTION public.services_worship_guard() TO service_role;
REVOKE ALL ON FUNCTION public.set_bpm(p_service uuid, p_ord integer, p_bpm integer, p_meter text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_bpm(p_service uuid, p_ord integer, p_bpm integer, p_meter text) TO authenticated;
GRANT ALL ON FUNCTION public.set_bpm(p_service uuid, p_ord integer, p_bpm integer, p_meter text) TO service_role;
REVOKE ALL ON FUNCTION public.set_communion(p_service uuid, p_on boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_communion(p_service uuid, p_on boolean) TO authenticated;
GRANT ALL ON FUNCTION public.set_communion(p_service uuid, p_on boolean) TO service_role;
REVOKE ALL ON FUNCTION public.set_conti_meta(p_service uuid, p_deadline timestamp with time zone, p_target integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_conti_meta(p_service uuid, p_deadline timestamp with time zone, p_target integer) TO authenticated;
GRANT ALL ON FUNCTION public.set_conti_meta(p_service uuid, p_deadline timestamp with time zone, p_target integer) TO service_role;
GRANT ALL ON FUNCTION public.set_entrance(p_service uuid, p_on boolean) TO anon;
GRANT ALL ON FUNCTION public.set_entrance(p_service uuid, p_on boolean) TO authenticated;
GRANT ALL ON FUNCTION public.set_entrance(p_service uuid, p_on boolean) TO service_role;
GRANT ALL ON FUNCTION public.set_flow(p_service uuid, p_flow text[]) TO anon;
GRANT ALL ON FUNCTION public.set_flow(p_service uuid, p_flow text[]) TO authenticated;
GRANT ALL ON FUNCTION public.set_flow(p_service uuid, p_flow text[]) TO service_role;
REVOKE ALL ON FUNCTION public.set_item_bpm(p_service uuid, p_target text, p_bpm integer, p_meter text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_item_bpm(p_service uuid, p_target text, p_bpm integer, p_meter text) TO authenticated;
GRANT ALL ON FUNCTION public.set_item_bpm(p_service uuid, p_target text, p_bpm integer, p_meter text) TO service_role;
REVOKE ALL ON FUNCTION public.set_medley_refs(p_id bigint, p_refs jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_medley_refs(p_id bigint, p_refs jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.set_medley_refs(p_id bigint, p_refs jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.set_occasion(p_service uuid, p_code text, p_on boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_occasion(p_service uuid, p_code text, p_on boolean) TO authenticated;
GRANT ALL ON FUNCTION public.set_occasion(p_service uuid, p_code text, p_on boolean) TO service_role;
REVOKE ALL ON FUNCTION public.set_video_playlist(p_playlist text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_video_playlist(p_playlist text) TO anon;
GRANT ALL ON FUNCTION public.set_video_playlist(p_playlist text) TO authenticated;
GRANT ALL ON FUNCTION public.set_video_playlist(p_playlist text) TO service_role;
GRANT ALL ON FUNCTION public.setlists_quiet_past() TO anon;
GRANT ALL ON FUNCTION public.setlists_quiet_past() TO authenticated;
GRANT ALL ON FUNCTION public.setlists_quiet_past() TO service_role;
REVOKE ALL ON FUNCTION public.settings_fresh() FROM PUBLIC;
GRANT ALL ON FUNCTION public.settings_fresh() TO authenticated;
GRANT ALL ON FUNCTION public.settings_fresh() TO service_role;
GRANT ALL ON FUNCTION public.share_broadcast() TO anon;
GRANT ALL ON FUNCTION public.share_broadcast() TO authenticated;
GRANT ALL ON FUNCTION public.share_broadcast() TO service_role;
GRANT ALL ON FUNCTION public.share_links_topic() TO anon;
GRANT ALL ON FUNCTION public.share_links_topic() TO authenticated;
GRANT ALL ON FUNCTION public.share_links_topic() TO service_role;
GRANT ALL ON TABLE public.backup_live TO anon;
GRANT ALL ON TABLE public.backup_live TO authenticated;
GRANT ALL ON TABLE public.backup_live TO service_role;
GRANT ALL ON FUNCTION public.share_live_payload(l public.backup_live) TO anon;
GRANT ALL ON FUNCTION public.share_live_payload(l public.backup_live) TO authenticated;
GRANT ALL ON FUNCTION public.share_live_payload(l public.backup_live) TO service_role;
REVOKE ALL ON FUNCTION public.sheet_fork(p_service uuid, p_ord integer, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sheet_fork(p_service uuid, p_ord integer, p_name text) TO authenticated;
GRANT ALL ON FUNCTION public.sheet_fork(p_service uuid, p_ord integer, p_name text) TO service_role;
REVOKE ALL ON FUNCTION public.sheet_in_service(p_service uuid, p_sheet bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sheet_in_service(p_service uuid, p_sheet bigint) TO authenticated;
GRANT ALL ON FUNCTION public.sheet_in_service(p_service uuid, p_sheet bigint) TO service_role;
REVOKE ALL ON FUNCTION public.sheet_ink_put(p_service uuid, p_sheet bigint, p_ops jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sheet_ink_put(p_service uuid, p_sheet bigint, p_ops jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.sheet_ink_put(p_service uuid, p_sheet bigint, p_ops jsonb) TO service_role;
GRANT ALL ON FUNCTION public.sheet_notes_anorm() TO anon;
GRANT ALL ON FUNCTION public.sheet_notes_anorm() TO authenticated;
GRANT ALL ON FUNCTION public.sheet_notes_anorm() TO service_role;
REVOKE ALL ON FUNCTION public.song_sheets(p_songs bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.song_sheets(p_songs bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.song_sheets(p_songs bigint[]) TO service_role;
GRANT ALL ON FUNCTION public.songs_norm() TO anon;
GRANT ALL ON FUNCTION public.songs_norm() TO authenticated;
GRANT ALL ON FUNCTION public.songs_norm() TO service_role;
REVOKE ALL ON FUNCTION public.start_member_direct(p_application_id uuid, p_user_id uuid, p_main_position text, p_result text, p_condition text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.start_member_direct(p_application_id uuid, p_user_id uuid, p_main_position text, p_result text, p_condition text) TO service_role;
REVOKE ALL ON FUNCTION public.start_rejoin(p_application_id uuid, p_user_id uuid, p_main_position text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.start_rejoin(p_application_id uuid, p_user_id uuid, p_main_position text) TO service_role;
REVOKE ALL ON FUNCTION public.start_trainee(p_application_id uuid, p_user_id uuid, p_main_position text, p_start date, p_result text, p_condition text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.start_trainee(p_application_id uuid, p_user_id uuid, p_main_position text, p_start date, p_result text, p_condition text) TO service_role;
GRANT ALL ON FUNCTION public.team_meetings_clear_on_no() TO anon;
GRANT ALL ON FUNCTION public.team_meetings_clear_on_no() TO authenticated;
GRANT ALL ON FUNCTION public.team_meetings_clear_on_no() TO service_role;
REVOKE ALL ON FUNCTION public.team_roster() FROM PUBLIC;
GRANT ALL ON FUNCTION public.team_roster() TO authenticated;
GRANT ALL ON FUNCTION public.team_roster() TO service_role;
GRANT ALL ON FUNCTION public.team_settings_worship_lock() TO anon;
GRANT ALL ON FUNCTION public.team_settings_worship_lock() TO authenticated;
GRANT ALL ON FUNCTION public.team_settings_worship_lock() TO service_role;
GRANT ALL ON FUNCTION public.text_list_ok(a text[], n integer, len integer) TO anon;
GRANT ALL ON FUNCTION public.text_list_ok(a text[], n integer, len integer) TO authenticated;
GRANT ALL ON FUNCTION public.text_list_ok(a text[], n integer, len integer) TO service_role;
GRANT ALL ON FUNCTION public.touch_updated_at() TO anon;
GRANT ALL ON FUNCTION public.touch_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.touch_updated_at() TO service_role;
GRANT ALL ON FUNCTION public.trainee_postpones_validate() TO anon;
GRANT ALL ON FUNCTION public.trainee_postpones_validate() TO authenticated;
GRANT ALL ON FUNCTION public.trainee_postpones_validate() TO service_role;
GRANT ALL ON FUNCTION public.trainee_weeks_of(p_application_id uuid) TO anon;
GRANT ALL ON FUNCTION public.trainee_weeks_of(p_application_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.trainee_weeks_of(p_application_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.undo_audit(p_ids bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.undo_audit(p_ids bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.undo_audit(p_ids bigint[]) TO service_role;
REVOKE ALL ON FUNCTION public.video_bundle() FROM PUBLIC;
GRANT ALL ON FUNCTION public.video_bundle() TO authenticated;
GRANT ALL ON FUNCTION public.video_bundle() TO service_role;
REVOKE ALL ON FUNCTION public.vote(p_poll bigint, p_options bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.vote(p_poll bigint, p_options bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.vote(p_poll bigint, p_options bigint[]) TO service_role;
GRANT ALL ON FUNCTION public.week_row_guard() TO anon;
GRANT ALL ON FUNCTION public.week_row_guard() TO authenticated;
GRANT ALL ON FUNCTION public.week_row_guard() TO service_role;
GRANT ALL ON FUNCTION public.worship_dow() TO anon;
GRANT ALL ON FUNCTION public.worship_dow() TO authenticated;
GRANT ALL ON FUNCTION public.worship_dow() TO service_role;
GRANT ALL ON TABLE public.activity_days TO authenticated;
GRANT ALL ON TABLE public.activity_days TO service_role;
GRANT ALL ON TABLE public.activity_types TO authenticated;
GRANT ALL ON TABLE public.activity_types TO service_role;
GRANT ALL ON TABLE public.alumni TO anon;
GRANT ALL ON TABLE public.alumni TO authenticated;
GRANT ALL ON TABLE public.alumni TO service_role;
GRANT ALL ON SEQUENCE public.alumni_id_seq TO anon;
GRANT ALL ON SEQUENCE public.alumni_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.alumni_id_seq TO service_role;
GRANT ALL ON TABLE public.applications TO anon;
GRANT ALL ON TABLE public.applications TO authenticated;
GRANT ALL ON TABLE public.applications TO service_role;
GRANT ALL ON TABLE public.applied_meta TO anon;
GRANT ALL ON TABLE public.applied_meta TO authenticated;
GRANT ALL ON TABLE public.applied_meta TO service_role;
GRANT ALL ON TABLE public.applied_songs TO anon;
GRANT ALL ON TABLE public.applied_songs TO authenticated;
GRANT ALL ON TABLE public.applied_songs TO service_role;
GRANT ALL ON SEQUENCE public.applied_songs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.applied_songs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.applied_songs_id_seq TO service_role;
GRANT ALL ON TABLE public.assignments TO anon;
GRANT ALL ON TABLE public.assignments TO authenticated;
GRANT ALL ON TABLE public.assignments TO service_role;
GRANT ALL ON TABLE public.attendance TO anon;
GRANT ALL ON TABLE public.attendance TO authenticated;
GRANT ALL ON TABLE public.attendance TO service_role;
GRANT ALL ON TABLE public.members TO anon;
GRANT ALL ON TABLE public.members TO authenticated;
GRANT ALL ON TABLE public.members TO service_role;
GRANT ALL ON TABLE public.attendance_rates TO anon;
GRANT ALL ON TABLE public.attendance_rates TO authenticated;
GRANT ALL ON TABLE public.attendance_rates TO service_role;
GRANT ALL ON TABLE public.audit_log TO anon;
GRANT ALL ON TABLE public.audit_log TO authenticated;
GRANT ALL ON TABLE public.audit_log TO service_role;
GRANT ALL ON SEQUENCE public.audit_log_id_seq TO anon;
GRANT ALL ON SEQUENCE public.audit_log_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.audit_log_id_seq TO service_role;
GRANT ALL ON TABLE public.availability TO anon;
GRANT ALL ON TABLE public.availability TO authenticated;
GRANT ALL ON TABLE public.availability TO service_role;
GRANT ALL ON TABLE public.availability_months TO anon;
GRANT ALL ON TABLE public.availability_months TO authenticated;
GRANT ALL ON TABLE public.availability_months TO service_role;
GRANT ALL ON TABLE public.availability_notes TO anon;
GRANT ALL ON TABLE public.availability_notes TO authenticated;
GRANT ALL ON TABLE public.availability_notes TO service_role;
GRANT ALL ON TABLE public.availability_summary TO anon;
GRANT ALL ON TABLE public.availability_summary TO authenticated;
GRANT ALL ON TABLE public.availability_summary TO service_role;
GRANT ALL ON TABLE public.backup_books TO anon;
GRANT ALL ON TABLE public.backup_books TO authenticated;
GRANT ALL ON TABLE public.backup_books TO service_role;
GRANT ALL ON SEQUENCE public.backup_books_id_seq TO anon;
GRANT ALL ON SEQUENCE public.backup_books_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.backup_books_id_seq TO service_role;
GRANT ALL ON TABLE public.backup_bpm TO anon;
GRANT ALL ON TABLE public.backup_bpm TO authenticated;
GRANT ALL ON TABLE public.backup_bpm TO service_role;
GRANT ALL ON TABLE public.backup_log TO anon;
GRANT ALL ON TABLE public.backup_log TO authenticated;
GRANT ALL ON TABLE public.backup_log TO service_role;
GRANT ALL ON SEQUENCE public.backup_log_id_seq TO anon;
GRANT ALL ON SEQUENCE public.backup_log_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.backup_log_id_seq TO service_role;
GRANT ALL ON TABLE public.backup_songs TO anon;
GRANT ALL ON TABLE public.backup_songs TO authenticated;
GRANT ALL ON TABLE public.backup_songs TO service_role;
GRANT ALL ON SEQUENCE public.backup_songs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.backup_songs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.backup_songs_id_seq TO service_role;
GRANT ALL ON TABLE public.cue_sheets TO anon;
GRANT ALL ON TABLE public.cue_sheets TO authenticated;
GRANT ALL ON TABLE public.cue_sheets TO service_role;
GRANT ALL ON SEQUENCE public.cue_sheets_id_seq TO anon;
GRANT ALL ON SEQUENCE public.cue_sheets_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.cue_sheets_id_seq TO service_role;
GRANT ALL ON TABLE public.eval_items TO anon;
GRANT ALL ON TABLE public.eval_items TO authenticated;
GRANT ALL ON TABLE public.eval_items TO service_role;
GRANT ALL ON TABLE public.forecast_exits TO anon;
GRANT ALL ON TABLE public.forecast_exits TO authenticated;
GRANT ALL ON TABLE public.forecast_exits TO service_role;
GRANT ALL ON SEQUENCE public.forecast_exits_id_seq TO anon;
GRANT ALL ON SEQUENCE public.forecast_exits_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.forecast_exits_id_seq TO service_role;
GRANT ALL ON TABLE public.forecast_heirs TO anon;
GRANT ALL ON TABLE public.forecast_heirs TO authenticated;
GRANT ALL ON TABLE public.forecast_heirs TO service_role;
GRANT ALL ON TABLE public.guests TO anon;
GRANT ALL ON TABLE public.guests TO authenticated;
GRANT ALL ON TABLE public.guests TO service_role;
GRANT ALL ON TABLE public.ink_extra TO anon;
GRANT ALL ON TABLE public.ink_extra TO authenticated;
GRANT ALL ON TABLE public.ink_extra TO service_role;
GRANT ALL ON SEQUENCE public.ink_extra_id_seq TO anon;
GRANT ALL ON SEQUENCE public.ink_extra_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.ink_extra_id_seq TO service_role;
GRANT ALL ON TABLE public.interview_evaluations TO anon;
GRANT ALL ON TABLE public.interview_evaluations TO authenticated;
GRANT ALL ON TABLE public.interview_evaluations TO service_role;
GRANT ALL ON TABLE public.lineup_history TO anon;
GRANT ALL ON TABLE public.lineup_history TO authenticated;
GRANT ALL ON TABLE public.lineup_history TO service_role;
GRANT ALL ON SEQUENCE public.lineup_history_id_seq TO anon;
GRANT ALL ON SEQUENCE public.lineup_history_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.lineup_history_id_seq TO service_role;
GRANT ALL ON TABLE public.live_changes TO service_role;
GRANT SELECT ON TABLE public.live_changes TO authenticated;
GRANT ALL ON TABLE public.medley_songs TO anon;
GRANT ALL ON TABLE public.medley_songs TO authenticated;
GRANT ALL ON TABLE public.medley_songs TO service_role;
GRANT ALL ON TABLE public.medleys TO anon;
GRANT ALL ON TABLE public.medleys TO authenticated;
GRANT ALL ON TABLE public.medleys TO service_role;
GRANT ALL ON SEQUENCE public.medleys_id_seq TO anon;
GRANT ALL ON SEQUENCE public.medleys_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.medleys_id_seq TO service_role;
GRANT ALL ON TABLE public.member_extra_positions TO anon;
GRANT ALL ON TABLE public.member_extra_positions TO authenticated;
GRANT ALL ON TABLE public.member_extra_positions TO service_role;
GRANT ALL ON TABLE public.member_notes TO anon;
GRANT ALL ON TABLE public.member_notes TO authenticated;
GRANT ALL ON TABLE public.member_notes TO service_role;
GRANT ALL ON TABLE public.member_skills TO anon;
GRANT ALL ON TABLE public.member_skills TO authenticated;
GRANT ALL ON TABLE public.member_skills TO service_role;
GRANT ALL ON TABLE public.message_log TO anon;
GRANT ALL ON TABLE public.message_log TO authenticated;
GRANT ALL ON TABLE public.message_log TO service_role;
GRANT ALL ON SEQUENCE public.message_log_id_seq TO anon;
GRANT ALL ON SEQUENCE public.message_log_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.message_log_id_seq TO service_role;
GRANT ALL ON TABLE public.message_templates TO anon;
GRANT ALL ON TABLE public.message_templates TO authenticated;
GRANT ALL ON TABLE public.message_templates TO service_role;
GRANT ALL ON TABLE public.metro_live TO anon;
GRANT ALL ON TABLE public.metro_live TO authenticated;
GRANT ALL ON TABLE public.metro_live TO service_role;
GRANT ALL ON TABLE public.ministries TO anon;
GRANT ALL ON TABLE public.ministries TO authenticated;
GRANT ALL ON TABLE public.ministries TO service_role;
GRANT ALL ON TABLE public.ministry_availability TO anon;
GRANT ALL ON TABLE public.ministry_availability TO authenticated;
GRANT ALL ON TABLE public.ministry_availability TO service_role;
GRANT ALL ON TABLE public.ministry_poll TO anon;
GRANT ALL ON TABLE public.ministry_poll TO authenticated;
GRANT ALL ON TABLE public.ministry_poll TO service_role;
GRANT ALL ON TABLE public.ministry_practices TO anon;
GRANT ALL ON TABLE public.ministry_practices TO authenticated;
GRANT ALL ON TABLE public.ministry_practices TO service_role;
GRANT ALL ON TABLE public.ministry_targets TO anon;
GRANT ALL ON TABLE public.ministry_targets TO authenticated;
GRANT ALL ON TABLE public.ministry_targets TO service_role;
GRANT ALL ON TABLE public.my_pages TO anon;
GRANT ALL ON TABLE public.my_pages TO authenticated;
GRANT ALL ON TABLE public.my_pages TO service_role;
GRANT ALL ON SEQUENCE public.my_pages_id_seq TO anon;
GRANT ALL ON SEQUENCE public.my_pages_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.my_pages_id_seq TO service_role;
GRANT ALL ON TABLE public.news_seen TO anon;
GRANT ALL ON TABLE public.news_seen TO authenticated;
GRANT ALL ON TABLE public.news_seen TO service_role;
GRANT ALL ON TABLE public.notification_inbox TO anon;
GRANT ALL ON TABLE public.notification_inbox TO authenticated;
GRANT ALL ON TABLE public.notification_inbox TO service_role;
GRANT ALL ON TABLE public.notifications TO anon;
GRANT ALL ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;
GRANT ALL ON SEQUENCE public.notifications_id_seq TO anon;
GRANT ALL ON SEQUENCE public.notifications_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.notifications_id_seq TO service_role;
GRANT ALL ON TABLE public.notify_sent TO anon;
GRANT ALL ON TABLE public.notify_sent TO authenticated;
GRANT ALL ON TABLE public.notify_sent TO service_role;
GRANT ALL ON TABLE public.notify_settings TO anon;
GRANT ALL ON TABLE public.notify_settings TO authenticated;
GRANT ALL ON TABLE public.notify_settings TO service_role;
GRANT ALL ON TABLE public.nurture_grades TO service_role;
GRANT SELECT ON TABLE public.nurture_grades TO authenticated;
GRANT ALL ON TABLE public.nurture_sync TO service_role;
GRANT SELECT ON TABLE public.nurture_sync TO authenticated;
GRANT ALL ON TABLE public.occasions TO authenticated;
GRANT ALL ON TABLE public.occasions TO service_role;
GRANT ALL ON TABLE public.ops_secrets TO anon;
GRANT ALL ON TABLE public.ops_secrets TO authenticated;
GRANT ALL ON TABLE public.ops_secrets TO service_role;
GRANT ALL ON TABLE public.part_picks TO anon;
GRANT ALL ON TABLE public.part_picks TO authenticated;
GRANT ALL ON TABLE public.part_picks TO service_role;
GRANT ALL ON TABLE public.part_sheets TO anon;
GRANT ALL ON TABLE public.part_sheets TO authenticated;
GRANT ALL ON TABLE public.part_sheets TO service_role;
GRANT ALL ON SEQUENCE public.part_sheets_id_seq TO anon;
GRANT ALL ON SEQUENCE public.part_sheets_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.part_sheets_id_seq TO service_role;
GRANT ALL ON TABLE public.pledge_talks TO authenticated;
GRANT ALL ON TABLE public.pledge_talks TO service_role;
GRANT ALL ON TABLE public.pledge_versions TO anon;
GRANT ALL ON TABLE public.pledge_versions TO authenticated;
GRANT ALL ON TABLE public.pledge_versions TO service_role;
GRANT ALL ON SEQUENCE public.pledge_versions_id_seq TO anon;
GRANT ALL ON SEQUENCE public.pledge_versions_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.pledge_versions_id_seq TO service_role;
GRANT ALL ON TABLE public.pledges TO authenticated;
GRANT ALL ON TABLE public.pledges TO service_role;
GRANT ALL ON TABLE public.poll_options TO anon;
GRANT ALL ON TABLE public.poll_options TO authenticated;
GRANT ALL ON TABLE public.poll_options TO service_role;
GRANT ALL ON SEQUENCE public.poll_options_id_seq TO anon;
GRANT ALL ON SEQUENCE public.poll_options_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.poll_options_id_seq TO service_role;
GRANT ALL ON TABLE public.poll_votes TO anon;
GRANT ALL ON TABLE public.poll_votes TO authenticated;
GRANT ALL ON TABLE public.poll_votes TO service_role;
GRANT ALL ON SEQUENCE public.polls_id_seq TO anon;
GRANT ALL ON SEQUENCE public.polls_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.polls_id_seq TO service_role;
GRANT ALL ON TABLE public.positions TO anon;
GRANT ALL ON TABLE public.positions TO authenticated;
GRANT ALL ON TABLE public.positions TO service_role;
GRANT ALL ON TABLE public.posting_questions TO anon;
GRANT ALL ON TABLE public.posting_questions TO authenticated;
GRANT ALL ON TABLE public.posting_questions TO service_role;
GRANT ALL ON TABLE public.posting_stages TO anon;
GRANT ALL ON TABLE public.posting_stages TO authenticated;
GRANT ALL ON TABLE public.posting_stages TO service_role;
GRANT ALL ON TABLE public.postings TO anon;
GRANT ALL ON TABLE public.postings TO authenticated;
GRANT ALL ON TABLE public.postings TO service_role;
GRANT ALL ON TABLE public.practice_answers TO anon;
GRANT ALL ON TABLE public.practice_answers TO authenticated;
GRANT ALL ON TABLE public.practice_answers TO service_role;
GRANT ALL ON TABLE public.practice_attendance TO anon;
GRANT ALL ON TABLE public.practice_attendance TO authenticated;
GRANT ALL ON TABLE public.practice_attendance TO service_role;
GRANT ALL ON TABLE public.practice_votes TO anon;
GRANT ALL ON TABLE public.practice_votes TO authenticated;
GRANT ALL ON TABLE public.practice_votes TO service_role;
GRANT ALL ON TABLE public.prayer_taps TO anon;
GRANT ALL ON TABLE public.prayer_taps TO authenticated;
GRANT ALL ON TABLE public.prayer_taps TO service_role;
GRANT ALL ON SEQUENCE public.prayer_taps_id_seq TO anon;
GRANT ALL ON SEQUENCE public.prayer_taps_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.prayer_taps_id_seq TO service_role;
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.prayers TO anon;
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.prayers TO authenticated;
GRANT ALL ON TABLE public.prayers TO service_role;
GRANT SELECT(id) ON TABLE public.prayers TO authenticated;
GRANT SELECT(body) ON TABLE public.prayers TO authenticated;
GRANT SELECT(urgent) ON TABLE public.prayers TO authenticated;
GRANT SELECT(week_of) ON TABLE public.prayers TO authenticated;
GRANT SELECT(created_at) ON TABLE public.prayers TO authenticated;
GRANT SELECT(updated_at) ON TABLE public.prayers TO authenticated;
GRANT SELECT(hidden_at) ON TABLE public.prayers TO authenticated;
GRANT SELECT(anon) ON TABLE public.prayers TO authenticated;
GRANT SELECT(share) ON TABLE public.prayers TO authenticated;
GRANT ALL ON SEQUENCE public.prayers_id_seq TO anon;
GRANT ALL ON SEQUENCE public.prayers_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.prayers_id_seq TO service_role;
GRANT ALL ON TABLE public.proc_kinds TO authenticated;
GRANT ALL ON TABLE public.proc_kinds TO service_role;
GRANT ALL ON TABLE public.services TO anon;
GRANT ALL ON TABLE public.services TO authenticated;
GRANT ALL ON TABLE public.services TO service_role;
GRANT ALL ON TABLE public.published_lineups TO authenticated;
GRANT ALL ON TABLE public.published_lineups TO service_role;
GRANT ALL ON TABLE public.push_subscriptions TO anon;
GRANT ALL ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;
GRANT ALL ON TABLE public.role_titles TO authenticated;
GRANT ALL ON TABLE public.role_titles TO service_role;
GRANT ALL ON TABLE public.service_extras TO anon;
GRANT ALL ON TABLE public.service_extras TO authenticated;
GRANT ALL ON TABLE public.service_extras TO service_role;
GRANT ALL ON SEQUENCE public.service_extras_id_seq TO anon;
GRANT ALL ON SEQUENCE public.service_extras_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.service_extras_id_seq TO service_role;
GRANT ALL ON TABLE public.setlist_items TO anon;
GRANT ALL ON TABLE public.setlist_items TO authenticated;
GRANT ALL ON TABLE public.setlist_items TO service_role;
GRANT ALL ON SEQUENCE public.setlist_items_id_seq TO anon;
GRANT ALL ON SEQUENCE public.setlist_items_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.setlist_items_id_seq TO service_role;
GRANT ALL ON TABLE public.setlist_versions TO anon;
GRANT ALL ON TABLE public.setlist_versions TO authenticated;
GRANT ALL ON TABLE public.setlist_versions TO service_role;
GRANT ALL ON TABLE public.setlists TO anon;
GRANT ALL ON TABLE public.setlists TO authenticated;
GRANT ALL ON TABLE public.setlists TO service_role;
GRANT ALL ON SEQUENCE public.setlists_id_seq TO anon;
GRANT ALL ON SEQUENCE public.setlists_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.setlists_id_seq TO service_role;
GRANT ALL ON TABLE public.share_links TO anon;
GRANT ALL ON TABLE public.share_links TO authenticated;
GRANT ALL ON TABLE public.share_links TO service_role;
GRANT ALL ON SEQUENCE public.share_links_id_seq TO anon;
GRANT ALL ON SEQUENCE public.share_links_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.share_links_id_seq TO service_role;
GRANT ALL ON TABLE public.sheet_ink TO anon;
GRANT ALL ON TABLE public.sheet_ink TO authenticated;
GRANT ALL ON TABLE public.sheet_ink TO service_role;
GRANT ALL ON SEQUENCE public.sheet_ink_id_seq TO anon;
GRANT ALL ON SEQUENCE public.sheet_ink_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.sheet_ink_id_seq TO service_role;
GRANT ALL ON TABLE public.sheet_notes TO anon;
GRANT ALL ON TABLE public.sheet_notes TO authenticated;
GRANT ALL ON TABLE public.sheet_notes TO service_role;
GRANT ALL ON TABLE public.sheet_versions TO anon;
GRANT ALL ON TABLE public.sheet_versions TO authenticated;
GRANT ALL ON TABLE public.sheet_versions TO service_role;
GRANT ALL ON SEQUENCE public.sheet_versions_id_seq TO anon;
GRANT ALL ON SEQUENCE public.sheet_versions_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.sheet_versions_id_seq TO service_role;
GRANT ALL ON TABLE public.song_aliases TO anon;
GRANT ALL ON TABLE public.song_aliases TO authenticated;
GRANT ALL ON TABLE public.song_aliases TO service_role;
GRANT ALL ON TABLE public.song_refs TO anon;
GRANT ALL ON TABLE public.song_refs TO authenticated;
GRANT ALL ON TABLE public.song_refs TO service_role;
GRANT ALL ON TABLE public.songs TO anon;
GRANT ALL ON TABLE public.songs TO authenticated;
GRANT ALL ON TABLE public.songs TO service_role;
GRANT ALL ON SEQUENCE public.songs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.songs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.songs_id_seq TO service_role;
GRANT ALL ON TABLE public.stage_eval_items TO anon;
GRANT ALL ON TABLE public.stage_eval_items TO authenticated;
GRANT ALL ON TABLE public.stage_eval_items TO service_role;
GRANT ALL ON TABLE public.team_meetings TO anon;
GRANT ALL ON TABLE public.team_meetings TO authenticated;
GRANT ALL ON TABLE public.team_meetings TO service_role;
GRANT ALL ON TABLE public.team_settings TO anon;
GRANT ALL ON TABLE public.team_settings TO authenticated;
GRANT ALL ON TABLE public.team_settings TO service_role;
GRANT ALL ON TABLE public.trainee_postpones TO anon;
GRANT ALL ON TABLE public.trainee_postpones TO authenticated;
GRANT ALL ON TABLE public.trainee_postpones TO service_role;
GRANT ALL ON SEQUENCE public.trainee_postpones_id_seq TO anon;
GRANT ALL ON SEQUENCE public.trainee_postpones_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.trainee_postpones_id_seq TO service_role;
GRANT ALL ON TABLE public.trainee_weeks TO anon;
GRANT ALL ON TABLE public.trainee_weeks TO authenticated;
GRANT ALL ON TABLE public.trainee_weeks TO service_role;
GRANT ALL ON TABLE public.video_songs TO anon;
GRANT ALL ON TABLE public.video_songs TO authenticated;
GRANT ALL ON TABLE public.video_songs TO service_role;
GRANT ALL ON TABLE public.video_sync TO anon;
GRANT ALL ON TABLE public.video_sync TO authenticated;
GRANT ALL ON TABLE public.video_sync TO service_role;
GRANT ALL ON TABLE public.viewer_orders TO anon;
GRANT ALL ON TABLE public.viewer_orders TO authenticated;
GRANT ALL ON TABLE public.viewer_orders TO service_role;
GRANT ALL ON TABLE public.worship_proc TO anon;
GRANT ALL ON TABLE public.worship_proc TO authenticated;
GRANT ALL ON TABLE public.worship_proc TO service_role;
GRANT ALL ON SEQUENCE public.worship_proc_id_seq TO anon;
GRANT ALL ON SEQUENCE public.worship_proc_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.worship_proc_id_seq TO service_role;
GRANT ALL ON TABLE public.worship_videos TO anon;
GRANT ALL ON TABLE public.worship_videos TO authenticated;
GRANT ALL ON TABLE public.worship_videos TO service_role;
GRANT ALL ON TABLE public.yt_videos TO anon;
GRANT ALL ON TABLE public.yt_videos TO authenticated;
GRANT ALL ON TABLE public.yt_videos TO service_role;

-- ---------------------------------------------------------------------
-- Supabase 쪽 (DB 덤프에 안 들어가는 것): 악보 저장소 'sheets' · 권한 규칙 · Realtime
-- ---------------------------------------------------------------------
DO $sb$
BEGIN
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('sheets', 'sheets', False, 31457280, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[])
    ON CONFLICT (id) DO UPDATE SET public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  EXECUTE 'drop policy if exists sheets_delete on storage.objects';
  EXECUTE $p$create policy sheets_delete on storage.objects for delete to authenticated using (((bucket_id = 'sheets'::text) AND public.is_admin()))$p$;
  EXECUTE 'drop policy if exists sheets_insert on storage.objects';
  EXECUTE $p$create policy sheets_insert on storage.objects for insert to authenticated with check (((bucket_id = 'sheets'::text) AND public.can_upload_object(name)))$p$;
  EXECUTE 'drop policy if exists sheets_read on storage.objects';
  EXECUTE $p$create policy sheets_read on storage.objects for select to authenticated using (((bucket_id = 'sheets'::text) AND public.is_member()))$p$;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'applications') THEN
    EXECUTE 'alter publication supabase_realtime add table public.applications';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'backup_live') THEN
    EXECUTE 'alter publication supabase_realtime add table public.backup_live';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'live_changes') THEN
    EXECUTE 'alter publication supabase_realtime add table public.live_changes';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'metro_live') THEN
    EXECUTE 'alter publication supabase_realtime add table public.metro_live';
  END IF;
END $sb$;
