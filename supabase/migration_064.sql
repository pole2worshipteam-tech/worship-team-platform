-- =====================================================================
--  migration_064 — 4.6.4 되돌리기
--  1. 변경 기록 표 넓히기: 직책 · 특별순서 · 예배 순서 종류 · 정기 활동 종류 · 알림 설정 · 안내 문구
--     (공지 · 투표는 화면에서 고치거나 지우는 곳이 없어서 넣지 않았어요 · 콘티는 자기 판 기록이 있어요 · 기도제목은 개인 글이라 빼요)
--  2. restore_audit: 새로 넣은 것도 '빼기'로 되돌려요(그 뒤에 안 바뀌었을 때) · 되살릴 수 있는 표 2개 더
--       넣은 것 빼기   : 출석 · 연습 출석 · 배치 · 메모 · 숙련도 · 추가 포지션 · 이탈 가정 · 승계 후보 · 수습 미루기 + 1의 표 6개
--       지운 것 되살리기: 지금 표 + 예배 순서 종류 · 안내 문구 (다른 표가 기대지 않아서 그대로 돌아와요)
--       직책 · 특별순서 · 정기 활동 종류는 지우면 연결된 것(승계 후보 · 순서 연결 · 활동 날짜)도 같이 사라져서 되살리지 않아요
--  3. 저장 · 삭제 직후 '되돌리기' 알림 (관리 화면)
--       audit_mine_last()         내가 남긴 마지막 기록 번호 (화면이 기준으로 기억)
--       audit_mine_since(p_after) 그 뒤 2분 안에 내가 남긴 기록 + 되돌릴 수 있는지
--       undo_audit(p_ids)         여러 줄을 최근 것부터 한 번에 되돌림 (하나라도 안 되면 하나도 안 함)
--  migration_063 다음에 SQL Editor에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 기록 트리거 (audit_row 인자: 기본 키 · 멤버 칸 · 지원서 칸 · 기록 안 하는 칸 · 부모 칸:표)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['role_titles', 'occasions', 'proc_kinds', 'activity_types', 'message_templates'] loop
    execute format('drop trigger if exists audit_row on public.%I', t);
    execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function public.audit_row(%L, %L, %L, %L, %L)', t, 'code', '', '', '', '');
  end loop;
  drop trigger if exists audit_row on public.notify_settings;
  create trigger audit_row after insert or update or delete on public.notify_settings for each row execute function public.audit_row('kind', '', '', '', '');
end $$;

-- ---------------------------------------------------------------------
-- 2. 되돌릴 수 있는지 (화면 단추 · 직후 알림 · restore_audit이 같이 씀)
-- ---------------------------------------------------------------------
create or replace function public.audit_undo_ok(p_tbl text, p_op text, p_changed text[] default null)
returns boolean language sql immutable as $$
  select case p_op
    when 'UPDATE' then p_tbl <> 'reset' and coalesce(cardinality(p_changed), 0) > 0
    when 'DELETE' then p_tbl = any (array['member_notes', 'member_skills', 'member_extra_positions', 'interview_evaluations', 'trainee_postpones',
                                         'attendance', 'practice_attendance', 'assignments', 'forecast_exits', 'forecast_heirs', 'proc_kinds', 'message_templates'])
    when 'INSERT' then p_tbl = any (array['member_notes', 'member_skills', 'member_extra_positions', 'trainee_postpones', 'attendance', 'practice_attendance',
                                         'assignments', 'forecast_exits', 'forecast_heirs', 'role_titles', 'occasions', 'proc_kinds', 'activity_types',
                                         'message_templates', 'notify_settings'])
    else false end
$$;

create or replace function public.restore_audit(p_id bigint)
returns json
language plpgsql
security definer
set search_path = public
as $$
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
$$;

-- ---------------------------------------------------------------------
-- 3. 저장 · 삭제 직후 되돌리기
-- ---------------------------------------------------------------------
create or replace function public.audit_mine_last()
returns bigint language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then coalesce((select max(id) from public.audit_log where actor = auth.uid()), 0) end
$$;

create or replace function public.audit_mine_since(p_after bigint)
returns table (id bigint, tbl text, op text, label text, ok boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.tbl, a.op, a.label, public.audit_undo_ok(a.tbl, a.op, a.changed)
    from public.audit_log a
   where public.is_admin() and a.actor = auth.uid() and a.id > coalesce(p_after, 0)
     and a.at > now() - interval '2 minutes' and a.restored_at is null
   order by a.id
   limit 200
$$;

create or replace function public.undo_audit(p_ids bigint[])
returns json
language plpgsql
security definer
set search_path = public
as $$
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

revoke all on function public.audit_undo_ok(text, text, text[]) from public, anon;
revoke all on function public.restore_audit(bigint) from public, anon;
revoke all on function public.audit_mine_last() from public, anon;
revoke all on function public.audit_mine_since(bigint) from public, anon;
revoke all on function public.undo_audit(bigint[]) from public, anon;
grant execute on function public.audit_undo_ok(text, text, text[]) to authenticated;
grant execute on function public.restore_audit(bigint) to authenticated;
grant execute on function public.audit_mine_last() to authenticated;
grant execute on function public.audit_mine_since(bigint) to authenticated;
grant execute on function public.undo_audit(bigint[]) to authenticated;
