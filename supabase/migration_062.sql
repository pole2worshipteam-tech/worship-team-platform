-- migration_062 (4.4.6) — 포지션 더하기 · 숨기기 · 예배 중 권한 칸
-- 지금까지: 포지션 8개가 코드에 박혀 있었고, 큐시트는 인도 · 메인건반, 메트로놈 함께 맞추기는 인도 · 드럼(+ 밴드 마스터)만
-- 이제: positions에 칸 셋 — active(숨기면 false, 지우지 않아요) · can_cue(큐시트) · can_metro(메트로놈)
-- 우리 팀은 지금과 똑같이: 인도 = 둘 다 · 메인건반 = 큐시트 · 드럼 = 메트로놈

alter table public.positions add column if not exists active boolean not null default true;
alter table public.positions add column if not exists can_cue boolean not null default false;
alter table public.positions add column if not exists can_metro boolean not null default false;

update public.positions set can_cue = true where code in ('leader', 'key_main');
update public.positions set can_metro = true where code in ('leader', 'drum');

-- 큐시트: 관리자 · 그 예배에 '큐시트' 포지션으로 배치된 사람
create or replace function public.can_cue(p_service uuid) returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select public.is_admin()
      or exists (select 1 from public.assignments a join public.positions p on p.code = a.position_code
                  where a.service_id = p_service and a.member_id = auth.uid() and p.can_cue);
$$;

-- 메트로놈 함께 맞추기: 그 예배에 '메트로놈' 포지션으로 배치된 사람 · 밴드 마스터
create or replace function public.can_control_metro(p_service uuid) returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.assignments a left join public.positions p on p.code = a.position_code
                  where a.service_id = p_service and a.member_id = auth.uid()
                    and (coalesce(p.can_metro, false) or a.is_band_master));
$$;

-- 메트로놈 막을 때 글: 정한 포지션을 말하지 않게 (드럼이 아닌 팀도)
create or replace function public.metro_set(p_service uuid, p jsonb) RETURNS json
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
