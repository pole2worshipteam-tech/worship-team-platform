// =====================================================================
//  팀 운영 · 관리 화면 (4.3.4 assets/products/ops/) — 섬김 일정 · 응답 · 사역 · 배치표 · 자동 추천 · 출석 · 정기 활동
//  · 설정 › 팀 운영 · 대시보드 모임 · 출석 · 섬김 칸 · 객원 · 숙련도 · 멤버 화면의 섬김 통계 · 출석 · 숙련도 · 객원(AD.memberExt)
//  admin.js 다음, 사람 · 소통보다 먼저 불러와요. 맨 아래 '바탕에 등록' 묶음이 메뉴 · 주소 · 대시보드 · 표 · 설정 · 멤버 화면을 바탕에 알려요
// =====================================================================

(function () {
  const AD = /** @type {ADBox} */ (window.AD = window.AD || /** @type {any} */ ({}));
  const { adDraw, api, baseOf, byPos, closeModal, dlText, extrasOf, filterAreas, impactConfirm, isObs, LEVEL, loadNurture, memberName, modal, modalGone, msgOnly, namesNim, nav, ngChip, ngLow, ngOf, NOTIFY_NAME, notifyEnabled, obsChip, openSend, posOrder, pushChecked, pushRow, route, S, sendPush, sentAny, setNavSub, streakLimit, SW_TEXT, swOf } = AD;

  // 숙련도: 비워 두면 '중'(2)
  const skillOf = (mid, pos) => S.skills.find((k) => k.member_id === mid && k.position_code === pos)?.level || 2;
  const skillSet = (mid, pos) => S.skills.find((k) => k.member_id === mid && k.position_code === pos)?.level || null;

  // ================================================================ 활동 데이터 (섬김 · 출석 공용)
  //  공개된 배치표 = 섬김 통계, 토요일 줄(team_meetings) + 출석 = 출석 통계
  //  (주일 배치만. 사역 예배는 사역 화면에서 따로 봄)
  // v41.2: 정기 활동 이름은 activity_types(common.js ACT)에서 — 읽을 때마다 지금 이름
  const ACT_KINDS = new Proxy({}, {
    get: (t, k) => (typeof k === "string" && ACT.rows.some((r) => r.code === k) ? ACT.n(k) : undefined),
    has: (t, k) => ACT.rows.some((r) => r.code === k),
    ownKeys: () => ACT.rows.map((r) => r.code),
    getOwnPropertyDescriptor: (t, k) => (ACT.rows.some((r) => r.code === k) ? { enumerable: true, configurable: true, value: ACT.n(/** @type {string} */ (k)) } : undefined),
  });
  async function loadActivity(fromDate) {
    const cut = cutoverDate();
    const [tm, sv, lh] = await Promise.all([
      sb.from("team_meetings").select("id, meeting_date, meeting_status, practice_cancelled, attendance(*), activity_days(*)").gte("meeting_date", fromDate).order("meeting_date"),
      sb.from("services").select("service_date, status, assignments(member_id, position_code, slot, is_singer_leader, is_band_master)").is("ministry_id", null).gte("service_date", fromDate).order("service_date"),
      loadLineupHistory({ from: fromDate }),
    ]);
    if (tm.error || sv.error) console.error(tm.error || sv.error);
    // 027: 전환일 전 = 콘티방 라인업 기록, 전환일부터 = 공개된 플랫폼 배치표
    const services = (sv.data || []).filter((s) => s.service_date >= cut).concat(histServices(lh)).sort((a, b) => a.service_date.localeCompare(b.service_date));
    return { meetings: tm.data || [], services };
  }
  // ---------------------------------------------------------------- 지난 라인업 (027)
  //  lineup_history(카톡 콘티방 기록)에서 멤버와 연결된 줄만 → 배치표와 같은 모양으로
  //  전환일(설정 lineup_cutover, 기본 2026-10-25) 전 기록만 쓰고, 그날부터는 플랫폼 배치표
  const cutoverDate = () => String(S.settings?.lineup_cutover || "2026-10-25").slice(0, 10);
  /** @param {{ from?: string, member?: string }} [o] */
  async function loadLineupHistory({ from, member } = {}) {
    const cut = cutoverDate();
    if (from && from >= cut) return [];
    const out = [];
    for (let off = 0; off < 20000; off += 1000) {
      let q = sb.from("lineup_history").select("service_date, position, slot, member_id").not("member_id", "is", null).lt("service_date", cut);
      if (from) q = q.gte("service_date", from);
      if (member) q = q.eq("member_id", member);
      const { data, error } = await q.order("service_date").order("id").range(off, off + 999);
      if (error) { console.error(error); break; }
      out.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return out;
  }
  const histServices = (rows) => {
    const by = new Map();
    rows.forEach((r) => {
      let s = by.get(r.service_date);
      if (!s) by.set(r.service_date, (s = { service_date: r.service_date, status: "published", hist: true, assignments: [] }));
      s.assignments.push({ member_id: r.member_id, position_code: r.position, slot: r.slot, is_singer_leader: false, is_band_master: false, hist: true });
    });
    return [...by.values()];
  };
  const recOf = (mt, mid, kind) => (mt?.attendance || []).find((r) => r.member_id === mid && r.kind === kind);
  const reasonText = (r) => [r?.reason_tag, r?.reason].filter(Boolean).join(" · ");
  // 그 사람이 섬긴(공개된) 주일 목록
  const servedList = (services, mid) => services.filter((s) => s.status === "published")
    .flatMap((s) => (s.assignments || []).filter((a) => a.member_id === mid).map((a) => ({ date: s.service_date, ...a })))
    .reduce((out, a) => (out.some((x) => x.date === a.date) ? out : out.concat([a])), []);
  // 팀모임 연속 결석: '있음'이었던 지난 팀모임을 최근부터 셈. 미기록은 건너뜀
  function absenceStreak(m, meetings, today = todayISO()) {
    let n = 0, last = null, lastReason = null;
    for (const mt of meetings.slice().sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))) {
      if (mt.meeting_status !== "yes" || mt.meeting_date > today) continue;
      if (m.status === "trainee" && m.joined_at && mt.meeting_date < m.joined_at) break;
      const r = recOf(mt, m.id, "meeting");
      if (!r) continue;
      if (r.status === "absent") { n++; if (!lastReason) lastReason = reasonText(r); } else { last = mt.meeting_date; break; }
    }
    return { n, last, lastReason };
  }
  const LATE_WEEKS = 4;        // 지각을 보는 기간(주)
  const dotsHTML = (marks) => `<span class="dots" aria-hidden="true">${marks.map((s) => `<i class="${s === "present" ? "" : s || "none"}"></i>`).join("")}</span>`;

  // ---------------------------------------------------------------- 객원 추가·수정
  function openGuestEdit(g, after) {
    const ps = window.__allPositions || [];
    const has = (c) => (g?.positions || []).includes(c);
    modal({
      step: "객원", title: g ? `${g.name} 수정` : "객원 추가",
      body: `<div class="grid2">
          <label class="field">이름<input type="text" id="gName" maxlength="30" value="${esc(g?.name || "")}"></label>
          <label class="field"><span class="lrow">연락처 <span class="hint">선택</span></span><input type="tel" id="gPhone" maxlength="13" value="${esc(g?.phone || "")}" placeholder="010-0000-0000"></label>
        </div>
        <div class="field"><span>포지션 <span class="hint">여러 개 고를 수 있어요</span></span>
          <div class="seg" id="gPos">${ps.map((p) => `<button type="button" data-v="${p.code}" aria-pressed="${has(p.code)}">${esc(p.name)}</button>`).join("")}</div></div>
        <label class="field"><span class="lrow">메모 <span class="hint">선택 · 예: 다른 공동체 드러머</span></span><input type="text" id="gNote" maxlength="200" value="${esc(g?.note || "")}"></label>
        ${g ? `<label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600"><input type="checkbox" id="gHide" ${g.is_active ? "" : "checked"} style="width:18px;height:18px;accent-color:var(--violet)"> 배치표 후보에서 숨기기</label>` : ""}
        ${g ? `<button type="button" class="btn btn-danger btn-sm x-ss" id="gDel">객원 삭제</button>
          <span class="small muted x2-37">삭제해도 지난 배치표에는 이름이 '(객원)'으로 남아요.</span>` : ""}`,
      onInput: (e) => {
        const b = e?.target?.closest?.("#gPos button");
        if (b && e.type === "click") b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
      },
      confirmLabel: g ? "저장" : "추가",
      onConfirm: async (close) => {
        const row = { name: $("#gName").value.trim(), phone: $("#gPhone").value.trim() || null, note: $("#gNote").value.trim() || null,
          positions: $$("#gPos [aria-pressed=true]").map((b) => b.dataset.v), is_active: g ? !$("#gHide").checked : true };
        if (!row.name) throw new Error("이름을 입력해 주세요.");
        if (!row.positions.length) throw new Error("포지션을 하나 이상 골라 주세요.");
        if (row.phone && !/^[0-9\-]{9,13}$/.test(row.phone)) throw new Error("연락처를 010-0000-0000 형식으로 입력해 주세요.");
        const { error } = g ? await sb.from("guests").update(row).eq("id", g.id) : await sb.from("guests").insert(row);
        if (error) throw new Error("저장하지 못했습니다");
        const { data } = await sb.from("guests").select("*").order("name"); S.guests = data || [];
        close(); toast(g ? "저장했어요" : `${row.name}님을 객원으로 추가했어요`); after?.();
      },
    });
    $("#gDel")?.addEventListener("click", async () => {
      if (!confirm(`${g.name}님을 객원 목록에서 지울까요?`)) return;
      const { error } = await sb.from("guests").delete().eq("id", g.id);
      if (error) return toast("지우지 못했습니다");
      S.guests = S.guests.filter((x) => x.id !== g.id);
      closeModal(); toast("지웠어요"); after?.();
    });
  }

  // ---------------------------------------------------------------- 멤버 상세
  // 027: 멤버 상세 '최근 2년' — 콘티방 기록(전환일 전) + 공개된 주일 배치표(전환일부터)
  async function loadServed2y(id, today) {
    const from = addDays(today, -730), cut = cutoverDate();
    const [lh, sv] = await Promise.all([
      loadLineupHistory({ from, member: id }),
      sb.from("services").select("service_date, status, assignments!inner(member_id, position_code)").is("ministry_id", null).eq("status", "published")
        .eq("assignments.member_id", id).gte("service_date", from > cut ? from : cut).lte("service_date", today).order("service_date"),
    ]);
    if (sv.error) console.error(sv.error);
    return lh.map((r) => ({ date: r.service_date, pos: r.position }))
      .concat((sv.data || []).flatMap((s) => (s.assignments || []).filter((a) => a.member_id === id).map((a) => ({ date: s.service_date, pos: a.position_code }))));
  }
  function served2ySummary(rows) {
    const dates = [...new Set(rows.map((r) => r.date))].sort();
    const pos = {}, yrs = {};
    [...new Set(rows.map((r) => r.date + "|" + r.pos))].forEach((k) => { const c = k.split("|")[1]; pos[c] = (pos[c] || 0) + 1; });
    dates.forEach((d) => { yrs[d.slice(0, 4)] = (yrs[d.slice(0, 4)] || 0) + 1; });
    return { n: dates.length, first: dates[0], pos: Object.entries(pos).sort((a, b) => b[1] - a[1]), years: Object.entries(yrs).sort((a, b) => a[0].localeCompare(b[0])) };
  }

  // ================================================================ 섬김 (응답 · 배치)
  //  한 달 화면 = 주일 + 예배 1개짜리 사역(날짜순으로 끼워 넣음)
  //  예배 2개 이상인 사역(수련회 등)은 같은 화면 안의 따로 탭
  const V = { month: null, respView: "month", lineupMonth: null, view: "month", part: "vocal", sel: 0, drag: null, picked: null,
    basis: null, rec: null, recMsg: null, sugg: {}, extraOpen: {} };
  const servingMembers = () => S.members.filter((m) => m.is_active && m.status === "active");
  const slotsOfMonth = (month) => sundaysOf(month).flatMap((sun) => ACT.slots(sun));   // v41.4: 토요 연습 · 응답 받는 새 활동 · 주일
  const defaultMonth = () => addMonths(monthOf(todayISO()), 1);
  const svcSort = (a, b) => a.service_date.localeCompare(b.service_date) || (a.sort_order || 0) - (b.sort_order || 0) || hm(a.start_time).localeCompare(hm(b.start_time));
  const isTarget = (mi, m) => mi.target_mode === "all" || (mi.ministry_targets || []).some((t) => t.member_id === m.id);

  async function loadMonth(month) {
    const slots = slotsOfMonth(month);
    const from = slots[0].date, to = slots[slots.length - 1].date;
    const [mo, av, nt] = await Promise.all([
      sb.from("availability_months").select("*").eq("month", month).maybeSingle(),
      sb.from("availability").select("*").gte("date", from).lte("date", to),
      sb.from("availability_notes").select("*").eq("month", month),
    ]);
    return { slots, info: mo.data, avail: av.data || [], notes: nt.data || [] };
  }
  // v37: 답 = true(가능) · "maybe"(미정) · false(불가) · undefined(미응답) — 사유는 rsOf
  const ansV = (r) => (r ? (r.maybe ? "maybe" : r.available) : undefined);
  const rsOf = (r) => (r && !r.available ? [r.reason_tag, r.reason].filter(Boolean).join(" · ") : "");
  const answerRow = (avail, memberId, date, kind) => avail.find((a) => a.member_id === memberId && a.date === date && a.kind === kind);
  const answerOf = (avail, memberId, date, kind) => ansV(answerRow(avail, memberId, date, kind));
  // 리더십이 칸을 누를 때: 가능 → 미정 → 불가 → 미응답 (사유는 지워요)
  const nextAns = (cur) => (cur === "true" ? "maybe" : cur === "maybe" ? false : cur === "false" ? null : true);
  const ansRow2 = (nx) => ({ available: nx === true, maybe: nx === "maybe", reason_tag: null, reason: null });

  // 그 달에 시작하는 사역 (예배 · 배치 · 연습 · 대상 포함)
  async function loadMonthMinistries(month) {
    if (!PRODUCTS.on("ops.ministry")) return [];   // 4.2.15 사역 스위치 — 섬김 응답 · 배치표에서 사역이 빠져요
    const { data: sv } = await sb.from("services").select("ministry_id").not("ministry_id", "is", null)
      .gte("service_date", month).lt("service_date", addMonths(month, 1));
    const ids = [...new Set((sv || []).map((x) => x.ministry_id))];
    if (!ids.length) return [];
    const { data, error } = await sb.from("ministries").select("*, services(*, assignments(*)), ministry_practices(*), ministry_targets(member_id)").in("id", ids);
    if (error) { console.error(error); return []; }
    return (data || []).filter((mi) => mi.services.length).map((mi) => {
      const svs = mi.services.slice().sort(svcSort);
      return { ...mi, svs, multi: svs.length > 1, first: svs[0].service_date };
    }).filter((mi) => monthOf(mi.first) === month).sort((a, b) => a.first.localeCompare(b.first) || a.name.localeCompare(b.name, "ko"));
  }

  function monthNav(label, month) {
    return `<div class="x-row x-ac x-g8">
      <button type="button" class="btn btn-ghost btn-sm" data-mnav="-1" aria-label="이전 달">이전</button>
      <h1 class="page-title">${monthLabel(month)} ${label}</h1>
      <button type="button" class="btn btn-ghost btn-sm" data-mnav="1" aria-label="다음 달">다음</button></div>`;
  }
  function bindMonthNav(onMove) {
    $$("[data-mnav]").forEach((b) => b.addEventListener("click", () => onMove(+b.dataset.mnav)));
  }
  // 월간 / 예배 여러 개 사역 탭
  const viewPills = (multis, cur, month) => multis.length ? `<div class="vpills" role="tablist" aria-label="보기">
      <button type="button" role="tab" data-view="month" aria-selected="${cur === "month"}"><b>${monthLabel(month)} ${WK.name}·사역</b><span>${WK.name} ${sundaysOf(month).length}${multis.length ? " · 예배 1개 사역" : ""}</span></button>
      ${multis.map((mi) => `<button type="button" role="tab" data-view="${mi.id}" aria-selected="${cur === mi.id}"><b>${esc(mi.name)}</b><span>${md(mi.first)}–${md(mi.svs[mi.svs.length - 1].service_date)} · 예배 ${mi.svs.length}</span></button>`).join("")}
    </div>` : "";

  // ---------------------------------------------------------------- 섬김 응답 현황
  async function renderRespondAdmin() {
    if (!V.month) V.month = defaultMonth();
    const month = V.month;
    const [{ slots, info, avail, notes }, mins] = await Promise.all([loadMonth(month), loadMonthMinistries(month)]);
    const sids = mins.flatMap((mi) => mi.svs.map((s) => s.id));
    const pids = mins.flatMap((mi) => (mi.ministry_practices || []).map((p) => p.id));
    const pollIds = mins.filter((mi) => mi.practice_mode === "poll").map((mi) => mi.id);
    const [{ data: mav }, { data: pans }, { data: polls }] = await Promise.all([
      sids.length ? sb.from("ministry_availability").select("service_id, member_id, available, maybe, reason_tag, reason").in("service_id", sids) : { data: [] },
      pids.length ? sb.from("practice_answers").select("practice_id, member_id, available, maybe, reason_tag, reason").in("practice_id", pids) : { data: [] },
      pollIds.length ? sb.from("ministry_poll").select("ministry_id, member_id, slots").in("ministry_id", pollIds) : { data: [] },
    ]);
    const mRow = (sid, mid) => (mav || []).find((a) => a.service_id === sid && a.member_id === mid);
    const pRow = (pid, mid) => (pans || []).find((a) => a.practice_id === pid && a.member_id === mid);
    const mAns = (sid, mid) => ansV(mRow(sid, mid));
    const pAns = (pid, mid) => ansV(pRow(pid, mid));
    // v37: 칸의 사유 (미정 · 불가)
    const kindOf = (c) => (c.type === "act" ? c.code : c.type === "sat" ? "sat_practice" : "sunday");
    const weekCol = (c) => c.type === "sat" || c.type === "sun" || c.type === "act";
    const rsCell = (m, c) => weekCol(c) ? rsOf(answerRow(avail, m.id, c.date, kindOf(c)))
      : c.type === "min" ? rsOf(mRow(c.svc.id, m.id)) : c.prac ? rsOf(pRow(c.prac.id, m.id)) : "";
    const slotsOf = (miId, mid) => (polls || []).find((p) => p.ministry_id === miId && p.member_id === mid)?.slots;
    // 칠한 시간이 확정된 연습 시간을 모두 덮는지 (30분 칸)
    const covers = (slots, p) => { const set = new Set(slots); for (let t = toMin(p.start_time); t < toMin(p.end_time); t += 30) if (!set.has(`${p.practice_date} ${fromMin(t)}`)) return false; return true; };
    const multis = mins.filter((mi) => mi.multi), singles = mins.filter((mi) => !mi.multi);
    if (V.respView !== "month" && !multis.some((mi) => mi.id === V.respView)) V.respView = "month";
    const curMi = multis.find((mi) => mi.id === V.respView);
    const people = servingMembers().sort((a, b) => (posOrder()[a.main_position] ?? 99) - (posOrder()[b.main_position] ?? 99) || a.name.localeCompare(b.name, "ko"));
    const sundays = sundaysOf(month);
    const monthlyMins = mins.filter((x) => x.response_mode === "monthly");

    // 칸: 토 연습 · 주일 · 사역(연습 | 본 섬김) (날짜순, 사역 연습은 그 예배 바로 앞)
    //  연습 칸: 정해진 연습 = 팀원 답 / 취합으로 정한 연습 = 칠한 시간 기준 자동 / 취합 중 = 응답·미응답만
    const pracOf = (mi, svc) => (mi.ministry_practices || []).filter((p) => !p.service_id || p.service_id === svc.id)
      .sort((a, b) => a.practice_date.localeCompare(b.practice_date) || a.start_time.localeCompare(b.start_time));
    const minCols = (mi, svc) => {
      const prs = pracOf(mi, svc);
      const out = prs.map((p) => ({ type: "prac", date: svc.service_date, mi, svc, prac: p, auto: mi.practice_mode === "poll" }));
      if (!prs.length && mi.practice_mode === "poll" && mi.poll_open) out.push({ type: "prac", date: svc.service_date, mi, svc, prac: null, polling: true });
      return [...out, { type: "min", date: svc.service_date, svc, mi }];
    };
    const units = curMi ? curMi.svs.map((s) => minCols(curMi, s))
      : [...sundays.map((sun) => ACT.slots(sun).map((x) => x.kind === "sat_practice" ? { type: "sat", date: x.date, day: x.day, sun } : x.kind === "sunday" ? { type: "sun", date: sun, sun } : { type: "act", code: x.kind, date: x.date, sun })),
        ...singles.map((mi) => minCols(mi, mi.svs[0]))].sort((a, b) => a[a.length - 1].date.localeCompare(b[b.length - 1].date) || (a[a.length - 1].type === "sun" ? -1 : 1));
    const cols = units.flat();
    const val = (m, c) => {
      if (weekCol(c)) return answerOf(avail, m.id, c.date, kindOf(c));
      if (!isTarget(c.mi, m)) return "x";
      if (c.type === "min") return mAns(c.svc.id, m.id);
      if (mAns(c.svc.id, m.id) !== true) return "off";   // 본 섬김이 '가능'일 때만 연습을 물어요
      if (c.polling) return slotsOf(c.mi.id, m.id)?.length ? "polled" : "pollnone";
      const x = pAns(c.prac.id, m.id);
      if (x !== undefined || !c.auto) return x;
      const sl = slotsOf(c.mi.id, m.id);
      return sl?.length ? (covers(sl, c.prac) ? "auto-yes" : "auto-no") : undefined;
    };
    const counts = (c) => c.type !== "prac" || (!c.auto && !c.polling);   // 응답 완료 계산에 들어가는 칸
    const shown = curMi ? people.filter((m) => isTarget(curMi, m)) : people;
    const need = (m) => cols.filter((c) => counts(c) && !["x", "off"].includes(val(m, c)));
    const answered = (m) => need(m).filter((c) => val(m, c) !== undefined).length;
    const done = shown.filter((m) => answered(m) === need(m).length);
    const partial = shown.filter((m) => answered(m) > 0 && answered(m) < need(m).length);
    const none = shown.filter((m) => answered(m) === 0 && need(m).length);
    const maybes = shown.filter((m) => need(m).some((c) => val(m, c) === "maybe"));
    const pollCols = cols.filter((c) => c.polling);
    const pollPend = shown.filter((m) => pollCols.some((c) => val(m, c) === "pollnone"));
    const pollMins = [...new Map(pollCols.map((c) => [c.mi.id, c.mi])).values()];

    const status = !info ? `<span class="chip chip-gray">월말 응답 아직 열지 않음</span>`
      : info.is_open ? `<span class="chip chip-ok">월말 응답 받는 중${info.deadline ? " · " + fmtDate(info.deadline, { month: "long", day: "numeric", weekday: "short" }) + "까지" : ""}</span>`
      : `<span class="chip chip-gray">월말 응답 마감됨</span>`;
    const sepChips = mins.filter((x) => x.response_mode === "separate").map((x) =>
      `<span class="chip ${x.response_open ? "chip-solid" : "chip-gray"}">${esc(x.name)} 따로 받기${x.response_open ? (x.response_deadline ? " · " + md(x.response_deadline) + "까지" : "") : " · 마감"}</span>`).join("");
    const actions = curMi ? `<span>${curMi.response_mode === "monthly" ? `${monthLabel(month)} 월말 응답에 포함` : `따로 받기 · ${curMi.response_open ? "응답 받는 중" : "마감됨"}${curMi.response_deadline ? " · " + md(curMi.response_deadline) + "까지" : ""}`}</span>
        <a class="btn btn-ghost btn-sm" href="#ministry/${curMi.id}">응답 열기 · 마감 ›</a>`
      : !info
      ? `<label class="field x2-21">마감일<input class="input x2-22" type="date" id="dl" value="${addDays(sundays[0], -2)}"></label>
         <button type="button" class="btn btn-primary" id="openMonth">${monthLabel(month)} 응답 받기 열기</button>`
      : info.is_open
      ? `<label class="field x2-21">마감일<input type="date" id="dl" value="${info.deadline || ""}" class="input x-wa"></label>
         <button type="button" class="btn btn-ghost" id="saveDl">마감일 저장</button>
         <button type="button" class="btn btn-ghost" id="copyOpen">응답 안내 보내기</button>
         <button type="button" class="btn btn-danger" id="closeMonth">마감하기</button>`
      : `<button type="button" class="btn btn-ghost" id="reopen">다시 열기</button>`;

    // 왼쪽 선: 주일은 토 연습과, 사역 본 섬김은 그 연습과 한 묶음
    const lineAt = (i) => i === 0 || !(cols[i].type === "sun" || (cols[i].type === "min" && cols[i - 1]?.type === "prac")
      || ((cols[i].type === "sat" || cols[i].type === "act") && cols[i - 1]?.type === "act" && cols[i - 1].sun === cols[i].sun));
    const cell = (m, c, i) => {
      const v = val(m, c);
      const bl = lineAt(i) ? ` style="border-left:1px solid var(--line)"` : "";
      if (v === "x") return `<td class="a-off"${bl}><span class="small x2-16">대상 아님</span></td>`;
      if (v === "off") return `<td class="a-off"${bl} title="본 섬김이 '가능'일 때만 연습을 물어요"><span class="x2-16">–</span></td>`;
      if (v === "polled" || v === "pollnone") return `<td class="${v === "polled" ? "a-yes" : "a-none"} a-min"${bl}><span class="a-txt">${v === "polled" ? "응답" : "미응답"}</span></td>`;
      const auto = v === "auto-yes" || v === "auto-no";
      const b = v === true || v === "auto-yes" ? true : v === false || v === "auto-no" ? false : v === "maybe" ? "maybe" : undefined;
      const [cls, label, next] = b === true ? ["a-yes", "가능", auto ? "불가" : "미정"] : b === "maybe" ? ["a-maybe", "미정", "불가"] : b === false ? ["a-no", "불가", auto ? "가능" : "미응답"] : ["a-none", "–", "가능"];
      const rs = auto ? "" : rsCell(m, c);
      const key = c.type === "min" ? `data-sid="${c.svc.id}"` : c.type === "prac" ? `data-pid="${c.prac.id}"` : `data-date="${c.date}" data-kind="${kindOf(c)}"`;
      const what = c.type === "min" ? esc(c.mi.name) : c.type === "prac" ? esc(c.mi.name) + " 연습" : c.type === "sun" ? `${WK.name}` : c.type === "act" ? esc(ACT.s(c.code)) : `${ACT.dc("practice")} 연습`;
      return `<td class="${cls} ${!weekCol(c) ? "a-min" : ""} ${auto ? "a-auto" : ""}"${bl}${auto ? ` title="칠한 시간 기준 (누르면 직접 정해요)"` : ""}><button type="button" class="a-btn" data-mid="${m.id}" ${key} data-v="${b === undefined ? "" : b}"${auto ? ` data-auto="1"` : ""}
        aria-label="${esc(m.name)} ${md(c.day || c.date)} ${what} ${b === undefined ? "미응답" : label}${rs ? ` (사유: ${esc(rs)})` : ""}${auto ? " (칠한 시간 기준)" : ""}, 누르면 ${next}" ${rs ? `title="${esc(rs)}"` : ""}>${label}${rs ? `<small class="a-rs">${esc(rs)}</small>` : ""}</button></td>`;
    };
    const head = cols.map((c, i) => {
      const style = `${lineAt(i) ? "border-left:1px solid var(--line);" : ""}text-align:center`;
      if (c.type === "prac") return `<th class="th-min th-prac" style="${style}">${esc(curMi ? c.svc.label || c.mi.name : c.mi.name)} 연습<br><span class="small x-b">${c.prac
        ? `${mdw(c.prac.practice_date)} ${hm(c.prac.start_time)}` : "시간 취합 중"}</span></th>`;
      return `<th class="${c.type === "min" ? "th-min" : ""}" style="${style}">${c.type === "min"
        ? `${esc(curMi ? c.svc.label || c.mi.name : c.mi.name)}<br><span class="small x-b">${mdw(c.date)}${c.svc.start_time ? " " + hm(c.svc.start_time) : ""}</span>`
        : `${md(c.day || c.date)}<br><span class="small x-b">${c.type === "sat" ? `${ACT.dc("practice")} 연습` : c.type === "act" ? esc(ACT.s(c.code)) : `${WK.name}`}</span>`}</th>`;
    }).join("");
    const isYes = (v) => v === true || v === "auto-yes" || v === "polled";
    const isMaybe = (v) => v === "maybe";

    $("#content").innerHTML = `
      <div class="page-head">${monthNav("섬김 응답", month)}<div class="row">${status}${sepChips}</div></div>
      ${viewPills(multis, V.respView, month)}
      <section class="card bordered x-row x-wrap x-ac x-g10">${actions}</section>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
        <div class="card bordered"><span class="muted small">응답 완료</span><div class="x2-1">${done.length}<span class="muted x-14 x-b"> / ${shown.length}명</span></div></div>
        <div class="card bordered"><span class="muted small">응답 중</span><div class="x2-1">${partial.length}<span class="muted x-14 x-b">명</span></div></div>
        <div class="card bordered x-col x-g6"><span class="muted small">미응답 ${none.length + partial.length}명${pollCols.length ? ` · 연습 시간 미응답 ${pollPend.length}명` : ""}</span>
          <span style="font-size:13px;font-weight:600">${[...none, ...partial].map((m) => esc(m.name)).join(", ") || "없음"}</span>
          ${pollCols.length ? `<span class="small x-b"><span class="muted">연습 시간 (${esc(pollMins.map((x) => x.name).join(", "))}) ·</span> ${pollPend.map((m) => esc(m.name)).join(", ") || "모두 골랐어요"}</span>` : ""}
          ${maybes.length ? `<span class="small x-b"><span class="muted">미정 ${maybes.length}명 ·</span> ${maybes.map((m) => esc(m.name)).join(", ")}</span>` : ""}
          ${(none.length + partial.length + pollPend.length + maybes.length) ? `<button type="button" class="btn btn-soft btn-sm x-ss" id="copyNudge">독촉 보내기</button>` : ""}</div>
      </div>
      <p class="lead x-m0">칸을 누르면 리더십이 직접 바꿀 수 있어요 (가능 → 미정 → 불가 → 미응답). 미정 · 불가 칸의 작은 글씨는 사유예요.${curMi ? " 예배마다 따로 응답받아요." : singles.length ? " 보라색 칸은 사역이에요 — 따로 받는 사역도 여기서 함께 봐요. 예배가 2개 이상인 사역은 위 탭에서 봐요." : ""}</p>
      <div class="evaltable"><table class="resp-table">
        <thead><tr><th>이름</th><th>포지션</th>${head}${curMi ? "" : `<th class="x2-7">전할 말</th>`}</tr></thead>
        <tbody>${shown.map((m) => `<tr><td class="x2-41">${esc(m.name)}</td><td class="muted small x2-42">${esc(positionName(m.main_position))}</td>
          ${cols.map((c, i) => cell(m, c, i)).join("")}
          ${curMi ? "" : `<td class="small" style="max-width:220px">${esc(notes.find((n) => n.member_id === m.id)?.note || "")}</td>`}</tr>`).join("") || `<tr><td colspan="99" class="muted">응답 대상이 없어요.</td></tr>`}
        <tr class="x2-14"><td colspan="2" class="small x-b">가능 인원</td>
          ${cols.map((c, i) => { const mb = shown.filter((m) => isMaybe(val(m, c))).length; return `<td style="font-weight:600;color:var(--violet);${lineAt(i) ? "border-left:1px solid var(--line)" : ""}">${shown.filter((m) => isYes(val(m, c))).length}${mb ? `<small class="a-mbn">+미정 ${mb}</small>` : ""}</td>`; }).join("")}${curMi ? "" : "<td></td>"}</tr></tbody></table></div>
      ${cols.some((c) => c.type === "prac") ? `<p class="small muted" style="margin:-8px 0 0">사역 연습 칸은 본 섬김이 '가능'인 사람만 물어요. 점선 칸은 칠한 시간으로 자동 표시한 것이고, 누르면 직접 정할 수 있어요.</p>` : ""}
      ${info || mins.length ? `<a class="btn btn-primary x-ss" href="#lineup" id="goLineup">${curMi ? esc(curMi.name) : monthLabel(month)} 배치 ›</a>` : ""}`;

    bindMonthNav((n) => { V.month = addMonths(V.month, n); V.respView = "month"; renderRespondAdmin(); });
    $$("[data-view]").forEach((b) => b.addEventListener("click", () => { V.respView = b.dataset.view; renderRespondAdmin(); }));
    $$(".a-btn").forEach((b) => b.addEventListener("click", async () => {
      const cur = b.dataset.v;   // "true" | "false" | ""
      // 칠한 시간 기준 자동 칸은 누르면 반대로 직접 정함, 직접 정한 칸은 가능 → 불가 → 미응답(자동으로 돌아감)
      const next = b.dataset.auto ? cur !== "true" : nextAns(cur);
      let error;
      if (b.dataset.pid) {
        const key = { practice_id: b.dataset.pid, member_id: b.dataset.mid };
        ({ error } = next === null ? await sb.from("practice_answers").delete().match(key) : await sb.from("practice_answers").upsert({ ...key, ...ansRow2(next) }));
      } else if (b.dataset.sid) {
        const key = { service_id: b.dataset.sid, member_id: b.dataset.mid };
        ({ error } = next === null ? await sb.from("ministry_availability").delete().match(key) : await sb.from("ministry_availability").upsert({ ...key, ...ansRow2(next) }));
      } else {
        const key = { member_id: b.dataset.mid, date: b.dataset.date, kind: b.dataset.kind };
        ({ error } = next === null ? await sb.from("availability").delete().match(key) : await sb.from("availability").upsert({ ...key, ...ansRow2(next) }));
      }
      if (error) return toast("바꾸지 못했습니다");
      renderRespondAdmin();
    }));
    $("#goLineup")?.addEventListener("click", () => { V.lineupMonth = month; V.view = V.respView; V.sel = 0; });
    const openMsg = () => `[찬양팀] ${monthLabel(month)} 섬김 응답을 받고 있어요.\n${info?.deadline || $("#dl")?.value ? fmtDate(info?.deadline || $("#dl").value, { month: "long", day: "numeric", weekday: "short" }) + "까지 " : ""}${[ACT.n("practice"), ...[...new Set(slots.filter((x) => !["sat_practice", "sunday"].includes(x.kind)).map((x) => x.kind))].map((k) => ACT.n(k))].join("·")}·${WK.name} 예배${monthlyMins.length ? "·" + monthlyMins.map((x) => x.name).join("·") : ""} 가능 여부를 체크해 주세요.\n\n${location.origin}/me.html#respond`;
    $("#openMonth")?.addEventListener("click", async () => {
      const dl = $("#dl").value || null, msg = openMsg();
      const pr = await pushRow("open", [`open:${month}`], "정식 팀원 전체에게 '응답을 받고 있어요' 알림");
      modal({ title: `${monthLabel(month)} 응답 받기 열기`,
        body: `<p class="x-m0">${dl ? fmtDate(dl, { month: "long", day: "numeric", weekday: "short" }) + "까지 " : ""}${ACT.n("practice")}·${WK.name}${monthlyMins.length ? "·" + esc(monthlyMins.map((x) => x.name).join("·")) : ""} 가능 여부를 받아요.</p>${pr}${msgOnly(msg)}`,
        confirmLabel: "열기 · 복사",
        onConfirm: async (close) => {
          const push = pushChecked();
          const { error } = await sb.from("availability_months").insert({ month, deadline: dl, is_open: true });
          if (error) throw new Error("열지 못했습니다");
          await copyText(msg);
          const t = push ? await sendPush("open", { month }) : "";
          close(); toast(`${monthLabel(month)} 응답을 열었어요. 안내 문구를 복사했어요${t}`, 4000); renderRespondAdmin();
        } });
    });
    $("#saveDl")?.addEventListener("click", async () => {
      const { error } = await sb.from("availability_months").update({ deadline: $("#dl").value || null }).eq("month", month);
      toast(error ? "저장하지 못했습니다" : "마감일을 저장했어요"); renderRespondAdmin();
    });
    const people4open = () => (curMi && curMi.target_mode === "custom" ? shown : people);
    $("#copyOpen")?.addEventListener("click", () => openSend({
      title: `${monthLabel(month)} 응답 안내 보내기`, ctx: `open-info:${month}`, label: `${monthLabel(month)} 응답 안내`, url: curMi && curMi.response_mode === "separate" ? `/me.html#respond/min:${curMi.id}` : `/me.html#respond/month:${month}`,
      groups: [{ id: "all", label: "정식 팀원", people: people4open() }],
      push: () => ({ title: `${monthLabel(month)} 섬김 응답을 받고 있어요`, body: `${dlText(info?.deadline)} ${ACT.n("practice")}·${WK.name}${monthlyMins.length ? "·" + monthlyMins.map((x) => x.name).join("·") : ""} 가능 여부를 체크해 주세요`.trim() }),
      text: () => openMsg(),
    }));
    $("#copyNudge")?.addEventListener("click", () => {
      const what = curMi ? `${curMi.name} 섬김 응답` : `${monthLabel(month)} 섬김 응답`;
      const dl = curMi ? (curMi.response_mode === "separate" ? curMi.response_deadline : info?.deadline) : info?.deadline;
      const pdl = pollMins.map((x) => x.poll_deadline).filter(Boolean).sort()[0];
      const pname = pollMins.map((x) => x.name).join("·");
      openSend({
        title: "독촉 보내기", ctx: curMi ? `nudge-min:${curMi.id}` : `nudge:${month}`, label: `${what} 독촉`,
        url: (sel) => !sel.includes("resp") && !sel.includes("maybe") ? "/me.html#respond/poll:all" : curMi && curMi.response_mode === "separate" ? `/me.html#respond/min:${curMi.id}` : `/me.html#respond/month:${month}`,
        groups: [{ id: "resp", label: "섬김 응답 미응답", people: [...none, ...partial] }, { id: "maybe", label: "미정으로 응답", people: maybes }, { id: "poll", label: `${pname} 연습 시간 미응답`, people: pollPend }],
        push: (sel) => sel.length === 1 && sel[0] === "maybe" ? { title: `${what}에 미정이 남아 있어요`, body: `${dlText(dl)} 가능 · 불가로 정해 주세요`.trim() }
          : sel.includes("resp") && sel.includes("poll") ? { title: `${what} · 연습 시간이 아직 남아 있어요`, body: "체크 부탁드려요!" }
          : sel.includes("poll") ? { title: `${pname} 연습 시간을 아직 안 고르셨어요`, body: `${dlText(pdl)} 되는 칸을 눌러 주세요`.trim() }
          : { title: `${what}이 아직 남아 있어요`, body: `${dlText(dl)} 체크 부탁드려요!`.trim() },
        text: (sel, names) => sel.length === 1 && sel[0] === "maybe"
          ? `[찬양팀] ${namesNim(names)}\n${what}에 미정으로 남긴 칸이 있어요.${dl ? " " + dlText(dl) : ""} 가능 · 불가로 정해 주세요!\n\n${location.origin}/me.html#respond`
          : sel.length > 1
          ? `[찬양팀] ${namesNim(names)}\n아직 남은 응답이 있어요.\n· ${what}${dl ? ` (${dlText(dl)})` : ""}\n· ${pname} 연습 가능 시간${pdl ? ` (${dlText(pdl)})` : ""}\n체크 부탁드려요!\n\n${location.origin}/me.html#respond`
          : sel.includes("poll") ? `[찬양팀] ${namesNim(names)}\n${pname} 연습 가능 시간을 아직 안 칠하셨어요.${pdl ? " " + dlText(pdl) : ""} 부탁드려요!\n\n${location.origin}/me.html#respond`
          : `[찬양팀] ${namesNim(names)}\n${what}이 아직 남아 있어요.${dl ? " " + dlText(dl) : ""} 체크 부탁드려요!\n\n${location.origin}/me.html#respond`,
      });
    });
    const setOpen = async (open) => {
      const { error } = await sb.from("availability_months").update({ is_open: open }).eq("month", month);
      toast(error ? "바꾸지 못했습니다" : open ? "다시 열었어요" : "응답을 마감했어요"); renderRespondAdmin();
    };
    $("#closeMonth")?.addEventListener("click", () => modal({ title: `${monthLabel(month)} 응답 마감`, body: `<p class="x-m0">마감하면 팀원들이 더 이상 응답을 바꿀 수 없어요. 월말 응답에 포함된 사역도 함께 마감돼요. 필요하면 다시 열 수 있어요.</p>`,
      confirmLabel: "마감", onConfirm: async (close) => { close(); await setOpen(false); } }));
    $("#reopen")?.addEventListener("click", async () => {
      const pr = await pushRow("open", [`open:${month}`], "정식 팀원 전체에게 '응답을 받고 있어요' 알림");
      modal({ title: `${monthLabel(month)} 응답 다시 열기`, body: `<p class="x-m0">팀원들이 다시 응답을 바꿀 수 있어요.</p>${pr}`, confirmLabel: "다시 열기",
        onConfirm: async (close) => {
          const push = pushChecked();
          const { error } = await sb.from("availability_months").update({ is_open: true }).eq("month", month);
          if (error) throw new Error("바꾸지 못했습니다");
          const t = push ? await sendPush("open", { month }) : "";
          close(); toast(`다시 열었어요${t}`, 4000); renderRespondAdmin();
        } });
    });
  }

  // ================================================================ 배치표
  //  B = { month, view, cols: 이 탭 열, allCols: 이 달 전체 열(공개·횟수), hist, ans(m, col, "sun"|"sat") ... }
  //  열(col) = { key, type: "sun"|"min", date, title, sub, svc, ensure(), mi? }
  //  파트 탭: 인도·싱어(vocal) / 밴드(band) / 배치 현황(status). 추천은 파트 탭마다
  const XSVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
  const PART_NAME = { vocal: "인도·싱어", band: "밴드" };
  const partOfPos = (code) => (window.__allPositions || []).find((p) => p.code === code)?.kind === "band" ? "band" : "vocal";
  const partPositions = (part) => (window.__allPositions || []).filter((p) => partOfPos(p.code) === part);
  const weekKey = (d) => nextWorship(d);   // 그 주의 예배일 (사역은 같은 주말 주일과 같은 주로 셈)

  // 카톡 보고 문구 — 기본 자리가 비면 X, 기본을 넘는 자리는 채웠을 때만 (같은 포지션 2명은 인도 A, B / 밴드는 A·B)
  function lineupText(date, title, list) {
    const POS = window.__allPositions || [];
    const nm = (a) => S.members.find((m) => m.id === a.member_id)?.name || S.guests.find((g) => g.id === a.guest_id)?.name || a.former_name || "X";
    const of = (code) => list.filter((x) => x.position_code === code).sort((a, b) => a.slot - b.slot);
    const leads = of("leader");
    // 021: 기본 인원 0인 선택 포지션(어쿠스틱)은 채웠을 때만
    const band = POS.filter((p) => p.kind === "band" && (baseOf(p) > 0 || of(p.code).length)).sort((a, b) => a.sort_order - b.sort_order);
    const singers = of("singer");
    return [`📍${md(date)}${title ? " " + title : ""} 라인업`, `인도: ${leads.length ? leads.map(nm).join(", ") : "X"}`,
      `[${band.map((p) => POS_SHORT[p.code] || p.name).join(" ")}]`,
      band.map((p) => { const xs = of(p.code); return xs.length ? xs.map((a) => nm(a) + (a.is_band_master ? "*" : "")).join("·") : "X"; }).join(" "),
      "[싱어]", singers.length ? singers.map((a) => nm(a) + (a.is_singer_leader ? "*" : "")).join(" ") : "X"].join("\n");
  }

  // ---- 사역 연습 시간
  const pollSet = (mi, mid) => new Set((V.board?.polls || []).find((p) => p.ministry_id === mi.id && p.member_id === mid)?.slots || []);
  const hasPoll = (mi, mid) => (V.board?.polls || []).some((p) => p.ministry_id === mi.id && p.member_id === mid);
  const winOf = (p) => ({ d: p.practice_date, s: hm(p.start_time), e: hm(p.end_time) });
  const winText = (w) => `${mdw(w.d)} ${w.s}–${w.e}`;
  const sameWin = (a, b) => !!(a && b && a.d === b.d && a.s === b.s && a.e === b.e);
  const overlap = (a, b) => a.d === b.d && toMin(a.s) < toMin(b.e) && toMin(b.s) < toMin(a.e);
  // 이 열(예배)에 확정된 연습: 예배별(service_id) 또는 예배 1개 사역의 사역 전체 연습
  const practiceOf = (col) => col.type !== "min" ? null
    : (col.mi.ministry_practices || []).find((p) => p.service_id === col.svc.id) || (!col.mi.multi ? (col.mi.ministry_practices || []).find((p) => !p.service_id) : null) || null;
  const isPollCol = (col) => col.type === "min" && col.mi.practice_mode === "poll";
  function allWins(mi) {
    const len = mi.practice_minutes || 120, end = toMin(mi.poll_day_end), out = [];
    pollDays(mi).forEach((d) => { for (let t = toMin(mi.poll_day_start); t + len <= end; t += 30) out.push({ d, s: fromMin(t), e: fromMin(t + len) }); });
    return out;
  }
  const canWin = (mi, mid, w, set = pollSet(mi, mid)) => { for (let t = toMin(w.s); t < toMin(w.e); t += 30) if (!set.has(`${w.d} ${fromMin(t)}`)) return false; return true; };
  // 다른 예배의 확정 연습과 겹치는지 (그 예배에 배치된 경우만)
  function busyClash(mid, col, w) {
    return (V.board?.allCols || []).some((c) => c.key !== col.key && c.type === "min" && asgOf(c).some((a) => a.member_id === mid)
      && practiceOf(c) && overlap(winOf(practiceOf(c)), w));
  }
  const canPractice = (m, col, w) => !!w && hasPoll(col.mi, m.id) && canWin(col.mi, m.id, w) && !busyClash(m.id, col, w);

  async function renderLineupAdmin() {
    if (!V.lineupMonth) V.lineupMonth = defaultMonth();
    if (!V.basis) V.basis = S.settings?.rec_basis || "month";
    const month = V.lineupMonth;
    const sundays = sundaysOf(month);
    const histFrom = addDays(month, -7 * 13);
    const mins = await loadMonthMinistries(month);
    const multis = mins.filter((mi) => mi.multi);
    if (V.view !== "month" && !multis.some((mi) => mi.id === V.view)) V.view = "month";
    const minSids = mins.flatMap((mi) => mi.svs.map((s) => s.id));
    const pollIds = mins.filter((mi) => mi.practice_mode === "poll").map((mi) => mi.id);
    const [{ avail }, sv, hist, tm, mav, poll, pv] = await Promise.all([
      loadMonth(month),
      sb.from("services").select("*, assignments(*)").is("ministry_id", null).gte("service_date", sundays[0]).lte("service_date", sundays[sundays.length - 1]),
      sb.from("services").select("service_date, ministry_id, assignments(member_id)").gte("service_date", histFrom).lt("service_date", month),
      sb.from("team_meetings").select(/** @type {"meeting_date, practice_start, practice_end, practice_cancelled, activity_days(*)"} */ (`meeting_date, practice_start, practice_end, practice_cancelled${ACT.generic().some((r) => r.serve_required) ? ", activity_days(*)" : ""}`)).in("meeting_date", sundays.map((d) => addDays(d, -1))),
      minSids.length ? sb.from("ministry_availability").select("service_id, member_id, available, maybe").in("service_id", minSids) : { data: [] },
      pollIds.length ? sb.from("ministry_poll").select("ministry_id, member_id, slots").in("ministry_id", pollIds) : { data: [] },
      sb.rpc("practice_vote_board", { p_dates: sundays.map((d) => addDays(d, -1)) }),
    ]);
    const services = sv.data || [];
    // 023: 토요 연습 취소한 주는 '토 연습 불가 → 섬김 불가'를 쓰지 않음 · 바뀐 시간에 '불가'라고 한 사람은 경고만
    const satCancelled = (sun) => !!(tm.data || []).find((x) => x.meeting_date === addDays(sun, -1))?.practice_cancelled;
    const satVoteNo = (sun, mid) => { const v = (pv.data || []).find((x) => x.date === addDays(sun, -1)); return !!v && ["voting", "confirmed"].includes(v.state) && v.no.includes(mid); };
    const sunCols = sundays.map((d) => {
      const col = { key: d, type: "sun", date: d, title: `${md(d)} ${WK.name}` };
      Object.defineProperty(col, "svc", { get: () => services.find((s) => s.service_date === d) });
      col.ensure = async () => {
        if (col.svc) return col.svc;
        const { data, error } = await sb.from("services").insert({ service_date: d }).select("*, assignments(*)").single();
        if (error) throw new Error(`${WK.name}을 만들지 못했습니다`);
        services.push(data); return data;
      };
      return col;
    });
    const minCol = (mi, s) => ({ key: s.id, type: "min", date: s.service_date, mi, svc: s, ensure: async () => s,
      title: mi.multi ? s.label || mi.name : mi.name, sub: `${mdw(s.service_date)}${s.start_time ? " " + hm(s.start_time) : ""}` });
    const monthCols = [...sunCols, ...mins.filter((mi) => !mi.multi).map((mi) => minCol(mi, mi.svs[0]))]
      .sort((a, b) => a.date.localeCompare(b.date) || (a.type === "sun" ? 0 : 1) - (b.type === "sun" ? 0 : 1));
    const multiCols = multis.flatMap((mi) => mi.svs.map((s) => minCol(mi, s)));
    const curMi = multis.find((mi) => mi.id === V.view);
    const cols = curMi ? multiCols.filter((c) => c.mi.id === curMi.id) : monthCols;
    const mAns = (sid, mid) => ansV((mav.data || []).find((a) => a.service_id === sid && a.member_id === mid));
    if (V.boardKey !== `${month}|${V.view}`) { V.boardKey = `${month}|${V.view}`; V.sel = 0; V.picked = null; V.rec = null; V.recMsg = null; }
    V.board = {
      month, view: V.view, curMi, mins, multis, cols, allCols: [...monthCols, ...multiCols], services, hist: hist.data || [], meetings: tm.data || [],
      polls: poll.data || [],
      ans: (m, col, k) => col.type === "min"
        ? (k === "sun" ? (isTarget(col.mi, m) ? mAns(col.svc.id, m.id) : false) : undefined)
        : k === "sat" && satCancelled(col.date) ? true
        : k !== "sat" && k !== "sun" ? answerOf(avail, m.id, ACT.date(k, addDays(col.date, -1)), k)
        : answerOf(avail, m.id, k === "sat" ? addDays(col.date, -1) : col.date, k === "sat" ? "sat_practice" : "sunday"),
      // v41.4 가능해야 배치: 토요 연습 + 그 주에 열리는 새 활동 (취소 · 없음인 주는 빼요)
      needs: (col) => col.type !== "sun" ? [] : ["sat", ...ACT.needs(addDays(col.date, -1)).map((r) => r.code)
        .filter((c) => !["cancel", "no", "off"].includes(ACT.state((tm.data || []).find((x) => x.meeting_date === addDays(col.date, -1)), c, addDays(col.date, -1))))],
      satNo: (m, col) => col.type === "sun" && satVoteNo(col.date, m.id),
      satOff: (col) => col.type === "sun" && satCancelled(col.date),
      notTarget: (m, col) => col.type === "min" && !isTarget(col.mi, m),
      reload: renderLineupAdmin,
    };
    if (V.sel >= cols.length) V.sel = 0;
    drawBoard();
  }

  // ---- 공용 계산
  // v41.4 가능해야 배치 활동 중 v(false | "maybe")로 답한 첫 활동 이름 (토요 연습 → 새 활동 순)
  const needLabel = (k) => (k === "sat" ? `${ACT.dc("practice")} 연습` : ACT.s(k));
  const needAns = (B, m, col, v) => { const k = B.needs(col).find((x) => B.ans(m, col, x) === v); return k ? needLabel(k) : ""; };
  const asgOf = (col) => col.svc?.assignments || [];
  const atOf = (col, pos, slot) => asgOf(col).find((x) => x.position_code === pos && x.slot === slot);
  const memOf = (id) => S.members.find((m) => m.id === id);
  const guestOf = (id) => S.guests.find((g) => g.id === id);
  const posOfM = (m) => [m.main_position, ...extrasOf(m.id)];
  const lvOfAsg = (a) => (a.member_id ? skillOf(a.member_id, a.position_code) : 2);
  // 이 달 섬김 횟수 (주일 + 사역, 이 화면 밖의 탭 포함)
  const monthCount = (mid) => (V.board?.allCols || []).filter((c) => asgOf(c).some((a) => a.member_id === mid)).length;
  // 성비: 인도자 + 싱어 (정식 팀원 중 성별이 있는 사람)
  function sexOf(list) {
    let m = 0, f = 0, unknown = 0;
    list.filter((a) => a.member_id && (a.position_code === "leader" || partOfPos(a.position_code) === "vocal")).forEach((a) => {
      const g = memOf(a.member_id)?.gender; if (g === "m") m++; else if (g === "f") f++; else unknown++;
    });
    return { m, f, unknown };
  }
  function partAvg(list, part) {
    const xs = list.filter((a) => (a.member_id || a.guest_id) && (part === "vocal" ? a.position_code === "singer" : partOfPos(a.position_code) === "band"));
    return xs.length ? xs.reduce((s, a) => s + lvOfAsg(a), 0) / xs.length : null;
  }
  // 점검: part = "vocal" | "band" | "all"
  function colCheck(col, part) {
    const list = asgOf(col), out = [];
    const W = (t) => ({ t, c: "warn" }), O = (t) => ({ t, c: "ok" }), N = (t) => ({ t, c: "" });
    const has = list.some((a) => a.member_id || a.guest_id);
    if (part !== "band") {
      const lead = list.some((a) => a.position_code === "leader"), singers = list.filter((a) => a.position_code === "singer");
      if (!lead && !singers.length) out.push(N(part === "all" ? "인도·싱어 비어 있음" : "비어 있음"));
      else {
        if (!lead) out.push(W("인도자 공석"));
        out.push(singers.length ? N(`싱어 ${singers.length}명`) : W("싱어 없음"));
        if (singers.length && !singers.some((a) => a.is_singer_leader)) out.push(W("싱어 리더 미지정"));
        const sx = sexOf(list);
        if (sx.m + sx.f >= 2) out.push(sx.m === 0 ? W(`남 없음 · 여 ${sx.f}`) : sx.f === 0 ? W(`여 없음 · 남 ${sx.m}`) : N(`남 ${sx.m} · 여 ${sx.f}`));
        if (sx.unknown) out.push(N(`성별 미입력 ${sx.unknown}`));
        const av = partAvg(list, "vocal"); if (av !== null) out.push(N(`싱어 숙련도 ${av.toFixed(1)}`));
      }
    }
    if (part !== "vocal") {
      const band = partPositions("band");
      // 공석은 기본 자리만 셈 (기본을 넘는 자리는 비어 있어도 괜찮음)
      const empty = band.reduce((n, p) => n + Array.from({ length: baseOf(p) }, (_, k) => !atOf(col, p.code, k + 1)).filter(Boolean).length, 0);
      const total = band.reduce((n, p) => n + baseOf(p), 0);
      const bl = list.filter((a) => partOfPos(a.position_code) === "band");
      if (!bl.length) out.push(N(part === "all" ? "밴드 비어 있음" : "비어 있음"));
      else {
        out.push(empty ? W(`밴드 공석 ${empty}`) : O("밴드 모두 채움"));
        if (!bl.some((a) => a.is_band_master)) out.push(W("밴드 마스터 미지정"));
        const av = partAvg(list, "band"); if (av !== null) out.push(N(`밴드 숙련도 ${av.toFixed(1)}`));
      }
      void total;
    }
    if (part === "all" && isPollCol(col) && has) out.push(practiceOf(col) ? O("연습 확정") : W("연습 미정"));
    return out;
  }
  const issuesOf = (col, part) => colCheck(col, part).filter((x) => x.c === "warn").length;
  // 주일 연속 섬김 (사역은 같은 주말 주일과 같은 주로 셈)
  function streakAt(mid, date) {
    const B = V.board;
    const weeks = new Set([...B.allCols.filter((c) => asgOf(c).some((a) => a.member_id === mid)).map((c) => weekKey(c.date)),
      ...B.hist.filter((h) => (h.assignments || []).some((a) => a.member_id === mid)).map((h) => weekKey(h.service_date))]);
    let n = 0, d = weekKey(date);
    while (weeks.has(d)) { n++; d = addDays(d, -7); }
    return n;
  }
  function reasonFor(col, a) {
    if (!a.member_id) return "";
    const st = streakAt(a.member_id, col.date);
    if (st >= 2) return `<span class="lu-why warn">${st}주 연속</span>`;
    const n = V.board.allCols.filter((c) => c.date <= col.date && asgOf(c).some((x) => x.member_id === a.member_id)).length;
    return `<span class="lu-why">이번 달 ${n}회째</span>`;
  }

  // 배치 표(이미지) 한 줄 = 예배 하나. 배치가 있는 예배만
  function tableRows(cols, multiTab) {
    const nm = (a) => { const m = memOf(a.member_id), g = guestOf(a.guest_id);
      return m ? m.name : g ? `${g.name}(G)` : a.former_name ? `${a.former_name}${a.is_guest ? "(G)" : ""}` : "—"; };
    return cols.filter((c) => asgOf(c).length).map((c) => {
      const list = asgOf(c);
      const cell = (code) => list.filter((a) => a.position_code === code).sort((x, y) => x.slot - y.slot).map((a) => ({ n: nm(a), b: !!(a.is_singer_leader || a.is_band_master) }));
      return { date: LTABLE.korDate(c.date), sub: c.type === "min" ? (multiTab ? (c.svc.label || c.mi.name) : c.mi.name) : "", green: c.type === "min" && !multiTab,
        cells: Object.fromEntries(LTABLE.COLS.map(([k]) => [k, cell(k)])) };
    });
  }

  function drawBoard() {
    const B = V.board;
    const POS = window.__allPositions || [];
    const cols = B.cols, part = V.part;
    const canPlace = (who, pos) => {
      if (who?.startsWith?.("g:")) return !!guestOf(who.slice(2))?.positions.includes(pos);
      const m = memOf(who); return !!m && (isObs(m) || posOfM(m).includes(pos));   // 021: 예배MC · 교역자는 어느 자리든
    };
    const active = V.drag?.who || V.picked;
    // 공개: 이 달 전체(주일 · 사역 · 수련회)
    const withAsg = B.allCols.filter((c) => asgOf(c).length);
    const pubN = withAsg.filter((c) => c.svc.status === "published").length;
    const published = withAsg.length > 0 && pubN === withAsg.length;
    const viewN = cols.filter((c) => asgOf(c).length);
    const selCol = cols[V.sel] || cols[0];

    const head = `<div class="page-head">${monthNav("배치표", B.month)}
        <div class="row">
          <span class="small muted x-b">${published ? "이 달 전체 공개됨" : pubN ? `일부 공개 (${pubN}/${withAsg.length}${B.mins.length ? " · 사역 포함" : ""})` : "멤버에게 안 보여요"}</span>
          <div class="seg" id="luPub" role="group" aria-label="이 달 배치표 공개 여부">
            <button type="button" data-v="on" aria-pressed="${published}">전체 공개</button><button type="button" data-v="off" aria-pressed="${!pubN}">비공개</button></div>
          <button type="button" class="btn btn-ghost" id="luClear">${B.curMi ? esc(B.curMi.name) + " " : ""}비우기</button>
          ${pubN ? `<button type="button" class="btn btn-primary" id="luPublish">공개 문구 복사</button>` : ""}</div></div>
      ${viewPills(B.multis, B.view, B.month)}
      <div class="tabs" role="tablist" id="partTabs">${[["vocal", "인도·싱어"], ["band", "밴드"], ["status", "배치 현황"]].map(([k, l]) => {
        const n = k === "status" ? 0 : cols.reduce((s, c) => s + issuesOf(c, k), 0);
        return `<button type="button" role="tab" data-part="${k}" aria-selected="${part === k}">${l}${n ? ` <span class="tab-badge">점검 ${n}</span>` : ""}</button>`;
      }).join("")}</div>`;

    if (part === "status") {
      const tRows = tableRows(cols, !!B.curMi);
      const tTitle = B.curMi ? `${B.curMi.name} 배치표` : `${monthLabel(B.month)} 배치표`;
      $("#content").innerHTML = `${head}
        <section class="lt-card" aria-label="배치 표">
          <div class="lt-head"><h2>${B.curMi ? esc(B.curMi.name) + " 배치" : monthLabel(B.month) + " 전체 배치"}</h2>
            <span class="small muted">굵은 이름 = 싱어 리더·밴드 마스터 · X = 공석 · (G) = 객원${B.curMi ? "" : " · 초록 = 사역"}</span>
            <span class="x-f1"></span>
            ${tRows.length ? `<button type="button" class="btn btn-ink" id="luImg">${ICON.download}이미지로 저장</button>` : ""}</div>
          ${tRows.length ? LTABLE.html(tRows) : `<div class="empty">아직 배치한 예배가 없어요.</div>`}
          ${!B.curMi && B.multis.length ? `<p class="small muted x-m0">${esc(B.multis.map((x) => x.name).join(", "))}은(는) 위 탭에서 따로 표로 저장해요.</p>` : ""}
        </section>
        <div class="row x-sb"><p class="lead x-m0">예배별로 점검 · 카톡 라인업 복사 · 공개를 해요.</p>
          ${viewN.length ? `<button type="button" class="btn btn-soft" id="luCopyAll">라인업 전체 복사</button>` : ""}</div>
        <div class="stcards">${cols.map((c, ci) => {
          const list = asgOf(c), pub = c.svc?.status === "published";
          const nm1 = (a) => { const n = memOf(a.member_id)?.name || guestOf(a.guest_id)?.name || a.former_name || "—";
            return esc(n) + (a.guest_id || a.is_guest ? "(G)" : "") + (a.is_singer_leader || a.is_band_master ? "*" : ""); };
          // 같은 포지션 여러 명: 인도 A, B / 밴드 일렉 A·B · 비면 X
          const nm = (pos, sep = ", ") => { const xs = list.filter((a) => a.position_code === pos).sort((a, b) => a.slot - b.slot); return xs.length ? xs.map(nm1).join(sep) : `<span class="x">X</span>`; };
          const singers = list.filter((a) => a.position_code === "singer").sort((a, b) => a.slot - b.slot).map(nm1);
          const pr = practiceOf(c);
          return `<article class="stcard ${c.type === "min" ? "min" : ""}">
            <div class="row" style="justify-content:space-between;align-items:flex-start"><div><b class="x2-12">${esc(c.title)}</b>${c.type === "min" ? ` <span class="chip chip-violet">사역</span>` : ""}
              <div class="small muted">${c.type === "min" ? c.sub : `${hm(sunTime(c.svc, S.settings)[0])} · ${ACT.n("practice")} ${md(ACT.date("practice", addDays(c.date, -1)))}`}</div></div>
              <button type="button" class="lu-pub" data-pub="${ci}" aria-pressed="${pub}" ${list.length || pub ? "" : "disabled"}>${pub ? "공개" : "비공개"}</button></div>
            <dl class="stl"><dt>인도</dt><dd>${nm("leader")}</dd><dt>싱어</dt><dd>${singers.join(" · ") || `<span class="x">X</span>`}</dd>
              <dt>밴드</dt><dd>${partPositions("band").filter((p) => baseOf(p) > 0 || list.some((a) => a.position_code === p.code)).map((p) => `${POS_SHORT[p.code] || p.name} ${nm(p.code)}`).join(" · ")}</dd>
              ${isPollCol(c) || (c.type === "min" && pr) ? `<dt>연습</dt><dd>${pr ? winText(winOf(pr)) : V.sugg[c.key] ? `미정 <span class="small muted">(추천 ${winText(V.sugg[c.key])})</span>` : "미정"}</dd>` : ""}</dl>
            <div class="row x2-4">${colCheck(c, "all").map((x) => `<span class="pill ${x.c}">${esc(x.t)}</span>`).join("")}</div>
            ${list.length ? `<button type="button" class="btn btn-ghost btn-sm x-ss" data-copy="${ci}">라인업 복사</button>` : ""}
          </article>`;
        }).join("")}</div>`;
      bindBoardEvents({ canPlace, published });
      $("#luImg")?.addEventListener("click", async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try {
          const blob = await LTABLE.png(tRows, tTitle);
          const r = await LTABLE.save(blob, `${tTitle}.png`);
          if (r !== "cancel") toast(r === "shared" ? "이미지를 공유했어요" : `${tTitle}.png를 저장했어요`);
        } catch { toast("이미지를 만들지 못했어요"); }
        b.disabled = false;
      });
      return;
    }

    // ---- 파트 탭
    const PP = partPositions(part);
    const counts = {};
    S.members.forEach((m) => { const n = monthCount(m.id); if (n) counts[m.id] = n; });
    const headCols = cols.map((col, i) => {
      const n = servingMembers().filter((m) => B.ans(m, col, "sun") === true).length;
      const has = asgOf(col).length > 0, pub = col.svc?.status === "published";
      const time = col.type === "sun" ? sunTime(col.svc, S.settings)[0] : col.svc?.start_time;
      const pr = practiceOf(col), sg = V.sugg[col.key];
      const prac = isPollCol(col) ? (pr ? `<span class="pchip ok">연습 ${md(pr.practice_date)} ${hm(pr.start_time)} 확정</span>`
        : sg ? `<span class="pchip sug">추천 연습 ${md(sg.d)} ${sg.s}</span>` : `<span class="pchip warn">연습 미정</span>`)
        : col.type === "min" && pr ? `<span class="pchip ok">연습 ${md(pr.practice_date)} ${hm(pr.start_time)}</span>`
        : B.satOff(col) ? `<span class="pchip">${ACT.dc("practice")} 연습 없음 · 당일 ${ACT.s("rehearsal")}</span>` : "";
      return `<div class="lu-date ${V.sel === i ? "on" : ""} ${col.type === "min" ? "min" : ""}"><button type="button" class="lu-sel" data-sel="${i}">
          <b>${esc(col.title)}${col.type === "min" && !B.curMi ? ` <i class="mtag">사역</i>` : ""}</b><span>${col.type === "min" ? col.sub : (time ? hm(time) : "")} · 가능 ${n}명</span>${prac}</button>
        <button type="button" class="lu-pub" data-pub="${i}" aria-pressed="${pub}" ${has || pub ? "" : "disabled"} title="${pub ? "누르면 비공개" : has ? "누르면 공개" : "배치한 뒤 공개할 수 있어요"}">${pub ? "공개" : "비공개"}</button></div>`;
    }).join("");

    const chipHTML = (a, p, col) => {
      const m = a.member_id && memOf(a.member_id), g = a.guest_id && guestOf(a.guest_id);
      const name = m ? m.name : g ? g.name : a.former_name ? `${a.former_name} (${a.is_guest ? "객원" : "탈퇴"})` : "탈퇴한 멤버";
      const role = p.kind === "vocal" ? ["leader", "리더", a.is_singer_leader] : p.kind === "band" ? ["bm", "밴마", a.is_band_master] : null;
      const live = !!(m || g);
      return `<div class="lu-chip ${role && role[2] ? "role-on" : ""} ${a.recommended ? "rec" : ""} ${g ? "guest" : ""}" ${live ? `draggable="true"` : `style="cursor:default;opacity:.75"`} data-aid="${a.id}" ${m ? `data-who="${m.id}"` : g ? `data-who="g:${g.id}"` : ""} tabindex="0">
        <span class="nm">${esc(name)}</span>
        ${role && role[2] ? `<span class="rtag">${role[1]}</span>` : ""}
        <span class="lu-acts">${role && live ? `<button type="button" class="lu-role" data-role="${role[0]}" aria-pressed="${role[2]}">${role[2] ? role[1] + " 해제" : role[1] + " 지정"}</button>` : ""}
          <button type="button" class="lu-x" data-remove aria-label="${esc(name)} 빼기">${XSVG}</button></span></div>`;
    };

    // 019: 기본 자리는 늘, 기본을 넘는 자리(인도 2 · 싱어 5·6 · 일렉 2 …)는 열었거나 이미 채운 경우만
    const usedExtra = (p, slot) => cols.some((c) => atOf(c, p.code, slot));
    const extraSlots = PP.flatMap((p) => Array.from({ length: p.max_count - baseOf(p) }, (_, k) => ({ p, slot: baseOf(p) + k + 1 })));
    const extraOpen = !!(V.extraOpen || {})[part];
    //  추가 자리 하나를 채우면 그다음 추가 자리도 보여 줌 (싱어 5를 넣으면 싱어 6 칸이 열림)
    const showSlot = (p, slot) => slot <= baseOf(p) || extraOpen || usedExtra(p, slot) || (slot - 1 > baseOf(p) && usedExtra(p, slot - 1));
    const extraLabel = (() => {
      const by = {}; extraSlots.forEach(({ p, slot }) => (by[p.code] ||= []).push(slot));
      return Object.entries(by).map(([c, ss]) => `${POS_SHORT[c] || positionName(c)} ${ss.join("·")}`).join(" · ");
    })();
    const extraHidden = extraSlots.filter(({ p, slot }) => !showSlot(p, slot)).length;
    const rows = PP.flatMap((p) => Array.from({ length: p.max_count }, (_, k) => k + 1).filter((slot) => showSlot(p, slot)).map((slot) => {
      const extra = slot > baseOf(p);
      const cells = cols.map((col, ci) => {
        const a = atOf(col, p.code, slot);
        const valid = active && canPlace(active, p.code);
        const base = `class="lu-cell ${a ? "" : "empty"} ${valid ? "valid" : ""} ${col.type === "min" ? "min" : ""} ${extra ? "extra" : ""}" data-ci="${ci}" data-pos="${p.code}" data-slot="${slot}"`;
        if (!a) return `<div ${base}><span>${valid ? "여기에 놓기" : extra ? "추가 자리" : "공석"}</span></div>`;
        const m = a.member_id && memOf(a.member_id), g = a.guest_id && guestOf(a.guest_id);
        let warn = "";
        if (m) {
          const dup = asgOf(col).filter((x) => x.member_id === m.id).length > 1;
          const pr = practiceOf(col), sg = V.sugg[col.key];
          warn = dup ? "같은 날 중복 배치" : B.notTarget(m, col) ? "응답 대상 아님" : B.ans(m, col, "sun") === false ? "불가로 응답함"
            : needAns(B, m, col, false) ? `${needAns(B, m, col, false)} 불가`
            : B.ans(m, col, "sun") === "maybe" ? "미정으로 응답함"
            : needAns(B, m, col, "maybe") ? `${needAns(B, m, col, "maybe")} 미정`
            : B.satNo(m, col) ? "바뀐 연습 시간 불가"
            : isPollCol(col) && pr && !canPractice(m, col, winOf(pr)) ? "연습 불가"
            : isPollCol(col) && !pr && sg && !canPractice(m, col, sg) ? "추천 연습 불가"
            : isPollCol(col) && !hasPoll(col.mi, m.id) ? "연습 시간 안 냄" : "";
        }
        const lvTxt = m ? `<b class="lvt l${skillOf(m.id, p.code)}">${LEVEL[skillOf(m.id, p.code)]}</b>` : g ? `<b class="lvt g">객원</b>` : "";
        const gTxt = part === "vocal" && m?.gender ? `<span class="gtag ${m.gender}">${GENDER[m.gender]}</span>` : "";
        const why = warn ? `<span class="lu-why warn">${warn}</span>` : a.recommended ? reasonFor(col, a)
          : m && streakAt(m.id, col.date) >= 3 ? `<span class="lu-why warn">${streakAt(m.id, col.date)}주 연속</span>` : "";
        return `<div ${base}>${chipHTML(a, p, col)}<div class="lu-meta">${lvTxt}${gTxt}${why}</div></div>`;
      }).join("");
      const sub = extra ? "추가 자리" : slot === 1 && p.max_count > 1 ? (p.max_count > baseOf(p) ? `기본 ${baseOf(p)} · 최대 ${p.max_count}` : `최대 ${p.max_count}명`) : "";
      return `<div class="lu-row ${slot === 1 ? "first" : ""} ${extra ? "extra" : ""}" data-row="${p.code}:${slot}"><div class="lu-label"><b>${esc(p.name)}${p.max_count > 1 ? " " + slot : ""}</b>${sub ? `<span>${sub}</span>` : ""}</div>${cells}</div>`;
    })).join("");
    const extraBar = extraSlots.length ? `<div class="lu-extra"><span class="small muted">기본 인원은 자동 추천이 채우고, <b>추가 자리</b>(${esc(extraLabel)})는 그 주에 필요할 때 직접 넣어요. 비어 있어도 공석으로 치지 않아요.</span>
        ${extraOpen ? `<button type="button" class="btn btn-ghost btn-sm" id="luExtra" data-open="0">추가 자리 접기</button>`
          : extraHidden ? `<button type="button" class="btn btn-soft btn-sm" id="luExtra" data-open="1">+ 추가 자리 열기</button>` : ""}</div>` : "";

    const foot = cols.map((col) => `<div class="lu-check">${colCheck(col, part).map((x) => `<span class="${x.c}">${esc(x.t)}</span>`).join("")}</div>`).join("");

    // ---- 후보: 이 파트 포지션이 있는 사람
    const order = posOrder();
    const inPart = (m) => posOfM(m).some((c) => partOfPos(c) === part);
    const cands = servingMembers().filter((m) => inPart(m) && !B.notTarget(m, selCol));
    const pool = cands.filter((m) => B.ans(m, selCol, "sun") !== false)
      .sort((a, b) => +(B.ans(b, selCol, "sun") === true) - +(B.ans(a, selCol, "sun") === true) || +(B.ans(b, selCol, "sun") === "maybe") - +(B.ans(a, selCol, "sun") === "maybe") || (order[a.main_position] ?? 99) - (order[b.main_position] ?? 99) || (counts[a.id] || 0) - (counts[b.id] || 0));
    const unavailable = cands.filter((m) => B.ans(m, selCol, "sun") === false);
    const selPr = practiceOf(selCol), selSg = V.sugg[selCol.key];
    const commonWith = (m) => {
      const team = asgOf(selCol).map((a) => a.member_id && memOf(a.member_id)).filter(Boolean).filter((x) => x.id !== m.id);
      return allWins(selCol.mi).filter((w) => [...team, m].every((x) => canPractice(x, selCol, w))).length;
    };
    const candHTML = (m) => {
      const placedHere = asgOf(selCol).find((x) => x.member_id === m.id);
      const placedPart = placedHere ? partOfPos(placedHere.position_code) : null;
      const sun = B.ans(m, selCol, "sun");
      const tags = [];
      if (sun === undefined) tags.push(`<span class="chip chip-warn">미응답</span>`);
      if (sun === false) tags.push(`<span class="chip chip-gray">불가</span>`);
      if (sun === "maybe") tags.push(`<span class="chip chip-warn">미정</span>`);
      B.needs(selCol).forEach((k) => { const x = B.ans(m, selCol, k);
        if (x === false || x === "maybe") tags.push(`<span class="chip chip-warn">${needLabel(k)} ${x === false ? "불가" : "미정"}</span>`); });
      if (B.satNo(m, selCol)) tags.push(`<span class="chip chip-warn">바뀐 시간 불가</span>`);
      if (placedPart === part) tags.push(`<span class="chip chip-violet">배치됨</span>`);
      else if (placedPart) tags.push(`<span class="chip chip-gray">${placedPart === "band" ? "밴드" : "싱어"} 배치</span>`);
      if (isPollCol(selCol) && !placedPart && sun !== false) {
        if (!hasPoll(selCol.mi, m.id)) tags.push(`<span class="chip chip-warn">시간 안 냄</span>`);
        else if (selPr) tags.push(canPractice(m, selCol, winOf(selPr)) ? `<span class="chip chip-ok">연습 ✓</span>` : `<span class="chip chip-warn">연습 불가</span>`);
        else { const n = commonWith(m); tags.push(n ? `<span class="chip chip-ok">연습 맞음 ${n}</span>` : `<span class="chip chip-warn">넣으면 연습 시간 없음</span>`); }
      }
      const pos = posOfM(m).filter((c) => partOfPos(c) === part).map((c) => `${POS_SHORT[c] || positionName(c)}${skillSet(m.id, c) ? " " + LEVEL[skillSet(m.id, c)] : ""}`).join(" · ");
      return `<div class="lu-cand ${V.picked === m.id ? "picked" : ""} ${placedPart ? "placed" : ""} ${sun === false ? "unavail" : ""}" draggable="true" data-who="${m.id}" data-nm="${esc(m.name)}" tabindex="0" role="button" aria-pressed="${V.picked === m.id}">
        <span class="x2-23"><b>${esc(m.name)}${part === "vocal" && m.gender ? ` <span class="gtag ${m.gender}">${GENDER[m.gender]}</span>` : ""}</b><span class="small muted">${pos}</span></span>
        ${tags.join("")}<b class="small x2-43">${counts[m.id] || 0}회</b></div>`;
    };
    const guests = S.guests.filter((g) => g.is_active && g.positions.some((c) => partOfPos(c) === part));
    // 021: 예배MC · 교역자 — 응답 · 자동 추천 없이 필요할 때 직접 넣음
    const observers = S.members.filter((m) => m.is_active && isObs(m)).sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name, "ko"));
    const obsHTML = (m) => {
      const placedHere = asgOf(selCol).find((x) => x.member_id === m.id);
      return `<div class="lu-cand guest ${V.picked === m.id ? "picked" : ""} ${placedHere ? "placed" : ""}" draggable="true" data-who="${m.id}" data-nm="${esc(m.name)}" tabindex="0" role="button" aria-pressed="${V.picked === m.id}">
        <span class="x2-23"><b>${esc(m.name)}</b><span class="small muted">어느 자리든</span></span>
        ${placedHere ? `<span class="chip chip-violet">배치됨</span>` : obsChip(m)}<b class="small x2-43">${counts[m.id] || 0}회</b></div>`;
    };
    const guestHTML = (g) => {
      const placed = asgOf(selCol).some((x) => x.guest_id === g.id);
      const key = "g:" + g.id;
      return `<div class="lu-cand guest ${V.picked === key ? "picked" : ""} ${placed ? "placed" : ""}" draggable="true" data-who="${key}" data-nm="${esc(g.name)}" tabindex="0" role="button" aria-pressed="${V.picked === key}">
        <span class="x2-23"><b>${esc(g.name)}</b><span class="small muted">${g.positions.map((c) => POS_SHORT[c] || positionName(c)).join(" · ")}${g.note ? " · " + esc(g.note) : ""}</span></span>
        ${placed ? `<span class="chip chip-violet">배치됨</span>` : `<span class="chip chip-gray">객원</span>`}</div>`;
    };
    const recN = cols.reduce((n, c) => n + asgOf(c).filter((a) => a.recommended && partOfPos(a.position_code) === part).length, 0);
    const recBar = `<div class="recbar">
        <div class="row"><button type="button" class="btn btn-primary" id="recRun">✦ ${PART_NAME[part]} 자동 추천</button>
          <button type="button" class="btn btn-soft" id="recAgain" ${recN ? "" : "disabled"}>다시 추천</button>
          <span class="small x-b">골고루 기준</span>
          <div class="seg" id="recBasis"><button type="button" data-v="month" aria-pressed="${V.basis === "month"}">이번 달</button><button type="button" data-v="quarter" aria-pressed="${V.basis === "quarter"}">최근 3개월</button></div></div>
        <div class="row small muted"><span><span class="lu-legend fix">이름</span> 직접 넣음</span><span><span class="lu-legend rec">이름</span> 추천</span>
          <button type="button" class="btn btn-ghost btn-sm" id="recClear" ${recN ? "" : "disabled"}>추천 삭제${recN ? ` (${recN})` : ""}</button></div>
      </div>${V.recMsg && V.recMsg.part === part ? `<div class="notice ${V.recMsg.warn ? "warn" : "ok"}" style="margin:0">${V.recMsg.text}</div>` : ""}`;

    $("#content").innerHTML = `${head}
      ${recBar}
      ${practicePanel(selCol)}
      ${extraBar}
      <div style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start">
        <section class="lu-board" aria-label="배치"><div class="lu-inner" style="--cols:${cols.length}">
          <div class="lu-row lu-head"><div class="lu-label muted small">포지션</div>${headCols}</div>
          ${rows}
          <div class="lu-row lu-foot"><div class="lu-label muted small">점검</div>${foot}</div>
        </div></section>
        <aside class="lu-pool ${V.drag?.from ? "drop" : ""}" id="luPool" aria-label="후보">
          <div><h2 class="x-h">${esc(selCol.title)} 후보</h2><span class="muted small">${PART_NAME[part]} 포지션 · 가능 응답 우선 · 이번 달 섬김 횟수(${WK.name}+사역)</span></div>
          <input class="search lu-q" id="luQ" type="search" placeholder="이름 찾기 · 초성도 (ㄱㅈㅎ)" value="${esc(LUQ.q)}" aria-label="후보 이름 찾기" autocomplete="off">
          <div class="x-col x-g6">${pool.map(candHTML).join("") || `<span class="muted small">가능한 팀원이 없어요</span>`}</div>
          ${unavailable.length ? `<div class="x2-24">
            <span class="small muted"><b class="x2-25">불가로 응답</b> · 일정이 바뀌었으면 끌어다 놓을 수 있어요</span>
            ${unavailable.map(candHTML).join("")}</div>` : ""}
          <div class="x2-24">
            <span class="small muted" style="display:flex;justify-content:space-between;align-items:center"><b class="x2-25">객원</b>
              <button type="button" class="btn btn-ghost btn-sm" id="guestAdd">+ 객원 추가</button></span>
            ${guests.map(guestHTML).join("") || `<span class="small muted">이 파트 객원이 없어요</span>`}</div>
          ${observers.length ? `<div class="x2-24">
            <span class="small muted"><b class="x2-25">예배MC · 교역자</b> · 응답 없이 필요할 때 직접 넣어요</span>
            ${observers.map(obsHTML).join("")}</div>` : ""}
        </aside>
      </div>
      <p class="small muted x-m0">이름표에 마우스를 올리면(폰은 한 번 누르면) ${part === "vocal" ? "싱어 리더" : "밴드 마스터"} 지정과 빼기 버튼이 나와요.</p>
      <details class="howrec"><summary>추천은 이렇게 해요</summary>
        <ol>
          <li><b>반드시 지켜요</b> — ${WK.name}은 ${ACT.n("practice")}·${WK.name} 모두 '가능', 사역은 그 예배 '가능'인 사람만. 본인 포지션(주·추가)만, 하루에 한 자리만. 직접 넣은 칸과 다른 파트 탭에 들어간 사람은 그대로 두고 이 파트의 빈 칸만 채워요.</li>
          <li><b>사역 연습</b> — 가능 시간을 취합하는 사역은 연습 시간이 서로 맞는 사람끼리 짜요. 연습이 확정됐으면 그 시간에 되는 사람만, 아직이면 연습 시간도 함께 골라 '추천 연습'으로 보여 줘요.</li>
          <li><b>점수로 골라요</b> (설정에서 순서 변경) — ${(S.settings?.rec_order || []).map((k, i) => `${"①②③④"[i]} ${{ skill: `실력 균형: 주마다 ${part === "vocal" ? "싱어" : "밴드"} 숙련도 평균을 비슷하게`, balance: `골고루: ${V.basis === "quarter" ? "최근 3개월" : "이번 달"} 섬김 횟수(${WK.name}+사역)가 적은 사람 먼저`, consecutive: `연속 감점: 2주 연속은 작게, 3주 이상은 크게 (같은 주말 ${WK.name}+사역은 한 번)`, gender: "성비: 인도자+싱어에 남녀 최소 1명씩, 되도록 반반" }[k]}`).join(" ")}. 주 포지션이 추가 포지션보다 앞서요.${part === "vocal" ? " 남녀 최소 1명씩은 순서와 상관없이 강하게 지켜요." : ""}</li>
          <li>싱어 리더·밴드 마스터와 객원은 추천하지 않아요. 직접 지정하세요.</li>
        </ol></details>`;
    luApplyQ();
    bindBoardEvents({ canPlace, published });
  }

  // 026: 배치표 후보 이름 찾기 (초성도) — 다시 그려도 찾던 말은 그대로
  const LUQ = { q: "" };
  function luApplyQ() {
    const pool = document.getElementById("luPool"); if (!pool) return;
    pool.querySelectorAll(".lu-cand[data-nm]").forEach((c) => { c.hidden = !!LUQ.q && !KO.match(c.dataset.nm, LUQ.q); });
  }
  document.addEventListener("input", (e) => { if (e.target.id === "luQ") { LUQ.q = e.target.value; luApplyQ(); } });

  // ---- 연습 시간 맞추기 패널 (가능 시간을 취합하는 사역 예배를 골랐을 때)
  function practicePanel(col) {
    if (!col || col.type !== "min") return "";
    const mi = col.mi, pr = practiceOf(col);
    if (mi.practice_mode !== "poll") {
      const list = (mi.ministry_practices || []).filter((p) => !p.service_id || p.service_id === col.svc.id);
      return list.length ? `<section class="ppanel"><b>${esc(col.title)} 연습</b> <span class="small muted">정해진 연습: ${list.map((p) => winText(winOf(p))).join(", ")}</span></section>` : "";
    }
    const team = asgOf(col).map((a) => a.member_id && memOf(a.member_id)).filter(Boolean);
    const noPaint = team.filter((m) => !hasPoll(mi, m.id));
    const painted = team.filter((m) => hasPoll(mi, m.id));
    const head = `<div class="row" style="align-items:baseline"><h2 style="font-size:16px;font-weight:600">${esc(col.title)} 연습 시간 맞추기</h2>
      <span class="small muted">연습 ${mi.practice_minutes % 60 ? `${Math.floor(mi.practice_minutes / 60)}시간 ${mi.practice_minutes % 60}분` : `${mi.practice_minutes / 60}시간`} · 지금 넣은 ${team.length}명이 고른 시간 (객원 제외)</span>
      ${mi.poll_open ? `<span class="chip chip-warn">취합 중</span>` : `<span class="chip chip-gray">취합 닫힘</span>`}</div>`;
    if (pr) {
      const cant = team.filter((m) => !canPractice(m, col, winOf(pr)));
      return `<section class="ppanel">${head}<div class="pconf"><b>${winText(winOf(pr))} 확정</b>
        <span class="${cant.length ? "warnt" : "okt"}">${cant.length ? "연습 불가: " + cant.map((m) => esc(m.name)).join(", ") : "넣은 사람 모두 가능해요"}</span>
        <button type="button" class="btn btn-ghost btn-sm" id="prUnconfirm" data-pid="${pr.id}">확정 풀기</button></div></section>`;
    }
    const days = pollDays(mi), times = pollTimes(mi);
    if (!days.length) return `<section class="ppanel">${head}<p class="small muted x-m0">후보 날짜가 없어요. <a href="#ministry/${mi.id}">사역 수정</a>에서 정해 주세요.</p></section>`;
    const wins = allWins(mi).filter((w) => painted.every((m) => canPractice(m, col, w)));
    const flex = (w) => servingMembers().filter((m) => col.mi && isTarget(mi, m) && V.board.ans(m, col, "sun") === true && canPractice(m, col, w)).length;
    const sg = V.sugg[col.key];
    const top = wins.map((w) => ({ w, f: flex(w), s: sameWin(w, sg) })).sort((a, b) => +b.s - +a.s || b.f - a.f || a.w.d.localeCompare(b.w.d) || a.w.s.localeCompare(b.w.s))
      .reduce((acc, x) => (acc.length < 4 && !acc.some((y) => y.w.d === x.w.d && Math.abs(toMin(y.w.s) - toMin(x.w.s)) < 60) ? acc.concat([x]) : acc), []);
    const blockers = !wins.length && painted.length > 1 ? painted.filter((m) => allWins(mi).some((w) => painted.filter((x) => x !== m).every((x) => canPractice(x, col, w)))) : [];
    const max = Math.max(1, painted.length);
    const n = (d, t) => painted.filter((m) => pollSet(mi, m.id).has(`${d} ${t}`)).length;
    const heat = `<div class="pheat2" style="grid-template-columns:84px repeat(${times.length}, minmax(20px,1fr));min-width:${84 + times.length * 22}px">
        <span></span>${times.map((t) => `<span class="h">${t.endsWith(":00") ? +t.slice(0, 2) : ""}</span>`).join("")}
        ${days.map((d) => `<span class="d">${mdw(d)}</span>${times.map((t) => {
          const k = n(d, t), all = painted.length && k === painted.length, inSg = sg && sg.d === d && toMin(t) >= toMin(sg.s) && toMin(t) < toMin(sg.e);
          return `<span class="c ${all ? "all" : k ? "some" : ""} ${inSg ? "sg" : ""}" title="${mdw(d)} ${t} · ${k}/${painted.length}명${k ? ": " + esc(painted.filter((m) => pollSet(mi, m.id).has(`${d} ${t}`)).map((m) => m.name).join(", ")) : ""}">${k || ""}</span>`;
        }).join("")}`).join("")}</div>`;
    void max;
    return `<section class="ppanel">${head}
      <div class="pgrid"><div style="overflow-x:auto;flex:1 1 460px;min-width:0">${heat}</div>
        <div class="pwins"><b class="small">넣은 사람이 모두 되는 시간</b>
          ${top.map((x) => `<div class="pwin ${x.s ? "sug" : ""}"><span style="flex:1;min-width:0"><b>${winText(x.w)}</b><br><span class="small muted">${x.s ? "추천 · " : ""}이 시간 되는 후보 ${x.f}명</span></span>
            <button type="button" class="btn ${x.s ? "btn-primary" : "btn-soft"} btn-sm" data-win="${x.w.d}|${x.w.s}|${x.w.e}">확정</button></div>`).join("")}
          ${wins.length > top.length ? `<span class="small muted">외 ${wins.length - top.length}개 시간도 모두 가능해요</span>` : ""}
          ${!painted.length ? `<div class="note-box small">아직 넣은 사람이 없어요. 후보 옆 '연습 맞음 n'을 보고 넣거나, 자동 추천을 돌리면 연습 시간까지 같이 골라요.</div>`
            : !wins.length ? `<div class="notice warn x-m0">지금 넣은 사람끼리 겹치는 시간이 없어요.${blockers.length ? " 이 중 한 명을 빼면 맞아요: " + blockers.map((m) => esc(m.name)).join(", ") : ""}</div>` : ""}
          ${noPaint.length ? `<span class="small" style="color:var(--warn);font-weight:600">시간 안 낸 사람: ${noPaint.map((m) => esc(m.name)).join(", ")}</span>` : ""}
        </div></div></section>`;
  }

  async function confirmPractice(col, w) {
    const mi = col.mi;
    const text = `[찬양팀] ${mi.name}${mi.multi ? " " + (col.svc.label || "") : ""} 연습 안내\n${fmtDate(w.d, { month: "long", day: "numeric", weekday: "short" })} ${w.s}–${w.e}에 모여요.\n\n${location.origin}/me.html`;
    const n = asgOf(col).filter((a) => a.member_id).length;
    const pr = await pushRow("practice", [], `${esc(col.title)}에 넣은 ${n}명에게 '연습 시간이 정해졌어요' 알림`);
    modal({ title: "연습 시간 확정", body: `<p class="x-m0"><b>${esc(col.title)}</b> 연습을 <b>${winText(w)}</b>로 확정할까요? 멤버 화면에 바로 보여요.</p>${pr}${msgOnly(text)}`,
      confirmLabel: "확정 · 복사",
      onConfirm: async (close) => {
        const push = pushChecked();
        const { data: np, error } = await sb.from("ministry_practices").insert({ ministry_id: mi.id, service_id: col.svc.id, practice_date: w.d, start_time: w.s, end_time: w.e }).select("id").single();
        if (error) throw new Error("연습을 저장하지 못했습니다");
        // 모든 예배의 연습이 정해지면 취합을 닫음
        const done = new Set([...(mi.ministry_practices || []).map((p) => p.service_id), col.svc.id]);
        if (mi.poll_open && mi.svs.every((s) => done.has(s.id))) await sb.from("ministries").update({ poll_open: false }).eq("id", mi.id);
        await copyText($("#mMsg").textContent);
        const t = push ? await sendPush("practice", { practice_id: np.id }) : "";
        delete V.sugg[col.key];
        close(); toast(`연습을 확정했어요. 안내 문구를 복사했어요${t}`, 4000); V.board.reload();
      } });
  }

  async function placeOn(who, col, pos, slot, fromAid) {
    try {
      const s = await col.ensure();
      const target = (s.assignments || []).find((x) => x.position_code === pos && x.slot === slot);
      if (fromAid && target?.id === fromAid) return;
      if (fromAid) { const { error } = await sb.from("assignments").delete().eq("id", fromAid); if (error) throw error; }
      if (target) { const { error } = await sb.from("assignments").delete().eq("id", target.id); if (error) throw error; }
      const row = { service_id: s.id, position_code: pos, slot, recommended: false, ...(who.startsWith("g:") ? { guest_id: who.slice(2) } : { member_id: who }) };
      const { error } = await sb.from("assignments").insert(/** @type {any} */ (row));
      if (error) throw new Error(error.message);
    } catch (e) { toast(e.message?.includes("포지션") ? e.message : "배치하지 못했습니다", 3500); }
    V.drag = null; V.picked = null;
    await V.board.reload();
  }

  function bindBoardEvents({ canPlace, published }) {
    const B = V.board;
    const root = $("#content");
    const col = (el) => B.cols[+el.dataset.ci];
    bindMonthNav((n) => { V.lineupMonth = addMonths(V.lineupMonth, n); V.view = "month"; V.picked = null; V.rec = null; V.recMsg = null; V.sugg = {}; renderLineupAdmin(); });
    root.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { V.view = b.dataset.view; renderLineupAdmin(); }));
    root.querySelectorAll("[data-part]").forEach((b) => b.addEventListener("click", () => { V.part = b.dataset.part; V.picked = null; drawBoard(); }));
    root.querySelectorAll("[data-sel]").forEach((b) => b.addEventListener("click", () => { V.sel = +b.dataset.sel; drawBoard(); }));

    // 카톡 라인업 복사
    const titleOf = (c) => c.type === "min" ? (c.mi.multi ? `${c.mi.name} ${c.svc.label || ""}`.trim() : c.mi.name) : "";
    const textOf = (c) => lineupText(c.date, titleOf(c), asgOf(c));
    root.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
      const c = B.cols[+b.dataset.copy];
      toast((await copyText(textOf(c))) ? `${c.title} 라인업을 복사했어요` : "복사하지 못했어요");
    }));
    $("#luCopyAll")?.addEventListener("click", async () => {
      const text = B.cols.filter((c) => asgOf(c).length).map(textOf).join("\n\n");
      toast((await copyText(text)) ? "라인업을 복사했어요" : "복사하지 못했어요");
    });

    // 공개
    const minNames = [...new Set(B.allCols.filter((c) => c.type === "min" && asgOf(c).length).map((c) => c.mi.name))];
    const pubMsg = `[찬양팀] ${monthLabel(B.month)} 배치표가 나왔어요${minNames.length ? ` (${minNames.join("·")} 포함)` : ""}. 확인 부탁드려요!\n\n${location.origin}/me.html#lineup`;
    $("#luPublish")?.addEventListener("click", () => copyText(pubMsg).then((ok) => toast(ok ? "공개 문구를 복사했어요" : "복사하지 못했어요")));
    const unpublish = (targets, label) => modal({
      title: `${label} 비공개로 바꾸기`,
      body: `<p class="x-m0">멤버 화면 배치표와 홈의 '나의 섬김'에서 바로 사라져요. 배치 내용은 그대로 남고, 언제든 다시 공개할 수 있어요.</p>`,
      confirmLabel: "비공개로 바꾸기", danger: true,
      onConfirm: async (close) => {
        const { error } = await sb.from("services").update({ status: "draft", published_at: null }).in("id", targets.map((s) => s.id));
        if (error) throw new Error("바꾸지 못했습니다");
        close(); toast(`${label} 비공개로 바꿨어요`); B.reload();
      },
    });
    const pubLabel = (c) => c.type === "sun" ? `${md(c.date)} ${WK.name}` : c.mi.multi ? `${c.mi.name} ${c.svc.label || ""}`.trim() : c.mi.name;
    root.querySelectorAll("[data-pub]").forEach((b) => b.addEventListener("click", async () => {
      const c = B.cols[+b.dataset.pub], s = c.svc; if (!s) return;
      if (s.status === "published") return unpublish([s], c.title);
      const miss = colCheck(c, "all").filter((x) => x.c === "warn").map((x) => x.t);
      const pr = await pushRow("lineup", [`lineup:${s.id}`], "팀원 전체에게 · 배치된 사람은 내 섬김이 함께 가요");
      modal({ title: `${c.title} 공개`, body: `<p class="x-m0">멤버 화면 배치표와 홈에 바로 보여요.</p>${miss.length ? `<div class="notice warn x-m0">${esc(miss.join(", "))}</div>` : ""}${pr}`,
        confirmLabel: "공개하기",
        onConfirm: async (close) => {
          const push = pushChecked();
          const { error } = await sb.from("services").update({ status: "published", published_at: new Date().toISOString() }).eq("id", s.id);
          if (error) throw new Error("공개하지 못했습니다");
          const t = push ? await sendPush("lineup", { service_ids: [s.id], label: pubLabel(c) }) : "";
          close(); toast(`${c.title} 공개했어요${t}`, 4000); B.reload();
        } });
    }));
    $("#luPub").addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.v === "off") {
        const on = B.allCols.map((c) => c.svc).filter((s) => s?.status === "published");
        if (!on.length) return;
        return unpublish(on, `${monthLabel(B.month)} 배치표 전체`);
      }
      if (published) return;
      const targetCols = B.allCols.filter((c) => asgOf(c).length);
      if (!targetCols.length) return toast("배치한 칸이 없어요");
      const issues = targetCols.map((c) => { const w = colCheck(c, "all").filter((x) => x.c === "warn").map((x) => x.t); return w.length ? `<li>${esc(c.title)} · ${esc(w.join(", "))}</li>` : ""; }).join("");
      const recLeft = targetCols.reduce((n, c) => n + asgOf(c).filter((a) => a.recommended).length, 0);
      const pr = await pushRow("lineup", targetCols.map((c) => `lineup:${c.svc.id}`), "팀원 전체에게 '배치표가 나왔어요' · 배치된 사람은 내 섬김이 함께 가요");
      modal({
        title: `${monthLabel(B.month)} 배치표 전체 공개`,
        body: `<p class="x-m0">${WK.name} ${targetCols.filter((c) => c.type === "sun").length}주${minNames.length ? ` + 사역(${esc(minNames.join(", "))})` : ""}을 한 번에 공개해요. 멤버 화면 배치표와 홈에 바로 보여요.</p>
          ${issues ? `<div class="notice warn x-m0">확인해 주세요<ul class="x-ul x-lh">${issues}</ul></div>` : ""}
          ${recLeft ? `<p class="small muted x-m0">추천으로 들어간 ${recLeft}칸도 그대로 공개돼요.</p>` : ""}
          ${pr}${msgOnly(pubMsg)}`,
        confirmLabel: "공개하고 문구 복사",
        onConfirm: async (close) => {
          const push = pushChecked();
          const { error } = await sb.from("services").update({ status: "published", published_at: new Date().toISOString() }).in("id", targetCols.map((c) => c.svc.id));
          if (error) throw new Error("공개하지 못했습니다");
          await copyText(pubMsg);
          const t = push ? await sendPush("lineup", { service_ids: targetCols.map((c) => c.svc.id), month: B.month }) : "";
          close(); toast(`공개했어요. 카톡 문구를 복사했어요${t}`, 4000); B.reload();
        },
      });
    });
    $("#luClear")?.addEventListener("click", () => {
      const label = B.curMi ? `${B.curMi.name} 배치` : `${monthLabel(B.month)} ${WK.name}·사역 배치`;
      modal({
        title: `${label} 비우기`, body: `<p class="x-m0">이 탭의 모든 배치를 지워요${B.curMi ? "" : " (예배 2개 이상인 사역 탭은 그대로)"}. 공개된 배치표도 함께 비워져요.</p>`,
        confirmLabel: "비우기", danger: true,
        onConfirm: async (close) => {
          const ids = B.cols.map((c) => c.svc?.id).filter(Boolean);
          if (ids.length) { const { error } = await sb.from("assignments").delete().in("service_id", ids); if (error) throw new Error("비우지 못했습니다"); }
          close(); toast("비웠어요"); B.reload();
        },
      });
    });
    if (V.part === "status") return;
    $("#luExtra")?.addEventListener("click", (e) => { V.extraOpen = { ...V.extraOpen, [V.part]: e.currentTarget.dataset.open === "1" }; drawBoard(); });

    // ---- 끌어 놓기 · 눌러서 놓기
    root.ondragstart = (e) => {
      const chip = e.target.closest(".lu-chip[data-who], .lu-cand"); if (!chip) return;
      V.drag = { who: chip.dataset.who, from: chip.dataset.aid || null };
      e.dataTransfer.setData("text/plain", chip.dataset.who); e.dataTransfer.effectAllowed = "move";
      root.querySelectorAll(".lu-cell").forEach((c) => c.classList.toggle("valid", canPlace(V.drag.who, c.dataset.pos)));
      if (V.drag.from) $("#luPool").classList.add("drop");
    };
    root.ondragend = () => {
      V.drag = null;
      root.querySelectorAll(".lu-cell.valid").forEach((c) => c.classList.remove("valid"));
      $("#luPool")?.classList.remove("drop");
    };
    root.querySelectorAll(".lu-cell").forEach((c) => {
      c.addEventListener("dragover", (e) => { if (V.drag && canPlace(V.drag.who, c.dataset.pos)) e.preventDefault(); });
      c.addEventListener("drop", (e) => {
        e.preventDefault();
        if (V.drag && canPlace(V.drag.who, c.dataset.pos)) placeOn(V.drag.who, col(c), c.dataset.pos, +c.dataset.slot, V.drag.from);
      });
      c.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const chip = e.target.closest(".lu-chip");
        if (chip && !V.picked) {   // 이름표 누르기 = 지정·빼기 버튼 열기 (폰)
          const on = !chip.classList.contains("open");
          root.querySelectorAll(".lu-chip.open").forEach((x) => x.classList.remove("open"));
          chip.classList.toggle("open", on);
          return;
        }
        if (V.picked && canPlace(V.picked, c.dataset.pos)) return placeOn(V.picked, col(c), c.dataset.pos, +c.dataset.slot, null);
        const i = +c.dataset.ci;
        if (i !== V.sel) { V.sel = i; drawBoard(); }
      });
    });
    document.onclick = (e) => { if (!e.target.closest(".lu-chip")) $$(".lu-chip.open").forEach((x) => x.classList.remove("open")); };
    const pool = $("#luPool");
    pool.addEventListener("dragover", (e) => { if (V.drag?.from) e.preventDefault(); });
    pool.addEventListener("drop", async (e) => {
      e.preventDefault();
      if (!V.drag?.from) return;
      await sb.from("assignments").delete().eq("id", V.drag.from);
      V.drag = null; B.reload();
    });
    pool.querySelectorAll(".lu-cand").forEach((c) => {
      const pick = () => { V.picked = V.picked === c.dataset.who ? null : c.dataset.who; drawBoard(); };
      c.addEventListener("click", pick);
      c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    $("#guestAdd").addEventListener("click", () => openGuestEdit(null, () => drawBoard()));

    // 이름표 버튼: 빼기 / 리더·밴마
    root.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const { error } = await sb.from("assignments").delete().eq("id", b.closest(".lu-chip").dataset.aid);
      if (error) toast("빼지 못했습니다");
      B.reload();
    }));
    root.querySelectorAll(".lu-role").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const aid = b.closest(".lu-chip").dataset.aid, s = col(b.closest(".lu-cell")).svc;
      const field = b.dataset.role === "leader" ? "is_singer_leader" : "is_band_master";
      const on = b.getAttribute("aria-pressed") !== "true";
      if (on) await sb.from("assignments").update(/** @type {any} */ ({ [field]: false })).eq("service_id", s.id).eq(field, true);
      const { error } = await sb.from("assignments").update(/** @type {any} */ ({ [field]: on })).eq("id", aid);
      if (error) toast("지정하지 못했습니다");
      B.reload();
    }));

    // ---- 연습 시간 확정
    root.querySelectorAll("[data-win]").forEach((b) => b.addEventListener("click", () => {
      const [d, s, e] = b.dataset.win.split("|");
      confirmPractice(B.cols[V.sel], { d, s, e });
    }));
    $("#prUnconfirm")?.addEventListener("click", (e) => {
      const pid = e.target.dataset.pid;
      modal({ title: "연습 확정 풀기", body: `<p class="x-m0">이 연습과 연습 출석 기록이 지워지고, 멤버 화면에서도 사라져요.</p>`, confirmLabel: "확정 풀기", danger: true,
        onConfirm: async (close) => { const { error } = await sb.from("ministry_practices").delete().eq("id", pid); if (error) throw new Error("풀지 못했습니다"); close(); toast("연습 확정을 풀었어요"); B.reload(); } });
    });

    // ---- 자동 추천 (이 파트만)
    $("#recBasis")?.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.dataset.v !== V.basis) { V.basis = b.dataset.v; V.rec = null; drawBoard(); } });
    $("#recRun")?.addEventListener("click", () => runRecommend(false));
    $("#recAgain")?.addEventListener("click", () => runRecommend(true));
    $("#recClear")?.addEventListener("click", async () => {
      await clearRecommended(V.part); V.rec = null; V.recMsg = null; toast("추천을 지웠어요"); B.reload();
    });
  }

  async function clearRecommended(part) {
    const ids = V.board.cols.map((c) => c.svc?.id).filter(Boolean);
    const codes = partPositions(part).map((p) => p.code);
    if (ids.length) await sb.from("assignments").delete().in("service_id", ids).in("position_code", codes).eq("recommended", true);
  }

  // ================================================================ 배치 자동 추천 (파트별)
  //  반드시: 주일은 토·주 모두 가능 / 사역은 그 예배 가능(응답 대상) / 본인 포지션 / 하루 한 자리
  //          직접 넣은 칸 + 다른 파트에 들어간 사람(추천 포함)은 고정
  //          가능 시간 취합 사역: 연습 시간이 맞는 사람끼리 (확정 전이면 연습 시간도 함께 고름)
  //  점수(낮을수록 좋음): 실력 균형(파트별 숙련도 평균 분산) · 골고루(횟수 제곱합) · 연속(같은 주말은 한 번) · 성비
  //  여러 번 무작위로 시작해 고쳐 나가고(언덕 오르기), 점수가 좋은 서로 다른 안을 순서대로 보여 줌
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function buildPlans(part) {
    const B = V.board, PP = partPositions(part);
    const cols = B.cols;
    const order = S.settings?.rec_order || ["skill", "balance", "consecutive", "gender"];
    const W = Object.fromEntries(order.map((k, i) => [k, [9, 3, 1, 0.5][i] ?? 0.5]));
    const people = servingMembers();
    const boardKeys = new Set(cols.map((c) => c.key));
    // 고정 횟수·주: 지난 기록(골고루는 3개월 기준일 때만 직전 2개월) + 이 화면 밖의 이 달 배치
    const baseCount = {}, baseWeeks = {};
    const qFrom = addMonths(B.month, -2);
    B.hist.forEach((h) => (h.assignments || []).forEach((a) => {
      if (!a.member_id) return;
      (baseWeeks[a.member_id] ||= new Set()).add(weekKey(h.service_date));
      if (V.basis === "quarter" && h.service_date >= qFrom) baseCount[a.member_id] = (baseCount[a.member_id] || 0) + 1;
    }));
    B.allCols.filter((c) => !boardKeys.has(c.key)).forEach((c) => new Set(asgOf(c).map((a) => a.member_id).filter(Boolean)).forEach((mid) => {
      baseCount[mid] = (baseCount[mid] || 0) + 1; (baseWeeks[mid] ||= new Set()).add(weekKey(c.date));
    }));
    // 칸
    const fixed = cols.map((c) => asgOf(c).filter((a) => !(a.recommended && partOfPos(a.position_code) === part)));
    const open = [];
    //  019: 추천은 기본 인원까지만 (기본을 넘는 자리는 리더십이 직접)
    //       직접 넣은 사람(추가 자리 포함)이 기본 인원만큼 있으면 그 포지션은 더 채우지 않음
    cols.forEach((c, w) => PP.forEach((p) => {
      const taken = new Set(fixed[w].filter((a) => a.position_code === p.code).map((a) => a.slot));
      let need = Math.max(0, baseOf(p) - taken.size);
      for (let k = 1; k <= p.max_count && need > 0; k++) if (!taken.has(k)) { open.push({ w, pos: p.code, slot: k }); need--; }
    }));
    // v37: '가능'을 먼저 쓰고, 자리가 모자랄 때만 '미정'(본 섬김 · 토 연습 중 하나라도 미정)을 보충 — 점수에서 크게 감점 (빈 자리 1000보다 조금 작게)
    const okOrMaybe = (v) => v === true || v === "maybe";
    const eligible = cols.map((c) => people.filter((m) => c.type === "sun" ? okOrMaybe(B.ans(m, c, "sun")) && B.needs(c).every((k) => okOrMaybe(B.ans(m, c, k)))
      : !B.notTarget(m, c) && okOrMaybe(B.ans(m, c, "sun"))));
    const isMaybeAt = (mid, w) => { const m = memOf(mid), c = cols[w]; return B.ans(m, c, "sun") === "maybe" || B.needs(c).some((k) => B.ans(m, c, k) === "maybe"); };
    const fixedIds = fixed.map((list) => new Set(list.map((a) => a.member_id).filter(Boolean)));
    // 연습 시간 후보 (가능 시간 취합 사역): 확정이면 그 시간, 아니면 고정 인원이 모두 되는 시간 중 되는 사람이 많은 순
    const winOpts = cols.map((c, w) => {
      if (!isPollCol(c)) return [null];
      const pr = practiceOf(c);
      if (pr) return [winOf(pr)];
      const team = [...fixedIds[w]].map(memOf).filter(Boolean).filter((m) => hasPoll(c.mi, m.id));
      const ws = allWins(c.mi).filter((x) => team.every((m) => canPractice(m, c, x)))
        .map((x) => ({ x, n: eligible[w].filter((m) => canPractice(m, c, x)).length })).filter((o) => o.n > 0)
        .sort((a, b) => b.n - a.n).map((o) => o.x);
      return ws.length ? ws.slice(0, 8) : ["none"];
    });
    const fixedLv = fixed.map((list) => list.filter((a) => (a.member_id || a.guest_id) && (part === "vocal" ? a.position_code === "singer" : partOfPos(a.position_code) === "band")).map(lvOfAsg));
    const fixedDays = {};
    fixed.forEach((list, w) => list.forEach((a) => { if (a.member_id) (fixedDays[a.member_id] ||= new Set()).add(w); }));
    const fixedSex = fixed.map((list) => sexOf(list));
    const weekList = (() => {
      const ks = [...new Set(cols.map((c) => weekKey(c.date)))].sort();
      const out = []; for (let d = addDays(ks[0], -21); d <= ks[ks.length - 1]; d = addDays(d, 7)) out.push(d);
      return out;
    })();
    const runPen = (r) => (r <= 1 ? 0 : r === 2 ? 1 : r === 3 ? 4 : 9 + (r - 4) * 5);

    function score(plan) {
      // 실력 균형 (이 파트만: 싱어끼리 / 밴드끼리)
      const sums = fixedLv.map((l) => [l.reduce((s, x) => s + x, 0), l.length]);
      const days = {}; let extra = 0;
      const sex = fixedSex.map((x) => ({ ...x }));
      let maybeN = 0;
      plan.forEach((mid, i) => {
        if (!mid) return;
        const o = open[i]; const m = memOf(mid);
        if (isMaybeAt(mid, o.w)) maybeN++;
        if (part === "band" || o.pos === "singer") { sums[o.w][0] += skillOf(mid, o.pos); sums[o.w][1]++; }
        (days[mid] ||= new Set()).add(o.w);
        if (m.main_position !== o.pos) extra++;
        if (part === "vocal") { if (m.gender === "m") sex[o.w].m++; else if (m.gender === "f") sex[o.w].f++; }
      });
      const avgs = sums.filter(([, n]) => n).map(([s, n]) => s / n);
      const mean = avgs.reduce((s, x) => s + x, 0) / (avgs.length || 1);
      const skill = avgs.reduce((s, x) => s + (x - mean) ** 2, 0) * 8;
      // 골고루 + 연속 (주일+사역, 같은 주말은 한 주)
      let bal = 0, con = 0;
      people.forEach((m) => {
        const ws = new Set([...(fixedDays[m.id] || []), ...(days[m.id] || [])]);
        bal += (ws.size + (baseCount[m.id] || 0)) ** 2;
        const wk = new Set([...(baseWeeks[m.id] || [])]); ws.forEach((w) => wk.add(weekKey(cols[w].date)));
        let run = 0;
        weekList.forEach((d) => { if (wk.has(d)) run++; else { con += runPen(run); run = 0; } });
        con += runPen(run);
      });
      // 성비 (인도자+싱어): 남녀 최소 1명씩은 강하게, 반반은 약하게
      let gStrong = 0, gWeak = 0;
      if (part === "vocal") sex.forEach((x) => { if (x.m + x.f >= 2) { if (!x.m || !x.f) gStrong++; gWeak += Math.abs(x.m - x.f); } });
      // 빈 칸: 인도자 > 싱어 1·2 · 밴드 > 싱어 3번째부터 (싱어는 기본 인원을 다 안 채워도 됨)
      const empty = plan.reduce((n, x, i) => n + (!x && cands0[i].length ? (open[i].pos === "leader" ? 3 : open[i].pos === "singer" && open[i].slot > 2 ? 0.15 : 1) : 0), 0);
      return W.skill * skill + W.balance * bal * 0.5 + W.consecutive * con * 2 + 60 * gStrong + W.gender * gWeak * 1.5 + extra * 0.6 + empty * 1000 + maybeN * 900;
    }

    const cands0 = open.map((o) => eligible[o.w].filter((m) => posOfM(m).includes(o.pos) && !fixedIds[o.w].has(m.id)).map((m) => m.id));
    const solve = (seed) => {
      const r = rng(seed);
      // 사역 열마다 연습 시간 하나 고르기 (첫 안은 가장 많이 되는 시간). 같은 사역의 다른 예배와는 되도록 안 겹치게
      const wins = [];
      winOpts.forEach((ws, k) => {
        const start = seed % 10 === 0 ? 0 : Math.floor(r() * Math.min(3, ws.length));
        const taken = wins.filter((w, j) => w?.d && cols[j].mi?.id === cols[k].mi?.id);
        let pickW = ws[start];
        for (let n = 0; n < ws.length; n++) { const w = ws[(start + n) % ws.length]; if (!w?.d || !taken.some((t) => overlap(t, w))) { pickW = w; break; } }
        wins.push(pickW);
      });
      const cands = open.map((o, i) => {
        const c = cols[o.w], w = wins[o.w];
        if (w === "none") return [];
        return w ? cands0[i].filter((mid) => canPractice(memOf(mid), c, w)) : cands0[i];
      });
      const plan = new Array(open.length).fill(null);
      const usedDay = (mid, w, except) => (fixedDays[mid]?.has(w)) || plan.some((x, i) => i !== except && x === mid && open[i].w === w);
      const idx = open.map((_, i) => i).sort((a, b) => cands[a].length - cands[b].length || r() - 0.5);
      for (const i of idx) {
        const opts = cands[i].filter((mid) => !usedDay(mid, open[i].w, i));
        if (!opts.length) continue;
        let best = null, bs = Infinity;
        // v37: 후보가 모두 '미정'이면 비워 두는 것도 견줘요 (선택 자리는 비우는 게 나을 때가 많아요)
        const pool = opts.every((mid) => isMaybeAt(mid, open[i].w)) ? [...opts, null] : opts;
        for (const mid of pool) { plan[i] = mid; const s = score(plan) + r() * 2; if (s < bs) { bs = s; best = mid; } }
        plan[i] = best;
      }
      let cur = score(plan);
      for (let it = 0; it < 1200; it++) {
        const i = Math.floor(r() * open.length);
        if (!cands[i].length) continue;
        const mid = cands[i][Math.floor(r() * cands[i].length)];
        if (mid === plan[i] || fixedDays[mid]?.has(open[i].w)) continue;
        const old = plan[i];
        const j = plan.findIndex((x, k) => k !== i && x === mid && open[k].w === open[i].w);
        if (j >= 0) { if (old && !cands[j].includes(old)) continue; plan[j] = old; }
        plan[i] = mid;
        const s = score(plan);
        if (s <= cur) cur = s; else { plan[i] = old; if (j >= 0) plan[j] = mid; }
      }
      // 확정 전 연습: 고른 시간에 안 되는 고정 인원 수만큼 크게 감점
      const clash = wins.reduce((n, w, k) => n + (w && w !== "none" ? [...fixedIds[k]].map(memOf).filter((m) => m && !canPractice(m, cols[k], w)).length : 0), 0);
      // 예배 여러 개: 두 예배에 다 들어간 사람이 있으면 연습 시간이 겹치지 않게
      const teamOf = (k) => new Set([...fixedIds[k], ...plan.filter((x, i) => x && open[i].w === k)]);
      let both = 0;
      wins.forEach((a, k1) => wins.forEach((b, k2) => {
        if (k2 <= k1 || !a?.d || !b?.d || !overlap(a, b)) return;
        const t1 = teamOf(k1); teamOf(k2).forEach((x) => { if (t1.has(x)) both++; });
      }));
      return { plan, wins, score: cur + clash * 500 + both * 1500 };
    };
    const base = Math.floor(Math.random() * 1e6) * 10;
    const sols = [];
    for (let k = 0; k < 10; k++) {
      const s = solve(base + k);
      const sig = s.plan.join(",") + "|" + s.wins.map((w) => (w && w.d ? w.d + w.s : "")).join(",");
      if (!sols.some((x) => x.sig === sig)) sols.push({ ...s, sig });
    }
    sols.sort((a, b) => a.score - b.score);
    return { open, sols, unfillable: open.filter((_, i) => !cands0[i].length) };
  }

  async function runRecommend(again) {
    const part = V.part;
    $("#recRun").disabled = true; $("#recRun").textContent = "추천 중…";
    await new Promise((r) => setTimeout(r, 30));
    try {
      const prev = again && V.rec?.key === `${V.boardKey}|${part}` ? V.rec : null;
      await clearRecommended(part);
      await V.board.reload();
      const B = V.board;
      const built = buildPlans(part);
      const seen = new Set(prev?.seen || []);
      let idx = built.sols.findIndex((s) => !seen.has(s.sig));
      if (idx < 0) { seen.clear(); idx = 0; }
      const sol = built.sols[idx];
      seen.add(sol?.sig);
      V.rec = { key: `${V.boardKey}|${part}`, seen: [...seen], round: (prev?.round || 0) + 1 };
      const rows = [];
      for (let i = 0; i < built.open.length; i++) {
        if (!sol?.plan[i]) continue;
        const o = built.open[i];
        const s = await B.cols[o.w].ensure();
        rows.push({ service_id: s.id, position_code: o.pos, slot: o.slot, member_id: sol.plan[i], recommended: true });
      }
      if (rows.length) { const { error } = await sb.from("assignments").insert(rows); if (error) throw new Error(error.message); }
      // 확정 전 사역 연습: 추천 연습 시간
      const notes = [];
      (sol?.wins || []).forEach((w, k) => {
        const c = B.cols[k];
        if (!isPollCol(c) || practiceOf(c)) return;
        if (w && w !== "none") { V.sugg[c.key] = w; notes.push(`${c.title} ${winText(w)}`); }
        else { delete V.sugg[c.key]; notes.push(`${c.title} — 연습 시간이 맞는 사람이 없어요`); }
      });
      const byPos = {};
      built.unfillable.filter((o) => o.pos !== "singer").forEach((o) => { const d = B.cols[o.w].title; (byPos[o.pos] ||= []).includes(d) || byPos[o.pos].push(d); });
      const missText = Object.entries(byPos).map(([pos, ds]) => `${positionName(pos)}(${ds.length === B.cols.length ? "모든 열" : ds.join(", ")})`);
      V.recMsg = { part, warn: missText.length > 0,
        text: `<b>${PART_NAME[part]} 추천 완료${V.rec.round > 1 ? ` · ${V.rec.round}번째 안` : ""}</b> · 빈 칸 ${built.open.length}개 중 ${rows.length}개를 채웠어요.${missText.length ? ` ${esc(missText.join(", "))} — 조건에 맞는 사람이 없어 비워 뒀어요.` : ""}
          ${part === "vocal" ? "밴드" : "인도·싱어"} 탭에 들어간 사람은 그날 후보에서 뺐어요.${notes.length ? `<br>추천 연습 시간: ${esc(notes.join(" · "))} — 사역 열을 눌러 위 패널에서 확정해 주세요.` : ""}` };
      toast(again ? "다른 안으로 바꿨어요" : `빈 칸 ${rows.length}개를 추천으로 채웠어요`);
    } catch (e) { toast("추천하지 못했습니다: " + (e.message || ""), 4000); console.error(e); }
    await V.board.reload();
  }

  // ================================================================ 출석 (토요 연습 · 팀모임 · 주일 리허설)
  //  한 주 = 토요일 한 줄(team_meetings). 연습·리허설: 그 주 주일 배치 인원 / 팀모임: 활동 중 전체(수습 포함)
  //  리허설 기록도 토요일 줄에 kind = rehearsal 로 저장 (날짜는 다음 날 주일)
  //  사역 연습 출석은 사역 화면 › 출석 탭에서
  const A = { tab: "week", month: null, sel: null, data: null, open: null, mfilter: "all", skind: "meeting", srange: 12 };
  const ATT_KEYS = ["present", "late", "absent"];
  // 016: 팀원이 미리 알린 팀모임 불참 (결석으로 들어가 있음)
  const preList = (row) => (row?.attendance || []).filter((r) => r.kind === "meeting" && r.status === "absent" && r.self_reported_at);
  const preN = (row) => preList(row).length;
  // 기존 팀원은 계정 등록일과 관계없이 대상 (지난 토요일도 뒤늦게 기록할 수 있게). 수습생만 시작 전 토요일 제외
  const meetingPeople = (d) => S.members.filter((m) => m.is_active && !isObs(m) && !(m.status === "trainee" && m.joined_at && m.joined_at > d)).sort(byPos);
  const MS_CHIP = { yes: "chip-ok", no: "chip-gray", tbd: "chip-mid" };
  // v41.3: 범용 활동 — 그 주에 있는지(held) · 대상(actPeople). 기본 3개는 예전 규칙 그대로
  //   held(strict): 팀모임은 '있음'만(통계) · 아니면 '없음'이 아닌 것 / 범용은 주기 · 취소 · 열림(없음이 아님 · strict면 있음만)
  const heldOf = (row, k, sat, strict) => {
    if (k === "meeting") return strict ? row?.meeting_status === "yes" : row?.meeting_status !== "no";
    if (k === "practice") return !row?.practice_cancelled;
    if (ACT.base(k)) return true;
    const st = ACT.state(row, k, sat);
    return strict ? st === "yes" : st === "yes" || st === "tbd";
  };
  const actPeople = (k, sat, services, recs) => (k === "meeting" || (!ACT.base(k) && ACT.row(k).target === "all") || !PRODUCTS.on("ops.serve") ? meetingPeople(sat)
    : servePeople(sat, services, recs, k).list.map((x) => x.m));

  // 없는 토요일 줄을 만들어 둠 (기본 '미정')
  async function ensureSaturdays(dates) {
    if (!dates.length) return;
    await sb.from("team_meetings").upsert(dates.map((d) => ({ meeting_date: d })), { onConflict: "meeting_date", ignoreDuplicates: true });
  }

  // 그 토요일 연습·리허설 대상 = 다음 날 주일 배치 인원 (임시저장 포함, 한 사람은 한 번)
  //  4.2.8 섬김을 끄면 배치가 없어서 연습 · 리허설 대상 = 팀원 전체 (팀모임과 같은 사람)
  function servePeople(d, services, recs = [], kind = "practice") {
    const s = PRODUCTS.on("ops.serve") ? services.find((x) => x.service_date === addDays(d, 1)) : null;
    const seen = new Set(), list = [];
    if (!PRODUCTS.on("ops.serve")) meetingPeople(d).forEach((m) => { seen.add(m.id); list.push({ m, pos: m.main_position }); });
    (s?.assignments || []).slice()
      .sort((a, b) => (posOrder()[a.position_code] ?? 99) - (posOrder()[b.position_code] ?? 99) || a.slot - b.slot)
      .forEach((a) => {
        const m = S.members.find((x) => x.id === a.member_id);
        if (m && !seen.has(m.id)) { seen.add(m.id); list.push({ m, pos: a.position_code }); }
      });
    // 기록은 있는데 배치에서 빠진 사람도 보여 줌
    recs.filter((r) => r.kind === kind && !seen.has(r.member_id)).forEach((r) => {
      const m = S.members.find((x) => x.id === r.member_id);
      if (m) { seen.add(m.id); list.push({ m, pos: m.main_position, off: true }); }
    });
    return { list, status: s?.status || null };
  }

  async function renderAttendance() {
    if (!A.month) A.month = monthOf(lastSaturday());
    if (A.tab === "stats") return renderAttStats();
    const sats = saturdaysOf(A.month);
    if (!A.sel || !sats.includes(A.sel)) A.sel = sats.includes(lastSaturday()) ? lastSaturday() : sats[0];
    await ensureSaturdays(sats);
    const [tm, sv] = await Promise.all([
      sb.from("team_meetings").select("*, attendance(*), activity_days(*)").in("meeting_date", sats),
      sb.from("services").select("service_date, status, assignments(member_id, position_code, slot)").is("ministry_id", null).in("service_date", sats.map((d) => addDays(d, 1))),
    ]);
    if (tm.error || sv.error) { toast("출석을 불러오지 못했습니다. migration_009를 실행했는지 확인해 주세요.", 4000); console.error(tm.error || sv.error); }
    A.data = { sats, meetings: tm.data || [], services: sv.data || [] };
    drawAttendance();
  }

  const attTabs = () => `<div class="tabs" role="tablist" id="attTabs">${[["week", "주간 체크"], ["month", "월간 보기"], ["stats", "통계"]].map(([k, l]) =>
    `<button type="button" role="tab" data-atab="${k}" aria-selected="${A.tab === k}">${l}</button>`).join("")}</div>`;
  function bindAttTabs() {
    $("#attTabs").onclick = (e) => { const b = e.target.closest("[data-atab]"); if (b && b.dataset.atab !== A.tab) { A.tab = b.dataset.atab; A.open = null; renderAttendance(); } };
  }

  function drawAttendance() {
    const { sats, meetings, services } = A.data;
    const today = todayISO();
    const mt = (d) => meetings.find((x) => x.meeting_date === d) || { meeting_status: "tbd", attendance: [] };
    const tabsHTML = attTabs();
    const head = `<div class="page-head">${monthNav("출석", A.month)}${A.tab === "month" ? `<div class="seg" id="mKind">${[["all", "전체"], ["practice", "연습"], ["meeting", `${ACT.n("meeting")}`], ["rehearsal", `${ACT.s("rehearsal")}`], ...ACT.generic().map((r) => [r.code, r.short || r.name])].map(([k, l]) =>
      `<button type="button" data-k="${k}" aria-pressed="${A.mfilter === k}">${l}</button>`).join("")}</div>` : ""}</div>`;

    if (A.tab === "month") {
      const kinds = A.mfilter === "all" ? ACT.rows.map((r) => r.code).filter((k) => ACT.base(k) || sats.some((s) => ACT.hits(k, s))) : [A.mfilter];
      const sub = Object.fromEntries(ACT.rows.map((r) => [r.code, ACT.s(r.code)]));
      const short = { present: "출", late: "지", absent: "결" };
      const target = (s, kind, m) => kind === "meeting" ? mt(s).meeting_status !== "no" && meetingPeople(s).some((x) => x.id === m.id)
        : kind === "practice" && mt(s).practice_cancelled ? false
        : !ACT.base(kind) ? heldOf(mt(s), kind, s) && actPeople(kind, s, services, mt(s).attendance).some((x) => x.id === m.id)
        : servePeople(s, services, mt(s).attendance, kind).list.some((x) => x.m.id === m.id);
      const cell = (s, kind, m, first) => {
        const bl = first ? ` style="border-left:1px solid var(--line)"` : "";
        if (!target(s, kind, m)) return `<td class="m-off"${bl}>·</td>`;
        const r = recOf(mt(s), m.id, kind);
        const day = ACT.date(kind, s);
        return `<td class="${r ? "m-" + r.status : "m-off"}"${bl} ${r ? `title="${md(day)} ${ACT_KINDS[kind]} ${ATT[r.status]}${r.status === "absent" ? " · " + esc(reasonText(r)) : ""}${r.self_reported_at ? " · 미리 알림" : ""}"` : ""}>${r ? short[r.status] : day > today ? "" : "–"}</td>`;
      };
      const everyone = meetingPeople(sats[sats.length - 1]);
      const tally = (m, st) => sats.reduce((n, s) => n + kinds.filter((k) => recOf(mt(s), m.id, k)?.status === st).length, 0);
      const absences = sats.flatMap((s) => kinds.flatMap((k) => mt(s).attendance.filter((r) => r.kind === k && r.status === "absent").map((r) => ({ s, k, r }))))
        .sort((a, b) => b.s.localeCompare(a.s));
      $("#content").innerHTML = `${head}${tabsHTML}
        <div class="evaltable"><table class="att-table">
          <thead><tr><th rowspan="2">이름</th>${sats.map((s) => `<th colspan="${kinds.length}" style="text-align:center;border-left:1px solid var(--line)">${md(s)} 주 ${kinds.includes("meeting") ? `<span class="chip ${MS_CHIP[mt(s).meeting_status]}" style="margin-left:4px">모임 ${MEETING[mt(s).meeting_status]}</span>` : ""}${kinds.includes("practice") && mt(s).practice_cancelled ? `<span class="chip chip-gray x2-44">연습 취소</span>` : ""}</th>`).join("")}
            <th class="x2-7" rowspan="2">지각</th><th rowspan="2">결석</th></tr>
            <tr>${sats.map(() => kinds.map((k, i) => `<th style="${i === 0 ? "border-left:1px solid var(--line);" : ""}font-size:12px">${sub[k]}</th>`).join("")).join("")}</tr></thead>
          <tbody>${everyone.map((m) => {
            const L = tally(m, "late"), X = tally(m, "absent");
            return `<tr><td class="x-b"><a class="x-plain" href="#member/${m.id}">${esc(m.name)}</a></td>${sats.map((s) => kinds.map((k, i) => cell(s, k, m, i === 0)).join("")).join("")}
              <td style="border-left:1px solid var(--line);${L ? "color:var(--mid);font-weight:800" : ""}">${L}</td><td style="${X ? "color:var(--bad);font-weight:800" : ""}">${X}</td></tr>`;
          }).join("") || `<tr><td colspan="99" class="muted">활동 중인 팀원이 없어요.</td></tr>`}</tbody></table></div>
        <p class="small muted x-m0">출 출석 · 지 지각 · 결 결석(칸에 마우스를 올리면 사유) · – 미기록 · · 대상 아님 (연습·${ACT.j("rehearsal", "은", true)} 그 주 섬김 인원만)</p>
        <section class="panel"><h2>${monthLabel(A.month)} 결석 사유 <small>${absences.length}건</small></h2>
          ${absences.length ? `<div class="rlist">${absences.map(({ s, k, r }) => {
            const m = S.members.find((x) => x.id === r.member_id);
            return `<div><b>${md(ACT.date(k, s))}</b><span>${esc(m?.name || "—")}</span><span class="chip chip-bad" style="justify-self:start">${ACT_KINDS[k]}</span><span>${esc(reasonText(r))}</span></div>`;
          }).join("")}</div>` : `<span class="small muted">이 달 결석 기록이 없어요.</span>`}</section>`;
      bindMonthNav((n) => { A.month = addMonths(A.month, n); A.sel = null; renderAttendance(); });
      bindAttTabs();
      $("#mKind").onclick = (e) => { const b = e.target.closest("button"); if (b) { A.mfilter = b.dataset.k; drawAttendance(); } };
      return;
    }

    // ---------- 주간 체크 ----------
    const d = A.sel, row = mt(d), ms = row.meeting_status, sun = addDays(d, 1);
    const prac = servePeople(d, services, row.attendance, "practice");
    const reh = servePeople(d, services, row.attendance, "rehearsal");
    const meet = meetingPeople(d);
    const futureSat = d > today, futureSun = sun > today;

    const tabs = sats.map((s) => {
      const r = mt(s);
      const p = servePeople(s, services, r.attendance).list.length;
      const c = (k) => r.attendance.filter((x) => x.kind === k).length;
      const info = s > today ? `${ACT.n("meeting")} ${MEETING[r.meeting_status]}${preN(r) ? ` · 불참 ${preN(r)}` : ""}`
        : `연습 ${r.practice_cancelled ? "취소" : c("practice") + "/" + p} · 모임 ${r.meeting_status === "no" ? "없음" : c("meeting") + "/" + meetingPeople(s).length} · ${ACT.s("rehearsal")} ${c("rehearsal")}/${p}`;
      return `<button type="button" class="sat-tab ${s === d ? "on" : ""} ${s === lastSaturday() ? "today" : ""}" data-sat="${s}"><b>${md([ACT.date("practice", s), ACT.date("meeting", s), s].sort()[0])} – ${md(addDays(s, 1))}</b><span>${info}</span></button>`;
    }).join("");

    const seg = (m, kind, cur, disabled) => `<div class="seg" role="group" aria-label="${esc(m.name)} ${ACT_KINDS[kind]}" data-mid="${m.id}" data-kind="${kind}">${ATT_KEYS.map((k) =>
      `<button type="button" data-v="${k}" data-tone="${k}" aria-pressed="${cur === k}" ${disabled ? "disabled" : ""}>${ATT[k]}</button>`).join("")}</div>`;
    const sum = (kind, total) => {
      const rs = row.attendance.filter((r) => r.kind === kind);
      const c = (k) => rs.filter((r) => r.status === k).length;
      return `<div class="att-sum"><span class="chip chip-ok">출석 ${c("present")}</span><span class="chip chip-mid">지각 ${c("late")}</span>
        <span class="chip ${c("absent") ? "chip-bad" : "chip-gray"}">결석 ${c("absent")}</span><span class="chip chip-gray">미기록 ${Math.max(total - rs.length, 0)}</span></div>`;
    };
    const reasonBox = (r) => {
      const tag = r?.reason_tag || "";
      return `<div class="reason" data-reason>
        <b class="small x-bad">결석 사유를 골라 주세요</b>
        <div class="chips">${REASON_TAGS.map((t) => `<button type="button" data-tag="${t}" aria-pressed="${t === tag}">${t}</button>`).join("")}</div>
        <div class="x-row x-wrap x-g6"><input type="text" maxlength="200" data-rtext value="${esc(r?.reason || "")}" placeholder="직접 입력 (칩 없이 적어도 돼요)" style="flex:1 1 180px">
          <button type="button" class="btn btn-primary btn-sm" data-rsave>저장</button><button type="button" class="btn btn-ghost btn-sm" data-rcancel>취소</button></div></div>`;
    };
    const personRow = (m, kind, extra, disabled) => {
      const r = recOf(row, m.id, kind);
      const open = A.open && A.open.mid === m.id && A.open.kind === kind;
      return `<div class="att-row" data-row="${m.id}:${kind}"><span class="who"><b>${esc(m.name)}${m.status === "trainee" ? ` <span class="chip chip-mid">수습</span>` : ""}</b>
        <span>${extra || esc(positionName(m.main_position))}${r?.status === "absent" ? ` · <button type="button" class="rs" data-redit>결석: ${esc(reasonText(r))}</button>` : ""}${r?.self_reported_at ? ` <span class="chip chip-pre" title="${esc(fmtDateTime(r.self_reported_at))}에 본인이 알림">미리 알림</span>` : ""}</span></span>
        ${seg(m, kind, open ? "absent" : r?.status, disabled)}${open ? reasonBox(r) : ""}</div>`;
    };
    const col = (kind, title, sub, people, disabled, emptyMsg) => `<section class="att-col" aria-label="${title}">
      <div class="dcard-head"><h2>${title}</h2><span class="small muted">${sub}</span></div>
      ${people.length ? `${sum(kind, people.length)}
        ${people.map(({ m, pos, off }) => personRow(m, kind, off ? "배치에서 빠짐" : pos ? esc(positionName(pos)) : "", disabled)).join("")}
        ${disabled ? "" : `<button type="button" class="btn btn-soft btn-sm x-ss" data-allin="${kind}">남은 사람 모두 출석</button>`}`
      : emptyMsg}</section>`;
    const noLineup = (day) => `<div class="empty x-p20">${md(day)} ${WK.name} 배치가 아직 없어요.<br><a href="#lineup" data-lmonth="${monthOf(day)}">배치표로 가기</a></div>`;

    // v41.3 범용 활동 칸 — 그 주에 주기가 맞는 것만
    const genCols = () => {
      const gs = ACT.generic().filter((r) => ACT.hits(r.code, d));
      if (!gs.length) return "";
      return `<div class="att-cols att3">${gs.map((r) => {
        const k = r.code, st = ACT.state(row, k, d), day = ACT.date(k, d), fut = day > today;
        const [a, z] = ACT.time(row, k), tt = a ? (z ? timeRange(a, z) : hm(a)) : "";
        const ppl = actPeople(k, d, services, row.attendance);
        const lineupLess = PRODUCTS.on("ops.serve") && r.target !== "all" && !servePeople(d, services, row.attendance, k).list.length;
        const ctl = `<div class="x-row x-g6 x-wrap x-ac">${r.has_status ? `<div class="seg" data-gstat="${k}">${["yes", "no", "tbd"].map((v) => `<button type="button" data-v="${v}" aria-pressed="${st === v}">${MEETING[v]}</button>`).join("")}</div>` : ""}
          <button type="button" class="btn btn-ghost btn-sm" data-gtime="${k}">시간</button><button type="button" class="btn btn-ghost btn-sm" data-gcancel="${k}">${st === "cancel" ? "다시 하기" : "이번 주 취소"}</button></div>`;
        const sub = `${md(day)}(${"일월화수목금토"[new Date(day + "T00:00:00Z").getUTCDay()]})${tt ? " · " + tt : ""} · ${r.target === "all" || !PRODUCTS.on("ops.serve") ? "팀원 전체" : "그 주 섬김"} ${ppl.length}명`;
        if (st === "cancel" || st === "no") return `<section class="att-col off" aria-label="${esc(r.name)}"><div class="dcard-head"><h2>${esc(r.name)}</h2><span class="small muted">${sub}</span></div>${ctl}
          <div class="empty x-p20">이번 주는 ${esc(ACT.j(k, "이"))} 없어요${st === "cancel" ? " (취소)" : ""}.</div></section>`;
        return col(k, esc(r.name), sub, ppl.map((m) => ({ m })), fut, lineupLess ? noLineup(sun) : `<div class="empty x-p20">대상이 없어요.</div>`)
          .replace(`<div class="dcard-head">`, `<div class="dcard-head">`).replace(/(<\/div>)/, `$1${ctl}${st === "tbd" && !fut ? `<p class="notice warn x-m0">${esc(ACT.j(k, "이"))} 있는지 '미정'이에요. 출석을 체크하면 '있음'으로 바뀌어요.</p>` : ""}`);
      }).join("")}</div>`;
    };
    const meetCol = ms === "no"
      ? `<section class="att-col off" aria-label="${ACT.n("meeting")}"><div class="dcard-head"><h2>${ACT.n("meeting")}</h2><span class="small muted">활동 중 ${meet.length}명</span></div><div class="empty x-p20">이번 주는 ${ACT.j("meeting", "이")} 없어요.</div></section>`
      : col("meeting", `${ACT.n("meeting")}`, `활동 중 ${meet.length}명 · 수습 포함${preN(row) ? ` · 불참 미리 알림 ${preN(row)}명` : ""}`, meet.map((m) => ({ m })), futureSat,
          "").replace(`<div class="att-sum">`, `${ms === "tbd" && !futureSat ? `<p class="notice warn x-m0">${ACT.n("meeting")} 여부가 '미정'이에요. 출석을 체크하면 '있음'으로 바뀌어요.</p>` : ""}<div class="att-sum">`);

    $("#content").innerHTML = `${head}${tabsHTML}
      <div class="sat-tabs" role="tablist" aria-label="주">${tabs}</div>
      <section class="card bordered" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">
        <div class="x2-2"><b class="x2-45">${fmtDate(ACT.date("meeting", d), { month: "long", day: "numeric", weekday: "short" })} ${ACT.n("meeting")}</b>
          <span class="small muted">${futureSat ? "정해지면 팀원 홈에 바로 보여요" : `연습 후 ${ACT.j("meeting", "이")} 있었는지 골라 주세요`}</span></div>
        <div class="seg" id="msSeg">${["yes", "no", "tbd"].map((k) => `<button type="button" data-v="${k}" aria-pressed="${ms === k}">${MEETING[k]}</button>`).join("")}</div>
      </section>
      ${futureSat ? `<p class="notice ok x-m0">아직 오지 않은 주예요. 출석은 그날부터 체크할 수 있어요.${ms === "yes" ? ` ${ACT.n("meeting")} 불참은 팀원이 그날 낮 12시까지 미리 알릴 수 있고, 미리 알린 사람은 결석으로 들어가 있어요.` : ""}</p>` : ""}
      <div class="att-cols att3">
        ${row.practice_cancelled
          ? `<section class="att-col off" aria-label="${ACT.n("practice")}"><div class="dcard-head"><h2>${ACT.n("practice")}</h2><span class="small muted">취소 · 당일 ${ACT.s("rehearsal")}만</span></div><div class="empty x-p20">이번 주는 ${ACT.j("practice", "이")} 없어요.<br>${ACT.s("rehearsal")} 출석만 체크해 주세요. <a href="#schedule">섬김 일정</a></div></section>`
          : col("practice", `${ACT.n("practice")}`, `${timeRange(...satTime(row, S.settings))} · ${PRODUCTS.on("ops.serve") ? `${md(sun)} 섬김` : "팀원 전체"} ${prac.list.filter((x) => !x.off).length}명${prac.status === "draft" ? " · 배치 임시저장" : ""}`, prac.list, futureSat, noLineup(sun))}
        ${meetCol}
        ${col("rehearsal", `${ACT.n("rehearsal")}`, `${md(sun)} (${WK.name}) · ${PRODUCTS.on("ops.serve") ? "섬김" : "팀원 전체"} ${reh.list.filter((x) => !x.off).length}명`, reh.list, futureSun, noLineup(sun))}
      </div>${genCols()}`;

    bindMonthNav((n) => { A.month = addMonths(A.month, n); A.sel = null; A.open = null; renderAttendance(); });
    bindAttTabs();
    bindAttendance(row);
  }

  function bindAttendance(row) {
    const content = $("#content");
    content.querySelectorAll("[data-sat]").forEach((b) => b.addEventListener("click", () => { A.sel = b.dataset.sat; A.open = null; drawAttendance(); }));
    content.querySelector("[data-lmonth]")?.addEventListener("click", (e) => { V.lineupMonth = e.target.dataset.lmonth; });

    const setStatus = async (v) => {
      const { error } = await sb.from("team_meetings").update({ meeting_status: v }).eq("id", row.id);
      if (error) return toast("바꾸지 못했습니다");
      toast(`${md(ACT.date("meeting", A.sel))} ${ACT.n("meeting")} ${MEETING[v]}`);
      renderAttendance();
    };
    $("#msSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.getAttribute("aria-pressed") === "true") return;
      const n = row.attendance.filter((r) => r.kind === "meeting").length;
      if (b.dataset.v === "no" && n) {
        return modal({ title: `${md(ACT.date("meeting", A.sel))} ${ACT.n("meeting")} 없음으로 바꾸기`,
          body: `<p class="x-m0">이 날 적어 둔 ${ACT.n("meeting")} 출석 ${n}건이 지워져요. 연습·${ACT.s("rehearsal")} 출석은 그대로 남아요.</p>`,
          confirmLabel: "없음으로", danger: true, onConfirm: async (close) => { close(); await setStatus("no"); } });
      }
      setStatus(b.dataset.v);
    });

    const save = async (key, status, reason = {}) => {
      const { error } = await sb.from("attendance").upsert({ ...key, status, reason_tag: reason.tag || null, reason: reason.text || null });
      if (error) { toast(error.message?.includes("팀모임이 없는") || error.message?.includes("그 활동이 없어요") || error.message?.includes("사유") ? error.message : "저장하지 못했습니다", 3500); return false; }
      const was = recOf(row, key.member_id, key.kind) || null;
      row.attendance = row.attendance.filter((r) => !(r.member_id === key.member_id && r.kind === key.kind));
      row.attendance.push({ ...key, status, reason_tag: status === "absent" ? reason.tag || null : null, reason: status === "absent" ? reason.text || null : null,
        self_reported_at: status === "absent" ? was?.self_reported_at || null : null });
      if (key.kind === "meeting" && row.meeting_status === "tbd") row.meeting_status = "yes";
      await genHeld(key.kind);
      return true;
    };
    // 범용 활동: '미정'인 주에 출석을 적으면 '있음'으로 (팀모임과 같게)
    const genHeld = async (k) => {
      if (ACT.base(k) || !ACT.row(k).has_status || ACT.state(row, k, A.sel) !== "tbd") return;
      const d0 = ACT.day(row, k) || {};
      const { error } = await sb.from("activity_days").upsert({ meeting_id: row.id, kind: k, start_time: d0.start_time || null, end_time: d0.end_time || null, cancelled: false, status: "yes" });
      if (!error) { row.activity_days = [...(row.activity_days || []).filter((x) => x.kind !== k), { ...d0, meeting_id: row.id, kind: k, cancelled: false, status: "yes" }]; }
    };
    const setDay = async (k, patch, msg) => {
      const d0 = ACT.day(row, k) || {};
      const v = { meeting_id: row.id, kind: k, start_time: d0.start_time || null, end_time: d0.end_time || null, cancelled: !!d0.cancelled, status: d0.status || null, ...patch };
      const { error } = await sb.from("activity_days").upsert(v);
      if (error) return toast("바꾸지 못했어요: " + error.message, 4000);
      row.activity_days = [...(row.activity_days || []).filter((x) => x.kind !== k), v];
      if (v.cancelled || v.status === "no") row.attendance = row.attendance.filter((x) => x.kind !== k);
      toast(msg); drawAttendance();
    };
    content.querySelectorAll("[data-gstat]").forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.getAttribute("aria-pressed") === "true") return;
      const k = g.dataset.gstat, n = row.attendance.filter((r) => r.kind === k).length;
      const go = () => setDay(k, { status: b.dataset.v }, `${md(ACT.date(k, A.sel))} ${ACT.n(k)} ${MEETING[b.dataset.v]}`);
      if (b.dataset.v === "no" && n) return modal({ title: `${ACT.n(k)} 없음으로 바꾸기`, body: `<p class="x-m0">이 주 ${esc(ACT.n(k))} 출석 ${n}건이 지워져요.</p>`, confirmLabel: "없음으로", danger: true, onConfirm: async (close) => { close(); await go(); } });
      go();
    }));
    content.querySelectorAll("[data-gcancel]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.gcancel, on = ACT.state(row, k, A.sel) === "cancel", n = row.attendance.filter((r) => r.kind === k).length;
      if (on) return setDay(k, { cancelled: false }, `${md(ACT.date(k, A.sel))} ${ACT.n(k)} 다시 해요`);
      const go = () => setDay(k, { cancelled: true }, `${md(ACT.date(k, A.sel))} ${ACT.n(k)} 취소`);
      if (n) return modal({ title: `${ACT.n(k)} 이번 주 취소`, body: `<p class="x-m0">이 주 ${esc(ACT.n(k))} 출석 ${n}건이 지워져요.</p>`, confirmLabel: "취소하기", danger: true, onConfirm: async (close) => { close(); await go(); } });
      go();
    }));
    content.querySelectorAll("[data-gtime]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.gtime, d0 = ACT.day(row, k) || {}, r = ACT.row(k), [a, z] = ACT.time(row, k);
      modal({ step: `${md(ACT.date(k, A.sel))} ${ACT.n(k)}`, title: "이번 주 시간",
        body: `<div class="grid2"><label class="field">시작<input type="time" id="gtA" value="${a ? hm(a) : ""}"></label><label class="field">끝<input type="time" id="gtZ" value="${z ? hm(z) : ""}"></label></div>
          <p class="small muted x-m0">기본 시간 ${r.start_time ? timeRange(r.start_time, r.end_time || r.start_time) : "없음"} · 비우면 기본 시간으로 돌아가요. 알림은 보내지 않아요.</p>`,
        confirmLabel: "저장",
        onConfirm: async (close) => {
          const sa = $("#gtA").value || null, sz = $("#gtZ").value || null;
          if (sa && sz && sz <= sa) throw new Error("끝 시간이 시작보다 늦어야 해요");
          close(); await setDay(k, { start_time: sa, end_time: sz }, sa ? `${ACT.n(k)} 시간을 바꿨어요` : `${ACT.n(k)} 기본 시간으로`);
        } });
    }));

    content.querySelectorAll(".att-row").forEach((rowEl) => {
      const [mid, kind] = rowEl.dataset.row.split(":");
      const key = { meeting_id: row.id, member_id: mid, kind };
      rowEl.querySelector(".seg").addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b || b.disabled) return;
        const cur = recOf(row, mid, kind);
        if (b.dataset.v === "absent") {
          if (A.open?.mid === mid && A.open?.kind === kind) { A.open = null; return drawAttendance(); }
          if (cur?.status === "absent") {   // 이미 결석 → 기록 삭제
            const { error } = await sb.from("attendance").delete().match(key);
            if (error) return toast("저장하지 못했습니다");
            row.attendance = row.attendance.filter((r) => !(r.member_id === mid && r.kind === kind));
            return drawAttendance();
          }
          A.open = { mid, kind }; return drawAttendance();   // 사유 입력 열기
        }
        A.open = null;
        if (cur?.status === b.dataset.v) {
          const { error } = await sb.from("attendance").delete().match(key);
          if (error) return toast("저장하지 못했습니다");
          row.attendance = row.attendance.filter((r) => !(r.member_id === mid && r.kind === kind));
        } else if (!(await save(key, b.dataset.v))) return;
        drawAttendance();
      });
      rowEl.querySelector("[data-redit]")?.addEventListener("click", () => { A.open = { mid, kind }; drawAttendance(); });
      const box = rowEl.querySelector("[data-reason]"); if (!box) return;
      box.querySelector(".chips").addEventListener("click", (e) => {
        const c = e.target.closest("[data-tag]"); if (!c) return;
        const on = c.getAttribute("aria-pressed") !== "true";
        box.querySelectorAll("[data-tag]").forEach((x) => x.setAttribute("aria-pressed", String(on && x === c)));
      });
      box.querySelector("[data-rtext]").focus();
      box.querySelector("[data-rtext]").addEventListener("keydown", (e) => { if (e.key === "Enter") box.querySelector("[data-rsave]").click(); });
      box.querySelector("[data-rcancel]").addEventListener("click", () => { A.open = null; drawAttendance(); });
      box.querySelector("[data-rsave]").addEventListener("click", async () => {
        const tag = box.querySelector("[data-tag][aria-pressed=true]")?.dataset.tag || null, text = box.querySelector("[data-rtext]").value.trim();
        if (!tag && !text) return toast("사유 칩을 고르거나 직접 적어 주세요");
        if (!(await save(key, "absent", { tag, text }))) return;
        A.open = null; drawAttendance();
      });
    });

    content.querySelectorAll("[data-allin]").forEach((b) => b.addEventListener("click", async () => {
      const kind = b.dataset.allin;
      const people = actPeople(kind, A.sel, A.data.services, row.attendance);
      const rest = people.filter((m) => !recOf(row, m.id, kind));
      if (!rest.length) return toast("모두 기록했어요");
      const rows = rest.map((m) => ({ meeting_id: row.id, member_id: m.id, kind, status: "present" }));
      const { error } = await sb.from("attendance").upsert(rows);
      if (error) return toast("저장하지 못했습니다");
      row.attendance.push(...rows);
      if (kind === "meeting" && row.meeting_status === "tbd") row.meeting_status = "yes";
      await genHeld(kind);
      toast(`${rest.length}명을 출석으로 기록했어요`);
      drawAttendance();
    }));
  }

  // ---------------------------------------------------------------- 출석 통계
  async function renderAttStats() {
    const today = todayISO();
    const lastSat = lastSaturday(today);
    const n = A.srange, kind = A.skind;
    const weeks = Array.from({ length: n }, (_, i) => addDays(lastSat, -7 * (n - 1 - i)));
    const prevWeeks = weeks.map((d) => addDays(d, -7 * n));
    const act = await loadActivity(prevWeeks[0]);
    const mt = (d) => act.meetings.find((x) => x.meeting_date === d);
    const counted = (ws) => ws.filter((d) => kind === "meeting" ? mt(d)?.meeting_status === "yes" : ACT.base(kind) ? !(kind === "practice" && mt(d)?.practice_cancelled) : !!mt(d) && heldOf(mt(d), kind, d, true));
    const recsIn = (ws) => counted(ws).flatMap((d) => (mt(d)?.attendance || []).filter((r) => r.kind === kind).map((r) => ({ ...r, d })));
    const cur = recsIn(weeks), prev = recsIn(prevWeeks);
    const rate = (rs) => rs.length ? Math.round(100 * rs.filter((r) => r.status !== "absent").length / rs.length) : null;
    const r1 = rate(cur), r0 = rate(prev);
    const lates = cur.filter((r) => r.status === "late"), abs = cur.filter((r) => r.status === "absent");
    const ppl = (rs) => new Set(rs.map((r) => r.member_id)).size;
    const streaks = S.members.filter((m) => m.is_active).map((m) => ({ m, ...absenceStreak(m, act.meetings, today) })).filter((x) => x.n >= streakLimit());
    const label = ACT_KINDS[kind];
    const dayOf = (d) => ACT.date(kind, d);

    // 주별 쌓은 막대 (SVG)
    const cw = counted(weeks);
    const per = cw.map((d) => {
      const rs = (mt(d)?.attendance || []).filter((r) => r.kind === kind);
      return { d, p: rs.filter((r) => r.status === "present").length, l: rs.filter((r) => r.status === "late").length, a: rs.filter((r) => r.status === "absent").length, rs };
    });
    const maxV = Math.max(5, ...per.map((x) => x.p + x.l + x.a));
    const top = Math.ceil(maxV / 5) * 5;
    const W = 640, H = 240, x0 = 36, y0 = 200, plotH = 180;
    const step = per.length ? (W - x0 - 10) / per.length : 0, bw = Math.min(40, step * 0.62);
    const yv = (v) => y0 - (v / top) * plotH;
    const C = { p: "#2E9E6E", l: "#D9A066", a: "#C2413A" };
    const bars = per.map((w, i) => {
      const x = x0 + step * i + (step - bw) / 2;
      let acc = 0;
      const segs = [["p", w.p], ["l", w.l], ["a", w.a]].filter(([, v]) => v).map(([k, v]) => {
        const yTop = yv(acc + v), yBot = yv(acc); acc += v;
        return `<rect x="${x.toFixed(1)}" y="${(yTop + 1).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, yBot - yTop - 2).toFixed(1)}" rx="3" fill="${C[k]}"/>`;
      }).join("");
      const lbl = per.length <= 13 || i % 2 === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${y0 + 18}" text-anchor="middle">${md(dayOf(w.d))}</text>` : "";
      return `<g class="wbar" data-i="${i}">${segs}<rect x="${(x0 + step * i).toFixed(1)}" y="${y0 - plotH}" width="${step.toFixed(1)}" height="${plotH}" fill="transparent"/>${lbl}</g>`;
    }).join("");
    const grid = [0, top / 3, (2 * top) / 3, top].map((v) => `<line x1="${x0}" y1="${yv(v)}" x2="${W - 6}" y2="${yv(v)}"/><text x="${x0 - 8}" y="${yv(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join("");

    // 결석 사유
    const tagCount = [...new Set([...REASON_TAGS, ...abs.map((r) => r.reason_tag).filter(Boolean)]), "기타"].map((t) => ({ t, n: abs.filter((r) => (r.reason_tag || "기타") === t).length }));
    const maxT = Math.max(1, ...tagCount.map((x) => x.n));

    // 사람별 표
    const people = kind === "meeting" || (!ACT.base(kind) && ACT.row(kind).target === "all") || !PRODUCTS.on("ops.serve") ? S.members.filter((m) => m.is_active)
      : S.members.filter((m) => cur.some((r) => r.member_id === m.id) || cw.some((d) => servedList(act.services, m.id).some((s) => s.date === addDays(d, 1))));
    const rowsP = people.map((m) => {
      const cells = weeks.map((d) => {
        const row = mt(d);
        if (!row) return { c: "o", t: `${md(dayOf(d))} 기록 없음` };
        if (kind === "meeting" && row.meeting_status === "no") return { c: "o", t: `${md(ACT.date("meeting", d))} ${ACT.n("meeting")} 없음` };
        if (kind === "practice" && row.practice_cancelled) return { c: "o", t: `${md(ACT.date("practice", d))} ${ACT.n("practice")} 취소` };
        if (!ACT.base(kind) && !heldOf(row, kind, d, true)) return { c: "o", t: `${md(dayOf(d))} ${ACT.n(kind)} ${ACT.state(row, kind, d) === "cancel" ? "취소" : "없음"}` };
        const r = recOf(row, m.id, kind);
        if (!r) return { c: PRODUCTS.on("ops.serve") && kind !== "meeting" && ACT.row(kind).target !== "all" && !servedList(act.services, m.id).some((s) => s.date === addDays(d, 1)) ? "x" : "n", t: `${md(dayOf(d))} 미기록` };
        return { c: r.status[0], t: `${md(dayOf(d))} ${ATT[r.status]}${r.status === "absent" ? " · " + reasonText(r) : ""}` };
      });
      return { m, cells, L: cells.filter((x) => x.c === "l").length, X: cells.filter((x) => x.c === "a").length };
    }).sort((a, b) => b.X - a.X || b.L - a.L || byPos(a.m, b.m));

    $("#content").innerHTML = `
      <div class="page-head"><h1 class="page-title">출석</h1></div>
      ${attTabs()}
      <div class="filters" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
        <div class="seg" id="sKind">${Object.entries(ACT_KINDS).map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${kind === k}">${l}</button>`).join("")}</div>
        <div class="seg" id="sRange">${[[4, "4주"], [12, "12주"], [26, "6개월"]].map(([k, l]) => `<button type="button" data-r="${k}" aria-pressed="${n === k}">${l}</button>`).join("")}</div>
        <span class="small muted">${md(dayOf(weeks[0]))} – ${md(dayOf(weeks[weeks.length - 1]))} · ${kind === "meeting" ? `${ACT.n("meeting")} 있었던 ${cw.length}회` : `${cw.length}주`}</span>
      </div>
      <div class="kp4">
        <div class="ktile"><span>${label} 출석률</span><b>${r1 === null ? "–" : r1 + "%"}</b><small>지각 포함${r0 === null ? "" : ` · 직전 ${n}주 ${r0}%`}</small></div>
        <div class="ktile"><span>지각</span><b style="color:${lates.length ? "#9A6418" : "inherit"}">${lates.length}건</b><small>${ppl(lates)}명</small></div>
        <div class="ktile"><span>결석</span><b style="color:${abs.length ? "var(--bad)" : "inherit"}">${abs.length}건</b><small>${ppl(abs)}명</small></div>
        <div class="ktile ${streaks.length ? "bad" : ""}"><span>${ACT.n("meeting")} 연속 결석 ${streakLimit()}회 이상</span><b style="color:${streaks.length ? "var(--bad)" : "inherit"}">${streaks.length}명</b><small>${streaks.map((x) => esc(x.m.name)).join(", ") || "없음"}</small></div>
      </div>
      <div class="cols">
        <section class="box" style="position:relative">
          <h2>주별 추이 <span class="lg"><span><i style="background:${C.p}"></i>출석</span><span><i style="background:${C.l}"></i>지각</span><span><i style="background:${C.a}"></i>결석</span></span></h2>
          ${per.length ? `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="주별 ${label} 출석·지각·결석 인원" id="wChart">
            <g stroke="${BRAND.col("#EDE3FA")}" stroke-width="1" font-size="13" fill="${BRAND.col("#675C7E")}">${grid}</g>
            <g font-size="13" fill="${BRAND.col("#675C7E")}">${bars}</g></svg>
            <div class="tip hidden" id="wTip"></div>` : `<div class="empty">이 기간에 ${kind === "meeting" ? `있었던 ${ACT.j("meeting", "이")}` : "기록이"} 없어요.</div>`}
          <details class="small"><summary class="x2-18">표로 보기</summary>
            <table class="att-table" style="width:100%;margin-top:8px"><thead><tr><th>날짜</th><th>출석</th><th>지각</th><th>결석</th></tr></thead>
            <tbody>${per.map((w) => `<tr><td>${md(dayOf(w.d))}</td><td>${w.p}</td><td>${w.l}</td><td>${w.a}</td></tr>`).join("")}</tbody></table></details>
        </section>
        <section class="box">
          <h2>결석 사유 <span class="small muted x-b">${abs.length}건</span></h2>
          <div class="x-col x-g10">${tagCount.map(({ t, n: c }) => `<div class="pbar" style="grid-template-columns:96px minmax(0,1fr) 28px">
            <span>${t}</span><span class="track" style="height:14px;background:none"><span class="fill" style="display:block;height:14px;border-radius:4px;width:${c ? Math.max(3, Math.round(100 * c / maxT)) : 1}%;background:${c ? "rgb(var(--c-8654cb))" : "rgb(var(--c-c9b2ec))"}"></span></span><b>${c}</b></div>`).join("")}</div>
          <span class="small muted">'기타' = 칩 없이 직접 적은 사유</span>
        </section>
      </div>
      <section class="box">
        <h2>사람별 ${n}주 <span class="lg"><span><i style="background:#CFEBDD"></i>출석</span><span><i style="background:${C.l}"></i>지각</span><span><i style="background:${C.a}"></i>결석</span><span><i style="background:rgb(var(--c-f4f1f8))"></i>${kind === "meeting" ? `${ACT.n("meeting")} 없음` : !ACT.base(kind) ? `${ACT.n(kind)} 없음 · 취소${ACT.row(kind).target === "all" ? "" : " · 섬김 없음"}` : "섬김 없음"}</span><span><i style="background:#fff;border:1px dashed rgb(var(--c-c3bacf))"></i>미기록</span></span></h2>
        <div class="x-ox"><div class="heat" style="grid-template-columns:110px repeat(${weeks.length}, minmax(${n > 12 ? 14 : 22}px, 1fr)) 40px 40px;min-width:${110 + weeks.length * (n > 12 ? 16 : 26) + 90}px">
          <span></span>${weeks.map((d, i) => `<span class="h">${n <= 12 || i % 2 === 0 ? md(dayOf(d)) : ""}</span>`).join("")}<span class="h">지각</span><span class="h">결석</span>
          ${rowsP.map(({ m, cells, L, X }) => `<a class="n" href="#member/${m.id}">${esc(m.name)}</a>${cells.map((x) => `<span class="c ${x.c}" title="${esc(x.t)}"></span>`).join("")}
            <span class="t" style="color:#9A6418">${L}</span><span class="t x-bad">${X}</span>`).join("") || `<span class="small muted x2-46">기록이 없어요</span>`}
        </div></div>
        <span class="small muted">칸에 마우스를 올리면 날짜와 결석 사유가 보여요 · 이름을 누르면 멤버 상세로 가요 · 결석 많은 순</span>
      </section>`;

    bindAttTabs();
    $("#sKind").onclick = (e) => { const b = e.target.closest("button"); if (b) { A.skind = b.dataset.k; renderAttStats(); } };
    $("#sRange").onclick = (e) => { const b = e.target.closest("button"); if (b) { A.srange = +b.dataset.r; renderAttStats(); } };
    const tip = $("#wTip"), chart = $("#wChart");
    chart?.querySelectorAll(".wbar").forEach((g) => {
      g.addEventListener("mouseenter", () => {
        const w = per[+g.dataset.i];
        const absNames = w.rs.filter((r) => r.status === "absent").map((r) => `${esc(memberName(r.member_id))} ${esc(reasonText(r))}`);
        tip.innerHTML = `<b>${md(dayOf(w.d))} ${label}</b><br>출석 ${w.p} · 지각 ${w.l} · 결석 ${w.a}${absNames.length ? `<br>결석: ${absNames.join(", ")}` : ""}`;
        const box = chart.getBoundingClientRect(), gb = g.getBoundingClientRect(), host = chart.parentElement.getBoundingClientRect();
        tip.classList.remove("hidden");
        tip.style.left = Math.min(gb.left - host.left + gb.width / 2 - 20, host.width - tip.offsetWidth - 8) + "px";
        tip.style.top = (box.top - host.top + 20) + "px";
      });
      g.addEventListener("mouseleave", () => tip.classList.add("hidden"));
    });
  }

  // ================================================================ 섬김 일정 (한 달: 토요 연습 · 주일 · 사역)
  const SC = { month: null };
  const REC_LABEL = { skill: ["실력 균형", "주마다 숙련도 평균을 비슷하게 (싱어끼리 · 밴드끼리)"], get balance() { return ["골고루", `섬김 횟수(${WK.name}+사역)가 적은 사람 먼저`] },
    get consecutive() { return ["연속 감점", `2주 연속은 작게, 3주 이상은 크게 감점 (같은 주말 ${WK.name}+사역은 한 번)`] }, gender: ["성비", "인도자+싱어 남녀가 되도록 반반 (최소 1명씩은 순서와 상관없이 지켜요)"] };

  async function renderSchedule() {
    if (!SC.month) SC.month = defaultMonth();
    const month = SC.month, next = addMonths(month, 1);
    const sundays = sundaysOf(month), sats = sundays.map((d) => addDays(d, -1));
    await ensureSaturdays(sats);
    const [tm, sv, ms, mo] = await Promise.all([
      sb.from("team_meetings").select("id, meeting_date, practice_start, practice_end, practice_cancelled").in("meeting_date", sats),
      sb.from("services").select("id, service_date, start_time, end_time, status").is("ministry_id", null).in("service_date", sundays),
      sb.from("services").select("ministry_id").not("ministry_id", "is", null).gte("service_date", month).lt("service_date", next),
      sb.from("availability_months").select("*").eq("month", month).maybeSingle(),
    ]);
    if (ms.error) { $("#content").innerHTML = `<div class="empty">섬김 일정을 불러오지 못했어요. migration_010을 실행했는지 확인해 주세요.</div>`; return console.error(ms.error); }
    // 023: 토요 연습 시간 변경 투표
    const { data: votes } = await sb.rpc("practice_vote_board", { p_dates: sats });
    const voteOf = (d) => (votes || []).find((v) => v.date === d);
    const ids = !PRODUCTS.on("ops.ministry") ? [] : [...new Set((ms.data || []).map((x) => x.ministry_id))];   // 4.2.15 사역 스위치
    const { data: mins } = ids.length ? await sb.from("ministries").select("*, services(id, service_date, label, start_time, end_time, status, sort_order), ministry_practices(*), ministry_poll(member_id)").in("id", ids) : { data: [] };
    const sids = (mins || []).flatMap((m) => m.services.map((s) => s.id));
    const { data: mav } = sids.length ? await sb.from("ministry_availability").select("service_id, member_id, available").in("service_id", sids) : { data: [] };
    const st = S.settings;
    const meet = (d) => (tm.data || []).find((x) => x.meeting_date === d);
    const svcOf = (d) => (sv.data || []).find((x) => x.service_date === d);
    const list = (mins || []).map((m) => {
      const svs = m.services.slice().sort((a, b) => a.service_date.localeCompare(b.service_date) || (a.sort_order - b.sort_order));
      return { ...m, svs, first: svs[0].service_date, last: svs[svs.length - 1].service_date };
    }).sort((a, b) => a.first.localeCompare(b.first));
    const availN = (m) => new Set((mav || []).filter((a) => a.available && m.svs.some((s) => s.id === a.service_id)).map((a) => a.member_id)).size;
    const respChip = (m) => m.response_mode === "monthly" ? `<span class="chip chip-gray">${monthLabel(monthOf(m.first))} 월말 응답</span>`
      : m.response_open ? `<span class="chip chip-solid">따로 받기${m.response_deadline ? " · " + md(m.response_deadline) + "까지" : ""}</span>` : `<span class="chip chip-gray">따로 받기 · 마감</span>`;
    const pracChip = (m) => {
      const pr = m.ministry_practices.slice().sort((a, b) => a.practice_date.localeCompare(b.practice_date));
      if (pr.length) return `<span class="chip chip-ok">${mdw(pr[0].practice_date)} ${hm(pr[0].start_time)} 확정${pr.length > 1 ? ` 외 ${pr.length - 1}` : ""}</span>`;
      if (m.practice_mode === "poll" && m.poll_open) return `<span class="chip chip-warn">가능 시간 취합 중 · ${m.ministry_poll.length}/${availN(m)}</span>`;
      return `<span class="chip chip-gray">연습 미정</span>`;
    };
    const voteChip = (d, mt) => {
      const v = voteOf(d);
      if (!v) return mt?.practice_cancelled ? `<span class="chip chip-bad">연습 취소</span>` : `<span class="small muted">—</span>`;
      if (v.state === "voting") return `<button type="button" class="chip chip-warn chipbtn" data-vote="${d}">${v.ended ? "투표 마감 · 결정 필요" : "투표 중"} · 가능 ${v.yes.length} · 불가 ${v.no.length}${v.pending.length ? ` · 미응답 ${v.pending.length}` : ""}</button>`;
      const t = { confirmed: ["chip-ok", "바꾼 시간 확정"], reverted: ["chip-gray", "원래 시간으로"], cancelled: ["chip-bad", "연습 취소"] }[v.state];
      return `<button type="button" class="chip ${t[0]} chipbtn" data-vote="${d}">${t[1]}${v.poll_id ? ` · 가능 ${v.yes.length} · 불가 ${v.no.length}` : ""}</button>`;
    };
    const timeBtn = (kind, d, [a, b], edited) => `<button type="button" class="tm ${edited ? "edited" : ""}" data-time="${kind}" data-d="${d}" title="눌러서 이날 시간 바꾸기">${hm(a)} – ${hm(b)}${edited ? ` <u>수정됨</u>` : ""}</button>`;
    const minRow = (m) => `<tr class="mrowx"><td>${m.first === m.last ? mdw(m.first) : `${md(m.first)} – ${md(m.last)}`}</td>
      <td><span class="kind"><i class="dot m"></i>${esc(m.name)}</span> <span class="chip chip-violet">사역${m.svs.length > 1 ? ` · 예배 ${m.svs.length}` : ""}</span></td>
      <td>${m.svs.length === 1 && m.svs[0].start_time ? `<b>${timeRange(m.svs[0].start_time, m.svs[0].end_time)}</b>` : `<span class="small muted">예배별 시간</span>`}</td>
      <td>${respChip(m)}</td><td>${pracChip(m)}</td><td><a class="btn btn-ghost btn-sm" href="#ministry/${m.id}">열기</a></td></tr>`;
    const used = new Set();
    const weeks = sundays.map((sun) => {
      const sat = addDays(sun, -1), mt = meet(sat), sv1 = svcOf(sun);
      const these = list.filter((m) => !used.has(m.id) && m.first > addDays(sun, -7) && m.first <= sun);
      these.forEach((m) => used.add(m.id));
      return `<tr class="wk"><td colspan="6">${fmtDate(sun, { month: "long", day: "numeric" })} ${WK.name} 주간</td></tr>
        <tr><td>${mdw(ACT.date("practice", sat))}</td><td><span class="kind"><i class="dot"></i>${ACT.n("practice")}</span></td><td>${mt?.practice_cancelled
            ? `<button type="button" class="tm edited" data-time="sat" data-d="${sat}" title="눌러서 바꾸기">연습 없음 <u>당일 ${ACT.s("rehearsal")}</u></button>` : timeBtn("sat", sat, satTime(mt, st), !!mt?.practice_start)}</td>
          <td><span class="chip chip-gray">${monthLabel(month)} 월말 응답</span></td><td>${voteChip(sat, mt)}</td><td></td></tr>
        ${these.filter((m) => m.first < sun).map(minRow).join("")}
        <tr><td>${mdw(sun)}</td><td><span class="kind"><i class="dot"></i>${WK.name} 섬김</span></td><td>${timeBtn("sun", sun, sunTime(sv1, st), !!sv1?.start_time)}</td>
          <td><span class="chip chip-gray">${monthLabel(month)} 월말 응답</span></td><td class="small muted">${md(ACT.date("practice", sat))} ${ACT.n("practice")}</td><td></td></tr>
        ${these.filter((m) => m.first >= sun).map(minRow).join("")}`;
    }).join("");
    const rest = list.filter((m) => !used.has(m.id));
    const pollingN = list.filter((m) => !m.ministry_practices.length).length;
    const openN = (mo.data?.is_open ? 1 : 0) + list.filter((m) => m.response_mode === "separate" && m.response_open).length;

    $("#content").innerHTML = `
      <div class="page-head">${monthNav("섬김 일정", month)}
        <div class="row"><button type="button" class="btn btn-ghost" id="scDefaults">기본 시간 설정</button>${PRODUCTS.on("ops.ministry") ? `<button type="button" class="btn btn-primary" id="scAdd">+ 사역 추가</button>` : ""}</div></div>
      <p class="lead">${ACT.n("practice")}·${WK.name}은 매달 자동으로 생겨요. 시간을 누르면 그날만 바꿀 수 있고, 바꾼 시간은 보라색으로 보여요.</p>
      <div class="kp4">
        <div class="ktile"><span>${WK.name} 섬김</span><b>${sundays.length}회</b><small>${ACT.n("practice")} ${sats.length}회 · 기본 ${hm(st.sunday_start)}–${hm(st.sunday_end)}</small></div>
        <div class="ktile"><span>추가 사역</span><b>${list.length}건</b><small>${list.map((m) => esc(m.name)).join(" · ") || "없음"}</small></div>
        <div class="ktile"><span>응답 받는 중</span><b>${openN}건</b><small>${[mo.data?.is_open && `${monthLabel(month)} 월말 응답`, ...list.filter((m) => m.response_mode === "separate" && m.response_open).map((m) => esc(m.name))].filter(Boolean).join(" · ") || "없음"}</small></div>
        <div class="ktile"><span>연습 일정 미정</span><b style="color:${pollingN ? "var(--warn)" : "inherit"}">${pollingN}건</b><small>${list.filter((m) => !m.ministry_practices.length).map((m) => esc(m.name)).join(" · ") || "모두 정해짐"}</small></div>
      </div>
      <section class="box x2-49"><div class="x-ox">
        <table class="sched"><thead><tr><th style="width:120px">날짜</th><th>일정</th><th style="width:190px">시간</th><th class="x2-50">응답</th><th class="x2-50">연습</th><th class="x2-51"></th></tr></thead>
          <tbody>${weeks}${rest.length ? `<tr class="wk"><td colspan="6">그 외</td></tr>${rest.map(minRow).join("")}` : ""}</tbody></table></div></section>`;

    bindMonthNav((n) => { SC.month = addMonths(SC.month, n); renderSchedule(); });
    if ($("#scAdd")) $("#scAdd").onclick = () => openMinistryEdit(null);
    $("#scDefaults").onclick = () => nav("settings/team");   // 4.2.7.1 기본 시간은 설정 › 팀 한 곳에서
    $$("[data-time]").forEach((b) => b.addEventListener("click", () => {
      const d = b.dataset.d, sat = b.dataset.time === "sat";
      if (sat) return openSatTime(d, { mt: meet(d), vote: voteOf(d), svc: svcOf(addDays(d, 1)), after: renderSchedule });
      const cur = sunTime(svcOf(d), st);
      modal({
        step: `${WK.name} 섬김 시간`, title: `${mdw(d)} ${WK.name} 섬김`,
        body: `<div class="row"><label class="field">시작<input type="time" id="tA" value="${hm(cur[0])}" step="600"></label><label class="field">끝<input type="time" id="tB" value="${hm(cur[1])}" step="600"></label></div>
          <p class="small muted x-m0">이날만 바뀌어요. 기본 시간: ${hm(st.sunday_start)}–${hm(st.sunday_end)}</p>
          <button type="button" class="btn btn-ghost btn-sm x-ss" id="tReset">기본 시간으로</button>`,
        confirmLabel: "저장",
        onConfirm: async (close) => {
          const a = $("#tA").value, z = $("#tB").value;
          if (!a || !z || z <= a) throw new Error("끝나는 시간이 시작보다 늦어야 해요.");
          await setDayTime(false, d, a, z); close(); toast("시간을 바꿨어요"); renderSchedule();
        },
      });
      $("#tReset").onclick = async () => { await setDayTime(false, d, null, null); closeModal(); toast("기본 시간으로 되돌렸어요"); renderSchedule(); };
    }));
    $$("[data-vote]").forEach((b) => b.addEventListener("click", () => openSatDecision(b.dataset.vote, { mt: meet(b.dataset.vote), vote: voteOf(b.dataset.vote), svc: svcOf(addDays(b.dataset.vote, 1)), after: renderSchedule })));
    async function setDayTime(sat, d, a, z) {
      if (sat) {
        const { error } = await sb.from("team_meetings").update({ practice_start: a, practice_end: z }).eq("meeting_date", d);
        if (error) throw new Error("저장하지 못했습니다");
      } else {
        let s = svcOf(d);
        if (!s && a) ({ data: s } = await sb.from("services").insert({ service_date: d }).select().single());
        if (s) { const { error } = await sb.from("services").update({ start_time: a, end_time: z }).eq("id", s.id); if (error) throw new Error("저장하지 못했습니다"); }
      }
    }
  }

  // ---------------------------------------------------------------- 023: 토요 연습 시간 변경 · 투표 · 취소
  //  대상(자동): 다음 날 주일 배치 인원 → 배치 전이면 월말 응답에서 그 토요일 연습 '가능'인 사람. 고칠 수 있어요
  async function satTargets(d) {
    const sun = addDays(d, 1), act = new Set(S.members.filter((m) => m.is_active).map((m) => m.id));
    const { data: sv } = await sb.from("services").select("id, assignments(member_id)").is("ministry_id", null).eq("service_date", sun).maybeSingle();
    const ids = [...new Set((sv?.assignments || []).map((a) => a.member_id).filter((id) => id && act.has(id)))];
    if (ids.length) return { ids, basis: `${md(sun)} ${WK.name} 배치 인원` };
    const { data: av } = await sb.from("availability").select("member_id").eq("date", d).eq("kind", "sat_practice").eq("available", true);
    return { ids: [...new Set((av || []).map((x) => x.member_id))].filter((id) => act.has(id)), basis: `배치 전 · 월말 응답에서 ${md(ACT.date("practice", d))} ${ACT.n("practice")} '가능'` };
  }
  const localDT = (dt) => { const k = new Date(dt.getTime() - dt.getTimezoneOffset() * 60e3); return k.toISOString().slice(0, 16); };
  const rangeTxt = (a, z) => `${hm(a)}–${hm(z)}`;

  /** @param {string} d @param {{ mt: any, vote: any, svc?: any, after: any }} o */
  async function openSatTime(d, { mt, vote, after }) {
    const st = S.settings, cur = satTime(mt, st);
    const T = await satTargets(d);
    const pick = new Set(T.ids);
    const others = () => S.members.filter((m) => m.is_active && !pick.has(m.id)).sort((a, b) => a.name.localeCompare(b.name, "ko"));
    const fri = new Date(`${addDays(d, -1)}T22:00:00+09:00`);
    const dl = fri.getTime() > Date.now() + 3600e3 ? fri : new Date(Math.ceil((Date.now() + 2 * 3600e3) / 1800e3) * 1800e3);
    const listHTML = () => [...pick].map((id) => `<button type="button" data-tm="${id}" aria-pressed="true">${esc(memberName(id))} ✕</button>`).join("") || `<span class="small muted">아직 아무도 없어요</span>`;
    modal({
      step: `${ACT.n("practice")} 시간`, title: `${mdw(ACT.date("practice", d))} ${ACT.n("practice")}`,
      body: `<div class="row"><label class="field">시작<input type="time" id="tA" value="${hm(cur[0])}" step="600"></label><label class="field">끝<input type="time" id="tB" value="${hm(cur[1])}" step="600"></label></div>
        <p class="small muted x-m0">이날만 바뀌어요. 기본 시간: ${hm(st.sat_practice_start)}–${hm(st.sat_practice_end)}${vote?.state === "voting" ? ` · 지금 '${rangeTxt(vote.new_start, vote.new_end)}'로 묻는 중이에요` : ""}</p>
        ${mt?.practice_cancelled ? `<div class="notice warn" style="margin:0;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="x-f1">이 주는 ${ACT.j("practice", "이")} 취소됐어요 (당일 ${ACT.s("rehearsal")}만).</span><button type="button" class="btn btn-ghost btn-sm" id="tRestore">연습 다시 열기</button></div>` : ""}
        <label class="checkrow"><input type="checkbox" id="tAsk"><span><b>대상자에게 가능 여부 묻기</b><small>투표(가능 / 불가)로 보내요 · 결과는 리더십만 봐요 · 불가 사유는 묻지 않아요</small></span></label>
        <div id="tAskBox" class="hidden" style="display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;background:var(--bg)">
          <span class="small"><b id="tAskN">${pick.size}명</b> <span class="muted">· 자동: ${esc(T.basis)} · 누르면 빠져요</span></span>
          <div class="pick-chips" id="tAskList">${listHTML()}</div>
          <select class="select" id="tAskAdd"><option value="">+ 다른 팀원 추가</option>${others().map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select>
          <label class="field">투표 마감<input type="datetime-local" id="tAskDl" class="input" value="${localDT(dl)}"></label>
        </div>
        <div class="row x-sb"><button type="button" class="btn btn-ghost btn-sm" id="tReset">기본 시간으로</button>
          ${mt?.practice_cancelled ? "" : `<button type="button" class="btn btn-ghost btn-sm x-bad" id="tCancel">이 주 연습 취소 · 당일 ${ACT.s("rehearsal")}만</button>`}</div>`,
      confirmLabel: "저장",
      onInput: (e) => {
        const ask = $("#tAsk")?.checked;
        $("#tAskBox")?.classList.toggle("hidden", !ask);
        if ($("#mOk")) $("#mOk").textContent = ask ? `저장하고 ${pick.size}명에게 묻기` : "저장";
        const x = e?.target?.closest?.("[data-tm]");
        if (x && e.type === "click") { pick.delete(x.dataset.tm); redraw(); }
        if (e?.target?.id === "tAskAdd" && e.type === "input" && e.target.value) { pick.add(e.target.value); redraw(); }
      },
      onConfirm: async (close) => {
        const a = $("#tA").value, z = $("#tB").value;
        if (!a || !z || z <= a) throw new Error("끝나는 시간이 시작보다 늦어야 해요.");
        if ($("#tAsk").checked) {
          if (!pick.size) throw new Error("물어볼 사람을 골라 주세요.");
          const dlv = $("#tAskDl").value; if (!dlv) throw new Error("투표 마감을 골라 주세요.");
          const r = await api("/api/notify", { kind: "sat_vote", date: d, start: a, end: z, member_ids: [...pick], deadline: new Date(dlv).toISOString() });
          close(); toast(`시간을 바꾸고 ${r.recipients}명에게 물었어요${r.noPushReady ? " · 푸시는 아직 설정 전" : ""}`, 3500);
        } else {
          const { error } = await sb.from("team_meetings").update({ practice_start: a, practice_end: z }).eq("meeting_date", d);
          if (error) throw new Error("저장하지 못했습니다");
          close(); toast("시간을 바꿨어요");
        }
        after?.();
      },
    });
    function redraw() {
      $("#tAskList").innerHTML = listHTML(); $("#tAskN").textContent = `${pick.size}명`;
      $("#tAskAdd").innerHTML = `<option value="">+ 다른 팀원 추가</option>${others().map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}`;
      if ($("#mOk")) $("#mOk").textContent = `저장하고 ${pick.size}명에게 묻기`;
    }
    $("#tReset").onclick = async () => {
      const { error } = await sb.from("team_meetings").update({ practice_start: null, practice_end: null }).eq("meeting_date", d);
      if (error) return toast("저장하지 못했습니다");
      closeModal(); toast("기본 시간으로 되돌렸어요"); after?.();
    };
    $("#tCancel")?.addEventListener("click", async () => { closeModal(); await modalGone(); openSatCancel(d, { vote, after }); });
    $("#tRestore")?.addEventListener("click", async () => {
      const { error } = await sb.rpc("decide_practice", { p_date: d, p_decision: "restore" });
      if (error) return toast(error.message || "바꾸지 못했어요", 4000);
      closeModal(); toast(`${ACT.j("practice", "을")} 다시 열었어요`); after?.();
    });
  }

  /** @param {string} d @param {{ mt: any, vote: any, svc?: any, after: any }} o */
  async function openSatDecision(d, { mt, vote, after }) {
    if (!vote) return;
    const names = (ids) => ids.map((id) => esc(memberName(id))).sort((a, b) => a.localeCompare(b, "ko")).join(", ") || "—";
    const cancelled = vote.state === "cancelled" || mt?.practice_cancelled;
    const stTxt = { voting: vote.ended ? "투표 마감 · 결정해 주세요" : "투표 중", confirmed: "바꾼 시간으로 확정했어요", reverted: "원래 시간으로 되돌렸어요", cancelled: `연습을 취소했어요 · 당일 ${ACT.s("rehearsal")}만` }[vote.state];
    modal({
      step: `${ACT.n("practice")} 시간 변경`, title: `${mdw(ACT.date("practice", d))} ${ACT.n("practice")}`, cancelLabel: "닫기",
      body: `<div class="x-col x-g4">
          <span><b>${vote.poll_id ? `${rangeTxt(vote.prev_start || S.settings.sat_practice_start, vote.prev_end || S.settings.sat_practice_end)} → ${rangeTxt(vote.new_start, vote.new_end)}` : "투표 없이 취소"}</b></span>
          <span class="small muted">${stTxt}${vote.poll_id && vote.deadline ? ` · 투표 마감 ${fmtDateTime(vote.deadline)}` : ""}${vote.decided_at ? ` · ${fmtDateTime(vote.decided_at)} 결정` : ""}</span></div>
        ${vote.poll_id ? `<div class="pv-res">
          <div><span class="chip chip-ok">가능 ${vote.yes.length}</span><span class="small">${names(vote.yes)}</span></div>
          <div><span class="chip chip-bad">불가 ${vote.no.length}</span><span class="small">${names(vote.no)}</span></div>
          <div><span class="chip chip-gray">미응답 ${vote.pending.length}</span><span class="small muted">${names(vote.pending)}</span></div></div>
          <p class="small muted x-m0">결과는 리더십만 봐요. '불가'는 월말 응답을 바꾸지 않고, 배치표에 경고로만 보여요 (확정하면 경고 유지, 되돌리거나 취소하면 사라져요).</p>` : ""}
        <div class="row" style="flex-wrap:wrap;gap:8px">
          ${vote.poll_id && vote.state !== "confirmed" ? `<button type="button" class="btn btn-primary btn-sm" data-dec="confirm">바꾼 시간 확정</button>` : ""}
          ${vote.poll_id && vote.state !== "reverted" ? `<button type="button" class="btn btn-ghost btn-sm" data-dec="revert">원래 시간으로</button>` : ""}
          ${cancelled ? `<button type="button" class="btn btn-ghost btn-sm" data-dec="restore">연습 다시 열기</button>` : `<button type="button" class="btn btn-ghost btn-sm x-bad" data-dec="cancel">연습 취소 · 당일 ${ACT.s("rehearsal")}만</button>`}</div>
        ${vote.poll_id ? `<label class="checkrow"><input type="checkbox" id="dNotify" checked><span><b>결정을 대상자에게 알리기</b><small>투표 대상 ${vote.targets.length}명에게 알림</small></span></label>` : ""}`,
    });
    $("#mBody").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-dec]"); if (!b) return;
      const dec = b.dataset.dec;
      if (dec === "cancel") { closeModal(); await modalGone(); return openSatCancel(d, { vote, after }); }
      b.disabled = true;
      const { error } = await sb.rpc("decide_practice", { p_date: d, p_decision: dec });
      if (error) { b.disabled = false; return toast(error.message || "바꾸지 못했어요", 4000); }
      let msg = { confirm: "바꾼 시간으로 확정했어요", revert: "원래 시간으로 되돌렸어요", restore: `${ACT.j("practice", "을")} 다시 열었어요` }[dec];
      if ($("#dNotify")?.checked) {
        try { const r = await api("/api/notify", { kind: "sat_decide", date: d, decision: dec }); if (r.recipients) msg += ` · ${r.recipients}명에게 알렸어요`; }
        catch (err) { msg += ` · 알리지 못했어요 (${err.message})`; }
      }
      closeModal(); toast(msg, 3500); after?.();
    });
  }

  async function openSatCancel(d, { vote, after }) {
    const sun = addDays(d, 1);
    const { data: svc } = await sb.from("services").select("id, start_time, end_time").is("ministry_id", null).eq("service_date", sun).maybeSingle();
    const cur = sunTime(svc, S.settings);
    const T = vote?.poll_id ? { ids: vote.targets, basis: "투표 대상" } : await satTargets(d);
    modal({
      step: `${ACT.n("practice")} 취소`, title: `${mdw(ACT.date("practice", d))} ${ACT.n("practice")} 취소`, danger: true, confirmLabel: "연습 취소",
      body: `<p class="x-m0">${mdw(ACT.date("practice", d))} ${ACT.n("practice")} 없이 <b>${mdw(sun)} 당일 ${ACT.s("rehearsal")}</b>로만 해요.</p>
        <ul class="small" style="margin:0;padding-left:18px;line-height:1.7">
          <li>이 주 ${ACT.n("practice")} 출석은 체크하지 않아요 (통계 · 지각에서 빠져요). 적어 둔 기록이 있으면 지워요</li>
          <li>${ACT.s("rehearsal")} 출석은 그대로예요. ${ACT.j("meeting", "은")} 따로예요</li>
          <li>이 주는 배치표의 '${ACT.dc("practice")} 연습 불가 → 섬김 불가' 규칙을 쓰지 않아요</li></ul>
        <div class="field"><span>${md(sun)} ${WK.name}(${ACT.s("rehearsal")}) 시간 <span class="hint">· 바꾸면 그 ${WK.name} 섬김 시간이 함께 바뀌어요</span></span>
          <div class="row"><input type="time" id="cA" class="input x-wa" value="${hm(cur[0])}" step="600"><span>–</span><input type="time" id="cB" class="input x-wa" value="${hm(cur[1])}" step="600"></div></div>
        <label class="checkrow"><input type="checkbox" id="cNotify" checked><span><b>대상자에게 알리기</b><small>${T.ids.length}명 · ${esc(T.basis)} · ${ACT.s("rehearsal")} 시간 포함</small></span></label>`,
      onConfirm: async (close) => {
        const a = $("#cA").value, z = $("#cB").value;
        if (!a || !z || z <= a) throw new Error(`${WK.name} 끝나는 시간이 시작보다 늦어야 해요.`);
        const changed = a !== hm(cur[0]) || z !== hm(cur[1]);
        const { data, error } = await sb.rpc("decide_practice", { p_date: d, p_decision: "cancel", p_sun_start: changed ? a : null, p_sun_end: changed ? z : null });
        if (error) throw new Error(error.message || "취소하지 못했어요");
        let msg = `${ACT.j("practice", "을")} 취소했어요${data?.removed ? ` · 출석 기록 ${data.removed}건 지움` : ""}`;
        if ($("#cNotify").checked && T.ids.length) {
          try { const r = await api("/api/notify", { kind: "sat_decide", date: d, decision: "cancel", member_ids: T.ids }); if (r.recipients) msg += ` · ${r.recipients}명에게 알렸어요`; }
          catch (err) { msg += ` · 알리지 못했어요 (${err.message})`; }
        }
        close(); toast(msg, 4000); after?.();
      },
    });
  }

  // ---------------------------------------------------------------- 사역 추가·수정
  async function openMinistryEdit(mi) {
    const ps = window.__allPositions || [];
    let svs = mi ? mi.services.slice().sort((a, b) => a.service_date.localeCompare(b.service_date) || a.sort_order - b.sort_order).map((s) => ({ ...s }))
      : [{ label: "본 섬김", service_date: "", start_time: "19:00", end_time: "21:00" }];
    let prs = mi ? (mi.ministry_practices || []).map((p) => ({ ...p })) : [];
    const targets = new Set(mi ? (mi.ministry_targets || []).map((t) => t.member_id) : []);
    const f = mi ? { ...mi } : { name: "", response_mode: "monthly", response_open: true, response_deadline: null, target_mode: "all", required_positions: [],
      practice_mode: "poll", poll_from: null, poll_to: null, poll_day_start: "10:00", poll_day_end: "23:00", practice_minutes: 120, poll_deadline: null };
    const svcRows = () => svs.map((s, i) => `<div class="svc" data-i="${i}">
        <input class="input" data-k="label" value="${esc(s.label || "")}" placeholder="예배 ${i + 1}" maxlength="30">
        <input class="input" type="date" data-k="service_date" value="${s.service_date || ""}">
        <input class="input" type="time" data-k="start_time" value="${hm(s.start_time)}" step="600"><span class="muted">–</span>
        <input class="input" type="time" data-k="end_time" value="${hm(s.end_time)}" step="600">
        <button type="button" class="lu-x" data-delsvc="${i}" aria-label="예배 빼기" ${svs.length < 2 ? "disabled" : ""}>${XSVG}</button></div>`).join("");
    const prRows = () => prs.map((p, i) => `<div class="svc pr" data-p="${i}">
        <input class="input" type="date" data-k="practice_date" value="${p.practice_date || ""}">
        <input class="input" type="time" data-k="start_time" value="${hm(p.start_time)}" step="600"><span class="muted">–</span>
        <input class="input" type="time" data-k="end_time" value="${hm(p.end_time)}" step="600">
        <button type="button" class="lu-x" data-delpr="${i}" aria-label="연습 빼기">${XSVG}</button></div>`).join("") || `<span class="small muted">아직 없어요</span>`;
    const mins = [90, 120, 150];
    const radio = (name, v, cur, title, sub) => `<label class="radio1 ${cur === v ? "on" : ""}"><input type="radio" name="${name}" value="${v}" ${cur === v ? "checked" : ""}><span><b>${title}</b><small>${sub}</small></span></label>`;
    const people = servingMembers().sort(byPos);
    // 후보 날짜: 기간 / 날짜 고르기(달력)
    let pdMode = f.poll_dates?.length ? "pick" : "range";
    const pdSet = new Set(f.poll_dates || []);
    let calMonth = monthOf(f.poll_dates?.[0] || f.poll_from || svs[0]?.service_date || todayISO());
    const calHTML = () => {
      const first = calMonth, offset = dowOf(first), last = addDays(addMonths(first, 1), -1);
      const svcDays = new Set(svs.map((x) => x.service_date).filter(Boolean));
      const cells = [];
      for (let i = 0; i < offset; i++) cells.push(`<span></span>`);
      for (let d = first; d <= last; d = addDays(d, 1)) {
        const dw = dowOf(d);
        cells.push(`<button type="button" data-d="${d}" aria-pressed="${pdSet.has(d)}" class="${svcDays.has(d) ? "svcday" : ""} ${dw === 0 || dw === 6 ? "we" : ""}" aria-label="${mdw(d)}${svcDays.has(d) ? " 섬김 날" : ""}">${+d.slice(8)}</button>`);
      }
      return `<div class="calhead"><button type="button" class="btn btn-ghost btn-sm" data-cal="-1" aria-label="이전 달">‹</button><b>${calMonth.slice(0, 4)}년 ${monthLabel(calMonth)}</b>
        <button type="button" class="btn btn-ghost btn-sm" data-cal="1" aria-label="다음 달">›</button><span class="small muted x-mla">후보 ${pdSet.size}일${pdSet.size ? " · " + [...pdSet].sort().slice(0, 6).map(md).join(", ") + (pdSet.size > 6 ? " …" : "") : ""}</span></div>
        <div class="cal"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span>${cells.join("")}</div>
        <span class="small muted"><i class="calkey"></i> 섬김(예배) 날</span>`;
    };

    modal({
      step: mi ? "사역 수정" : "사역 추가", title: mi ? `${mi.name} 수정` : "사역 추가", wide: true,
      body: `<label class="field">사역 이름<input type="text" id="miName" maxlength="40" value="${esc(f.name)}" placeholder="예: 원스텝, 대청 사역, 가을 수련회"></label>
        <div class="sec"><h4>① 섬김 일시</h4>
          <div class="svc head"><span>이름</span><span>날짜</span><span>시작</span><span></span><span>끝</span><span></span></div>
          <div id="svcRows">${svcRows()}</div>
          <button type="button" class="btn btn-ghost btn-sm x-ss" id="addSvc">+ 예배 추가</button>
          <p class="small muted x-m0">수련회처럼 예배가 여러 번이면 예배마다 한 줄씩 넣어요. 응답도 예배별로 받아요.</p></div>
        <div class="sec"><h4>② 섬김 가능 여부 응답</h4>
          <div class="radios" id="rMode">${radio("rmode", "monthly", f.response_mode, "월말 섬김 응답에 포함", "그 달 응답에 같이 나와요")}${radio("rmode", "separate", f.response_mode, "따로 바로 받기", "급하거나 큰 사역 · 마감일 지정")}</div>
          <div class="row ${f.response_mode === "separate" ? "" : "hidden"}" id="rDeadline"><span class="small x2-5">응답 마감</span><input type="date" class="input" id="miRDl" value="${f.response_deadline || ""}" style="width:auto"></div>
          <div class="row"><span class="small x2-5">응답 대상</span><div class="seg" id="tMode"><button type="button" data-v="all" aria-pressed="${f.target_mode === "all"}">활동 중 전체</button><button type="button" data-v="custom" aria-pressed="${f.target_mode === "custom"}">직접 고르기</button></div></div>
          <div id="tPick" class="pick-people ${f.target_mode === "custom" ? "" : "hidden"}">${people.map((m) => `<label><input type="checkbox" value="${m.id}" ${targets.has(m.id) ? "checked" : ""}>${esc(m.name)}<small>${esc(POS_SHORT[m.main_position] || "")}</small></label>`).join("")}</div>
          <div class="row"><span class="small x2-5">필수 포지션</span><div class="seg" id="reqPos">${ps.map((p) => `<button type="button" data-v="${p.code}" aria-pressed="${f.required_positions.includes(p.code)}">${esc(POS_SHORT[p.code] || p.name)}</button>`).join("")}</div></div>
          <p class="small muted" style="margin:-4px 0 0 82px">연습 시간을 추천할 때, 고른 포지션이 빠지는 시간은 경고하고 뒤로 미뤄요. 포지션 구성은 ${WK.name}과 같아요.</p></div>
        <div class="sec"><h4>③ 연습 일정</h4>
          <div class="radios" id="pMode">${radio("pmode", "fixed", f.practice_mode, "이미 정해짐", "연습 일시를 보여 주고 가능/불가만 받아요")}${radio("pmode", "poll", f.practice_mode, "가능 시간 취합", "본 섬김 가능한 사람에게 시간을 받아요")}</div>
          <div class="subbox ${f.practice_mode === "fixed" ? "" : "hidden"}" id="pFixed"><div id="prRows">${prRows()}</div>
            <button type="button" class="btn btn-ghost btn-sm x-ss" id="addPr">+ 연습 추가</button></div>
          <div class="subbox ${f.practice_mode === "poll" ? "" : "hidden"}" id="pPoll">
            <div class="row"><span class="small x2-5">후보 날짜</span><div class="seg" id="pdMode"><button type="button" data-v="range" aria-pressed="${pdMode === "range"}">기간</button><button type="button" data-v="pick" aria-pressed="${pdMode === "pick"}">날짜 고르기</button></div></div>
            <div class="row ${pdMode === "range" ? "" : "hidden"}" id="pdRange"><span style="width:72px"></span><input type="date" class="input" id="pFrom" value="${f.poll_from || ""}" style="width:auto"><span class="muted">–</span><input type="date" class="input" id="pTo" value="${f.poll_to || ""}" style="width:auto"></div>
            <div class="calbox ${pdMode === "pick" ? "" : "hidden"}" id="pdPick">${calHTML()}</div>
            <div class="row"><span class="small x2-5">시간대</span><input type="time" class="input x-wa" id="pDS" value="${hm(f.poll_day_start)}" step="1800"><span class="muted">–</span><input type="time" class="input x-wa" id="pDE" value="${hm(f.poll_day_end)}" step="1800"><span class="small muted">모든 날짜 같게 · 30분 칸 (주말 종일 + 평일 저녁이면 넓게)</span></div>
            <div class="row"><span class="small x2-5">연습 길이</span><div class="seg" id="pLen">${mins.map((n) => `<button type="button" data-v="${n}" aria-pressed="${f.practice_minutes === n}">${n % 60 ? `${Math.floor(n / 60)}시간 30분` : `${n / 60}시간`}</button>`).join("")}<button type="button" data-v="custom" aria-pressed="${!mins.includes(f.practice_minutes)}">직접</button></div>
              <input type="number" class="input ${mins.includes(f.practice_minutes) ? "hidden" : ""}" id="pLenN" min="30" max="480" step="30" value="${f.practice_minutes}" style="width:90px"><span class="small muted ${mins.includes(f.practice_minutes) ? "hidden" : ""}" id="pLenU">분</span></div>
            <div class="row"><span class="small x2-5">응답 마감</span><input type="date" class="input" id="pDl" value="${f.poll_deadline || ""}" style="width:auto">${mi ? `<span class="small muted">${mi.poll_open ? "지금 취합 중이에요" : "취합은 사역 화면에서 열어요"}</span>` : ""}</div>
            ${mi ? "" : `<label class="checkrow" style="margin-top:2px"><input type="checkbox" id="pOpenNow" checked><span><b>응답과 함께 연습 시간도 바로 받기</b><small>본 섬김 '가능'을 누르면 바로 아래에 연습 시간 칠하기가 열려요 · 후보 날짜가 아직 안 정해졌으면 끄고, 나중에 사역 화면에서 열어요</small></span></label>`}</div></div>`,
      onInput: (e) => {
        if (!e) return;
        const t = e.target;
        const sv = t.closest?.(".svc[data-i] input"); if (sv && e.type === "input") svs[+t.closest(".svc").dataset.i][t.dataset.k] = t.value;
        const pv = t.closest?.(".svc[data-p] input"); if (pv && e.type === "input") prs[+t.closest(".svc").dataset.p][t.dataset.k] = t.value;
        if (e.type !== "click") return;
        const pm = t.closest("#pdMode button");
        if (pm) { pdMode = pm.dataset.v; $$("#pdMode button").forEach((x) => x.setAttribute("aria-pressed", String(x === pm))); $("#pdRange").classList.toggle("hidden", pdMode !== "range"); $("#pdPick").classList.toggle("hidden", pdMode !== "pick"); }
        const cm = t.closest("[data-cal]"); if (cm) { calMonth = addMonths(calMonth, +cm.dataset.cal); $("#pdPick").innerHTML = calHTML(); }
        const cd = t.closest("#pdPick [data-d]"); if (cd) { pdSet.has(cd.dataset.d) ? pdSet.delete(cd.dataset.d) : pdSet.add(cd.dataset.d); $("#pdPick").innerHTML = calHTML(); }
        if (t.closest("#addSvc")) { svs.push({ label: `예배 ${svs.length + 1}`, service_date: svs[svs.length - 1]?.service_date || "", start_time: svs[svs.length - 1]?.start_time || "", end_time: svs[svs.length - 1]?.end_time || "" }); $("#svcRows").innerHTML = svcRows(); }
        const ds = t.closest("[data-delsvc]"); if (ds && svs.length > 1) { svs.splice(+ds.dataset.delsvc, 1); $("#svcRows").innerHTML = svcRows(); }
        if (t.closest("#addPr")) { prs.push({ practice_date: "", start_time: "20:00", end_time: fromMin(toMin("20:00") + (f.practice_minutes || 120)) }); $("#prRows").innerHTML = prRows(); }
        const dp = t.closest("[data-delpr]"); if (dp) { prs.splice(+dp.dataset.delpr, 1); $("#prRows").innerHTML = prRows(); }
        const r = t.closest(".radio1 input");
        if (r) {
          $$(`input[name=${r.name}]`).forEach((x) => x.closest(".radio1").classList.toggle("on", x.checked));
          if (r.name === "rmode") $("#rDeadline").classList.toggle("hidden", r.value !== "separate");
          if (r.name === "pmode") { $("#pFixed").classList.toggle("hidden", r.value !== "fixed"); $("#pPoll").classList.toggle("hidden", r.value !== "poll"); }
        }
        const tb = t.closest("#tMode button");
        if (tb) { $$("#tMode button").forEach((x) => x.setAttribute("aria-pressed", String(x === tb))); $("#tPick").classList.toggle("hidden", tb.dataset.v !== "custom"); }
        const rq = t.closest("#reqPos button"); if (rq) rq.setAttribute("aria-pressed", String(rq.getAttribute("aria-pressed") !== "true"));
        const ln = t.closest("#pLen button");
        if (ln) { $$("#pLen button").forEach((x) => x.setAttribute("aria-pressed", String(x === ln))); const c = ln.dataset.v === "custom"; $("#pLenN").classList.toggle("hidden", !c); $("#pLenU").classList.toggle("hidden", !c); }
      },
      confirmLabel: mi ? "저장" : "추가하기",
      onConfirm: async (close) => {
        const name = $("#miName").value.trim();
        if (!name) throw new Error("사역 이름을 입력해 주세요.");
        svs.forEach((s, i) => { if (!s.label?.trim()) s.label = svs.length > 1 ? `예배 ${i + 1}` : "본 섬김"; });
        if (svs.some((s) => !s.service_date)) throw new Error("섬김 날짜를 모두 넣어 주세요.");
        if (svs.some((s) => (s.start_time && s.end_time && hm(s.end_time) <= hm(s.start_time)))) throw new Error("끝나는 시간이 시작보다 늦어야 해요.");
        const rmode = $("input[name=rmode]:checked").value, pmode = $("input[name=pmode]:checked").value;
        const lenBtn = $("#pLen [aria-pressed=true]")?.dataset.v;
        const minutes = lenBtn === "custom" ? +$("#pLenN").value : +(lenBtn || 120);
        const row = {
          name, response_mode: rmode, response_deadline: rmode === "separate" ? $("#miRDl").value || null : null,
          target_mode: $("#tMode [aria-pressed=true]").dataset.v, required_positions: $$("#reqPos [aria-pressed=true]").map((b) => b.dataset.v),
          practice_mode: pmode, poll_from: $("#pFrom").value || null, poll_to: $("#pTo").value || null, poll_dates: null,
          poll_day_start: $("#pDS").value || "10:00", poll_day_end: $("#pDE").value || "23:00", practice_minutes: minutes, poll_deadline: $("#pDl").value || null,
        };
        if (!(minutes >= 30 && minutes <= 480)) throw new Error("연습 길이는 30분~8시간 사이로 정해 주세요.");
        if (pmode === "poll" && pdMode === "pick") {
          const ds = [...pdSet].sort();
          if (!ds.length) throw new Error("연습 후보 날짜를 하루 이상 골라 주세요.");
          Object.assign(row, { poll_dates: ds, poll_from: ds[0], poll_to: ds[ds.length - 1] });
        }
        if (pmode === "poll") {
          if (!row.poll_from || !row.poll_to) throw new Error("연습 후보 기간을 정해 주세요.");
          if (row.poll_to < row.poll_from) throw new Error("후보 기간의 끝이 시작보다 빨라요.");
          if ((+new Date(row.poll_to) - +new Date(row.poll_from)) / 864e5 > 30) throw new Error("후보 기간은 31일 안으로 정해 주세요.");
          if (hm(row.poll_day_end) <= hm(row.poll_day_start)) throw new Error("하루 범위의 끝이 시작보다 늦어야 해요.");
        }
        if (pmode === "fixed" && prs.some((p) => !p.practice_date || !p.start_time || !p.end_time || hm(p.end_time) <= hm(p.start_time))) throw new Error("연습 날짜와 시간을 다시 확인해 주세요.");
        const pick = $$("#tPick input:checked").map((x) => x.value);
        if (row.target_mode === "custom" && !pick.length) throw new Error("응답 대상을 한 명 이상 골라 주세요.");
        // 사역
        let id = mi?.id;
        if (mi) { const { error } = await sb.from("ministries").update(row).eq("id", id); if (error) throw new Error("저장하지 못했습니다"); }
        // 031: 새 사역은 연습 시간 취합도 같이 열 수 있어요 (기본 켬)
        const pollNow = !mi && pmode === "poll" && !!$("#pOpenNow")?.checked;
        if (!mi) { const { data, error } = await sb.from("ministries").insert({ ...row, response_open: true, poll_open: pollNow }).select("id").single(); if (error) throw new Error("저장하지 못했습니다: " + error.message); id = data.id; }
        // 예배
        const keep = svs.filter((s) => s.id).map((s) => s.id);
        const gone = (mi?.services || []).filter((s) => !keep.includes(s.id)).map((s) => s.id);
        if (gone.length) await sb.from("services").delete().in("id", gone);
        for (let i = 0; i < svs.length; i++) {
          const s = svs[i], v = { service_date: s.service_date, label: s.label.trim(), start_time: s.start_time || null, end_time: s.end_time || null, sort_order: i };
          const { error } = s.id ? await sb.from("services").update(v).eq("id", s.id) : await sb.from("services").insert({ ...v, ministry_id: id });
          if (error) throw new Error("예배를 저장하지 못했습니다: " + error.message);
        }
        // 대상
        await sb.from("ministry_targets").delete().eq("ministry_id", id);
        if (row.target_mode === "custom") await sb.from("ministry_targets").insert(pick.map((mid) => ({ ministry_id: id, member_id: mid })));
        // 정해진 연습
        if (pmode === "fixed") {
          const pkeep = prs.filter((p) => p.id).map((p) => p.id);
          const pgone = (mi?.ministry_practices || []).filter((p) => !pkeep.includes(p.id)).map((p) => p.id);
          if (pgone.length) await sb.from("ministry_practices").delete().in("id", pgone);
          for (const p of prs) {
            const v = { practice_date: p.practice_date, start_time: p.start_time, end_time: p.end_time };
            const { error } = p.id ? await sb.from("ministry_practices").update(v).eq("id", p.id) : await sb.from("ministry_practices").insert({ ...v, ministry_id: id });
            if (error) throw new Error("연습을 저장하지 못했습니다");
          }
        }
        close(); toast(mi ? "저장했어요" : `${name}을(를) 추가했어요${pollNow ? " · 연습 시간 취합도 열었어요" : ""}`);
        if (!mi && rmode === "separate") MS.askPush = id;
        nav(`ministry/${id}`);
      },
    });
  }

  // ---------------------------------------------------------------- 사역 상세
  const MS = { tab: "respond", id: null, open: null, askPush: null };
  // 따로 받는 사역: 응답 열림 알림 (사역을 새로 만든 직후 · '응답 알림 보내기')
  async function askMinOpenPush(mi, n) {
    if (!(await notifyEnabled("minopen"))) return toast("'사역 응답 열림' 알림이 설정 › 알림에서 꺼져 있어요", 3500);
    const again = await sentAny([`minopen:${mi.id}`]);
    modal({ title: `${mi.name} 응답 알림 보내기`,
      body: `<p class="x-m0">응답 대상 ${n}명에게 '${esc(mi.name)} 섬김 응답을 받고 있어요' 푸시 알림을 보내요.${mi.practice_mode === "poll" && mi.poll_open ? " 연습 시간 취합도 열려 있어서 <b>'가능하면 연습 시간도 칠해 주세요'</b>를 같이 붙여요 (알림은 한 번만)." : ""}${again ? " <b>이미 한 번 보냈어요.</b>" : ""}</p>`,
      confirmLabel: again ? "한 번 더 보내기" : "보내기", cancelLabel: "나중에",
      onConfirm: async (close) => { const t = await sendPush("minopen", { ministry_id: mi.id }); close(); toast(`보냈어요${t}`, 4000); } });
  }
  async function renderMinistry(id) {
    if (MS.id !== id) { MS.id = id; MS.tab = "respond"; MS.open = null; V.sel = 0; V.picked = null; }
    const { data: mi, error } = await sb.from("ministries").select("*, services(*, assignments(*)), ministry_practices(*), ministry_targets(member_id)").eq("id", id).maybeSingle();
    if (error || !mi) { $("#content").innerHTML = `<div class="empty">사역을 찾을 수 없어요. <a href="#schedule">섬김 일정 ›</a></div>`; return; }
    const svs = mi.services.slice().sort((a, b) => a.service_date.localeCompare(b.service_date) || a.sort_order - b.sort_order || (a.start_time || "").localeCompare(b.start_time || ""));
    const sids = svs.map((s) => s.id);
    const prs = mi.ministry_practices.slice().sort((a, b) => a.practice_date.localeCompare(b.practice_date) || a.start_time.localeCompare(b.start_time));
    const first = svs[0]?.service_date || todayISO(), month = monthOf(first);
    const [av, poll, ans, patt, mo, near] = await Promise.all([
      sids.length ? sb.from("ministry_availability").select("*").in("service_id", sids) : { data: [] },
      sb.from("ministry_poll").select("*").eq("ministry_id", id),
      prs.length ? sb.from("practice_answers").select("*").in("practice_id", prs.map((p) => p.id)) : { data: [] },
      prs.length ? sb.from("practice_attendance").select("*").in("practice_id", prs.map((p) => p.id)) : { data: [] },
      sb.from("availability_months").select("*").eq("month", month).maybeSingle(),
      sb.from("services").select("service_date, assignments(member_id)").gte("service_date", addMonths(month, -1)).lt("service_date", addMonths(month, 1)),
    ]);
    const today = todayISO();
    const targets = mi.target_mode === "all" ? servingMembers().sort(byPos)
      : servingMembers().filter((m) => mi.ministry_targets.some((t) => t.member_id === m.id)).sort(byPos);
    const aRow = (sid, mid) => (av.data || []).find((a) => a.service_id === sid && a.member_id === mid);
    const aOf = (sid, mid) => ansV(aRow(sid, mid));
    const availPeople = targets.filter((m) => svs.some((s) => aOf(s.id, m.id) === true));
    const noPeople = targets.filter((m) => svs.length && svs.every((s) => aOf(s.id, m.id) === false));
    const pendPeople = targets.filter((m) => svs.some((s) => aOf(s.id, m.id) === undefined));
    const maybePeople = targets.filter((m) => svs.some((s) => aOf(s.id, m.id) === "maybe"));
    const polled = (poll.data || []).filter((p) => availPeople.some((m) => m.id === p.member_id));
    const pollMissing = availPeople.filter((m) => !(poll.data || []).some((p) => p.member_id === m.id));
    const monthOpen = !!mo.data?.is_open;
    const respOpen = mi.response_mode === "monthly" ? monthOpen : mi.response_open;
    const cnt = (mid, mon) => (near.data || []).filter((s) => s.service_date.slice(0, 7) === mon.slice(0, 7) && (s.assignments || []).some((a) => a.member_id === mid)).length;
    const req = mi.required_positions || [];
    const dateText = svs.length === 1 ? `${fmtDate(first, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(svs[0].start_time, svs[0].end_time)}`
      : `${md(first)} – ${md(svs[svs.length - 1].service_date)} · 예배 ${svs.length}개`;
    const respMsg = () => mi.response_mode === "monthly"
      ? `[찬양팀] ${monthLabel(month)} 섬김 응답에 ${mi.name}도 함께 있어요.\n${dateText} 가능 여부를 체크해 주세요.\n\n${location.origin}/me.html#respond`
      : `[찬양팀] ${mi.name} 섬김 응답을 받고 있어요.\n${mi.response_deadline ? fmtDate(mi.response_deadline, { month: "long", day: "numeric", weekday: "short" }) + "까지 " : ""}${svs.length > 1 ? "예배별 " : ""}가능 여부를 체크해 주세요.\n\n${location.origin}/me.html#respond`;

    const tabs = [["respond", "응답"], ["practice", "연습"], ["att", "연습 출석"]];
    $("#content").innerHTML = `
      <a href="#schedule" class="back x-ss" id="msBack">‹ ${monthLabel(month)} 섬김 일정</a>
      <div class="page-head">
        <div><h1 class="page-title">${esc(mi.name)} <span class="chip chip-violet" style="vertical-align:middle">사역</span></h1>
          <p class="muted" style="margin:4px 0 0">${esc(dateText)} · ${WK.name}과 같은 포지션 구성${req.length ? ` · 필수 ${req.map((c) => POS_SHORT[c] || positionName(c)).join("·")}` : ""}</p></div>
        <div class="row"><a class="btn btn-primary" href="#lineup" id="msLineup">배치하기</a><button type="button" class="btn btn-ghost" id="msCopy">응답 안내 보내기</button><button type="button" class="btn btn-ghost" id="msEdit">수정</button><button type="button" class="btn btn-danger" id="msDel">삭제</button></div>
      </div>
      <div class="kp4">
        <div class="ktile"><span>본 섬김 가능</span><b>${availPeople.length}명</b><small>모두 불가 ${noPeople.length} · 미응답 ${pendPeople.length}${maybePeople.length ? ` · 미정 ${maybePeople.length}` : ""} · 대상 ${targets.length}</small></div>
        ${mi.practice_mode === "poll" ? `<div class="ktile ${mi.poll_open ? "focus" : ""}"><span>연습 시간 응답</span><b>${polled.length} / ${availPeople.length}</b><small>${mi.poll_open ? "취합 중" : prs.length ? "취합 끝" : "아직 안 열었어요"}${mi.poll_deadline ? ` · ${md(mi.poll_deadline)} 마감 · ${dday(mi.poll_deadline)}` : ""}</small></div>`
          : `<div class="ktile"><span>정해진 연습</span><b>${prs.length}회</b><small>가능 여부를 응답과 함께 받아요</small></div>`}
        <div class="ktile"><span>연습 길이</span><b>${mi.practice_minutes % 60 ? `${Math.floor(mi.practice_minutes / 60)}시간 ${mi.practice_minutes % 60}분` : `${mi.practice_minutes / 60}시간`}</b><small>${mi.practice_mode === "poll" && pollDays(mi).length ? (mi.poll_dates?.length ? `후보 ${pollDays(mi).length}일 (${pollDays(mi).slice(0, 3).map(md).join(", ")}${pollDays(mi).length > 3 ? " …" : ""})` : `후보 ${md(mi.poll_from)} – ${md(mi.poll_to)}`) : ""}</small></div>
        <div class="ktile"><span>연습 일정</span>${prs.length ? `<b style="color:var(--ok);font-size:17px">${mdw(prs[0].practice_date)} ${hm(prs[0].start_time)}</b><small>${prs.length > 1 ? `외 ${prs.length - 1}회` : timeRange(prs[0].start_time, prs[0].end_time)}</small>` : `<b class="x2-13">미정</b><small>${mi.practice_mode === "poll" ? "연습 탭에서 추천 시간 확정" : "연습을 추가해 주세요"}</small>`}</div>
      </div>
      <div class="tabs" role="tablist" id="msTabs">${tabs.map(([k, l]) => `<button type="button" role="tab" data-mtab="${k}" aria-selected="${MS.tab === k}">${l}</button>`).join("")}</div>
      <div class="x-col x-g16" id="msBody"></div>`;

    $("#msBack").onclick = () => { SC.month = month; };
    $("#msLineup").onclick = () => { V.lineupMonth = month; V.view = svs.length > 1 ? mi.id : "month"; V.boardKey = null; };
    $("#msTabs").onclick = (e) => { const b = e.target.closest("[data-mtab]"); if (b && b.dataset.mtab !== MS.tab) { MS.tab = b.dataset.mtab; MS.open = null; renderMinistry(id); } };
    $("#msCopy").onclick = () => openSend({ title: `${mi.name} 응답 안내 보내기`, ctx: `min-info:${id}`, label: `${mi.name} 응답 안내`, url: mi.response_mode === "separate" ? `/me.html#respond/min:${id}` : "/me.html#respond",
      groups: [{ id: "all", label: "응답 대상", people: targets }],
      push: () => ({ title: `${mi.name} 섬김 응답을 받고 있어요`, body: `${mi.response_mode === "separate" ? dlText(mi.response_deadline) + " " : ""}${dateText} 가능 여부를 체크해 주세요`.trim() }),
      text: () => respMsg() });
    $("#msEdit").onclick = () => openMinistryEdit(mi);
    $("#msDel").onclick = () => modal({
      title: `${mi.name} 삭제`, body: `<p class="x-m0">예배·응답·연습·배치·연습 출석이 모두 지워지고 되돌릴 수 없어요.</p>`, confirmLabel: "삭제", danger: true,
      onConfirm: async (close) => { const { error } = await sb.from("ministries").delete().eq("id", id); if (error) throw new Error("삭제하지 못했습니다"); close(); toast("삭제했어요"); SC.month = month; nav("schedule"); },
    });
    const body = $("#msBody");
    const ctx = { mi, svs, prs, targets, availPeople, pendPeople, polled, pollMissing, aOf, av: av.data || [], poll: poll.data || [], ans: ans.data || [], patt: patt.data || [], respOpen, monthOpen, month, today, cnt, req, respMsg };

    // ---------- 응답 ----------
    if (MS.tab === "respond") {
      body.innerHTML = `<section class="card bordered x-row x-wrap x-ac x-g10">
          ${mi.response_mode === "monthly" ? `<span>월말 응답에 포함 · <b>${monthLabel(month)} 응답 ${monthOpen ? "받는 중" : mo.data ? "마감됨" : "아직 안 열림"}</b></span>
            <a class="btn btn-ghost btn-sm" href="#respond" id="goResp">${monthLabel(month)} 응답 현황 ›</a>`
          : `<span class="chip ${mi.response_open ? "chip-ok" : "chip-gray"}">${mi.response_open ? "응답 받는 중" : "마감됨"}</span>
            <label class="field x2-21">마감일<input type="date" id="rdl" value="${mi.response_deadline || ""}" style="min-height:40px;width:auto"></label>
            <button type="button" class="btn btn-ghost" id="rdlSave">마감일 저장</button>
            <button type="button" class="btn ${mi.response_open ? "btn-danger" : "btn-primary"}" id="rToggle">${mi.response_open ? "마감" : "다시 열기"}</button>
            ${mi.response_open ? `<button type="button" class="btn btn-ghost" id="rPush">응답 알림 보내기</button>` : ""}`}
          ${(pendPeople.length || maybePeople.length) && respOpen ? `<button type="button" class="btn btn-soft x-mla" id="rNudge">${[pendPeople.length && `미응답 ${pendPeople.length}명`, maybePeople.length && `미정 ${maybePeople.length}명`].filter(Boolean).join(" · ")} 독촉 보내기</button>` : ""}
        </section>
        <p class="lead x-m0">칸을 누르면 리더십이 직접 바꿀 수 있어요 (가능 → 미정 → 불가 → 미응답). 작은 글씨는 사유예요.${mi.target_mode === "custom" ? ` 응답 대상 ${targets.length}명만 보여요.` : ""}</p>
        <div class="evaltable"><table class="resp-table">
          <thead><tr><th>이름</th><th>포지션</th>${svs.map((s) => `<th class="x2-7">${esc(s.label || mi.name)}<br><span class="small muted x-b">${mdw(s.service_date)} ${hm(s.start_time)}</span></th>`).join("")}</tr></thead>
          <tbody>${targets.map((m) => `<tr><td class="x2-41">${esc(m.name)}</td><td class="muted small x2-42">${esc(positionName(m.main_position))}</td>
            ${svs.map((s) => { const v = aOf(s.id, m.id), rs = rsOf(aRow(s.id, m.id)); const [cls, label] = v === true ? ["a-yes", "가능"] : v === "maybe" ? ["a-maybe", "미정"] : v === false ? ["a-no", "불가"] : ["a-none", "–"];
              return `<td class="${cls}" style="border-left:1px solid var(--line)"><button type="button" class="a-btn" data-sid="${s.id}" data-mid="${m.id}" data-v="${v === undefined ? "" : v}" aria-label="${esc(m.name)} ${esc(s.label || "")} ${label}${rs ? ` (사유: ${esc(rs)})` : ""}" ${rs ? `title="${esc(rs)}"` : ""}>${label}${rs ? `<small class="a-rs">${esc(rs)}</small>` : ""}</button></td>`; }).join("")}</tr>`).join("")
            || `<tr><td colspan="99" class="muted">응답 대상이 없어요.</td></tr>`}
            <tr class="x2-14"><td colspan="2" class="small x-b">가능 인원</td>${svs.map((s) => `<td style="font-weight:600;color:var(--violet);border-left:1px solid var(--line)">${targets.filter((m) => aOf(s.id, m.id) === true).length}</td>`).join("")}</tr>
          </tbody></table></div>`;
      $("#goResp")?.addEventListener("click", () => { V.month = month; });
      $("#rdlSave")?.addEventListener("click", async () => { const { error } = await sb.from("ministries").update({ response_deadline: $("#rdl").value || null }).eq("id", id); toast(error ? "저장하지 못했습니다" : "마감일을 저장했어요"); renderMinistry(id); });
      $("#rToggle")?.addEventListener("click", async () => {
        if (mi.response_open) { const { error } = await sb.from("ministries").update({ response_open: false }).eq("id", id); toast(error ? "바꾸지 못했습니다" : "응답을 마감했어요"); return renderMinistry(id); }
        const pr = await pushRow("minopen", [`minopen:${id}`], `응답 대상 ${targets.length}명에게 '응답을 받고 있어요' 알림`);
        modal({ title: `${mi.name} 응답 다시 열기`, body: `<p class="x-m0">팀원들이 다시 응답을 바꿀 수 있어요.</p>${pr}`, confirmLabel: "다시 열기",
          onConfirm: async (close) => {
            const push = pushChecked();
            const { error } = await sb.from("ministries").update({ response_open: true }).eq("id", id);
            if (error) throw new Error("바꾸지 못했습니다");
            const t = push ? await sendPush("minopen", { ministry_id: id }) : "";
            close(); toast(`다시 열었어요${t}`, 4000); renderMinistry(id);
          } });
      });
      $("#rPush")?.addEventListener("click", () => askMinOpenPush(mi, targets.length));
      if (MS.askPush === id) { MS.askPush = null; if (mi.response_mode === "separate" && mi.response_open) askMinOpenPush(mi, targets.length); }
      $("#rNudge")?.addEventListener("click", () => {
        const dl = mi.response_mode === "separate" ? mi.response_deadline : mo.data?.deadline;
        openSend({ title: "독촉 보내기", ctx: `nudge-min:${id}`, label: `${mi.name} 응답 독촉`, url: mi.response_mode === "separate" ? `/me.html#respond/min:${id}` : "/me.html#respond",
          groups: [{ id: "resp", label: "미응답", people: pendPeople }, { id: "maybe", label: "미정으로 응답", people: maybePeople }],
          push: (sel) => sel.length === 1 && sel[0] === "maybe" ? { title: `${mi.name} 응답에 미정이 남아 있어요`, body: `${dlText(dl)} 가능 · 불가로 정해 주세요`.trim() }
            : { title: `${mi.name} 섬김 응답이 아직 남아 있어요`, body: `${dlText(dl)} 체크 부탁드려요!`.trim() },
          text: (sel, names) => sel.length === 1 && sel[0] === "maybe"
            ? `[찬양팀] ${namesNim(names)}\n${mi.name} 응답에 미정으로 남긴 칸이 있어요.${dl ? " " + dlText(dl) : ""} 가능 · 불가로 정해 주세요!\n\n${location.origin}/me.html#respond`
            : `[찬양팀] ${namesNim(names)}\n${mi.name} 섬김 응답이 아직 남아 있어요.${dl ? " " + dlText(dl) : ""} 체크 부탁드려요!\n\n${location.origin}/me.html#respond` });
      });
      $$(".a-btn[data-sid]").forEach((b) => b.addEventListener("click", async () => {
        const cur = b.dataset.v, nx = nextAns(cur);
        const key = { service_id: b.dataset.sid, member_id: b.dataset.mid };
        const { error } = nx === null ? await sb.from("ministry_availability").delete().match(key) : await sb.from("ministry_availability").upsert({ ...key, ...ansRow2(nx) });
        if (error) return toast("바꾸지 못했습니다");
        renderMinistry(id);
      }));
    }

    // ---------- 연습 ----------
    if (MS.tab === "practice") drawPractice(body, ctx);

    // ---------- 연습 출석 ----------
    if (MS.tab === "att") drawPracticeAtt(body, ctx);
  }

  // 연습 탭: 정해진 연습 목록 + (취합이면) 칠한 시간 · 추천 · 확정
  function drawPractice(body, c) {
    const { mi, svs, prs, availPeople, polled, pollMissing, ans, today } = c;
    const id = mi.id, multi = svs.length > 1;
    const svcName = (sid) => { const s = svs.find((x) => x.id === sid); return s ? (s.label || mi.name) : multi ? "모든 예배" : ""; };
    const ansOf = (pid, mid) => ansV(ans.find((a) => a.practice_id === pid && a.member_id === mid));
    const prList = prs.map((p) => {
      const yes = availPeople.filter((m) => ansOf(p.id, m.id) === true), no = availPeople.filter((m) => ansOf(p.id, m.id) === false);
      const mb = availPeople.filter((m) => ansOf(p.id, m.id) === "maybe");
      const pend = availPeople.filter((m) => ansOf(p.id, m.id) === undefined);
      return `<div class="prow"><span>${multi ? `<span class="chip chip-violet" style="margin-right:6px">${esc(svcName(p.service_id))}</span>` : ""}<b>${fmtDate(p.practice_date, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(p.start_time, p.end_time)}</b>
          ${mi.practice_mode === "fixed" ? `<span class="small muted"> · 가능 ${yes.length} · 불가 ${no.length}${no.length ? ` (${no.map((m) => esc(m.name)).join(", ")})` : ""}${mb.length ? ` · 미정 ${mb.length} (${mb.map((m) => esc(m.name)).join(", ")})` : ""}${pend.length ? ` · 미응답 ${pend.length}` : ""}</span>` : ""}</span>
        <span class="row"><button type="button" class="btn btn-ghost btn-sm" data-pcopy="${p.id}">연습 안내 보내기</button><button type="button" class="btn btn-ghost btn-sm" data-pdel="${p.id}">삭제</button></span></div>`;
    }).join("");
    let pollHTML = "";
    let wins = [];
    if (mi.practice_mode === "poll") {
      const days = pollDays(mi);
      const times = pollTimes(mi);
      const who = Object.fromEntries(polled.map((p) => [p.member_id, new Set(p.slots)]));
      const ppl = (d, t) => availPeople.filter((m) => who[m.id]?.has(`${d} ${t}`));
      const L = Math.ceil(mi.practice_minutes / 30);
      // 연속 L칸이 모두 되는 사람
      days.forEach((d) => { for (let i = 0; i + L <= times.length; i++) {
        let set = availPeople.filter((m) => who[m.id]);
        for (let k = 0; k < L; k++) set = set.filter((m) => who[m.id].has(`${d} ${times[i + k]}`));
        const missingReq = c.req.filter((pos) => !set.some((m) => posOfM(m).includes(pos)));
        wins.push({ d, i, start: times[i], end: fromMin(toMin(times[i]) + L * 30), set, missingReq });
      } });
      wins.sort((a, b) => a.missingReq.length - b.missingReq.length || b.set.length - a.set.length || a.d.localeCompare(b.d) || a.i - b.i);
      const top = [];
      for (const w of wins) { if (!w.set.length) break; if (top.some((x) => x.d === w.d && Math.abs(x.i - w.i) < L)) continue; top.push(w); if (top.length === 3) break; }
      wins = top;
      const max = Math.max(1, ...days.flatMap((d) => times.map((t) => ppl(d, t).length)));
      const col = (v) => { const r = v / max; const a = [245, 239, 252], b = [65, 10, 133]; return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * r)).join(",")})`; };
      const best = top[0];
      const heat = days.length ? `<div class="x-ox"><div class="pheat" style="grid-template-columns:96px repeat(${times.length}, minmax(18px,1fr));min-width:${96 + times.length * 20}px">
          <span></span>${times.map((t) => `<span class="h">${t.endsWith(":00") ? +t.slice(0, 2) : ""}</span>`).join("")}
          ${days.map((d) => `<span class="d">${mdw(d)}</span>${times.map((t, i) => { const p = ppl(d, t); const on = best && best.d === d && i >= best.i && i < best.i + L;
            return `<span class="c ${on ? "best" : ""}" style="background:${col(p.length)};color:${p.length > max / 2 ? "#fff" : "var(--muted)"}" title="${mdw(d)} ${t} · ${p.length}명${p.length ? ": " + esc(p.map((m) => m.name).join(", ")) : ""}">${p.length || ""}</span>`; }).join("")}`).join("")}
        </div></div>` : `<div class="empty">후보 기간을 정하면 칠한 시간이 여기에 보여요.</div>`;
      pollHTML = `<section class="card bordered x-row x-wrap x-ac x-g10">
          <span class="chip ${mi.poll_open ? "chip-warn" : "chip-gray"}">${mi.poll_open ? "가능 시간 취합 중" : "취합 닫힘"}</span>
          <span class="small muted">본 섬김 '가능' ${availPeople.length}명이 대상이에요${mi.poll_deadline ? ` · ${md(mi.poll_deadline)} 마감` : ""}</span>
          <button type="button" class="btn ${mi.poll_open ? "btn-danger" : "btn-primary"}" id="pToggle">${mi.poll_open ? "취합 마감" : "취합 열고 안내 문구 복사"}</button>
          ${multi ? `<span class="small" style="flex-basis:100%;color:var(--violet);font-weight:600">예배가 ${svs.length}개라 연습은 예배마다 따로 정해요. 배치표에서 팀을 짜면서 '연습 시간 맞추기'로 확정하는 게 편해요.</span>` : ""}
          ${mi.poll_open && pollMissing.length ? `<button type="button" class="btn btn-soft x-mla" id="pNudge">독촉 · ${pollMissing.length}명</button>` : ""}
        </section>
        <div class="cols2">
          <section class="box"><h2>연습 가능 시간 <small>칸 숫자 = 가능 인원 (${polled.length}명 응답)</small></h2>${heat}
            <div class="row small muted"><span>적음</span><span class="row x2-52">${[0, .25, .5, .75, 1].map((r) => `<i style="width:14px;height:14px;border-radius:3px;display:inline-block;background:${col(r * max)}"></i>`).join("")}</span><span>많음</span>
              <span style="margin-left:10px"><i style="width:14px;height:14px;border-radius:3px;outline:2px solid var(--violet);outline-offset:-1px;display:inline-block;vertical-align:-2px"></i> 추천 1위</span></div>
            <p class="note-box small x-m0">칸에 마우스를 올리면 가능한 사람이 보여요.</p></section>
          <section class="box"><h2>추천 연습 시간 <small>${mi.practice_minutes}분 연속 기준</small></h2>
            ${top.length ? `<div class="recw">${top.map((w, k) => {
              const missing = c.availPeople.filter((m) => !w.set.includes(m));
              return `<div class="${k === 0 ? "top" : ""}"><span class="rk ${k ? "g" : ""}">${k + 1}</span>
                <span><b>${mdw(w.d)} ${w.start} – ${w.end}</b><div class="ppl"><span>가능 ${w.set.length}명</span>${w.missingReq.map((p) => `<span class="no strong">${esc(POS_SHORT[p] || positionName(p))} 없음</span>`).join("")}${missing.slice(0, 6).map((m) => `<span class="no">${esc(m.name)}</span>`).join("")}${missing.length > 6 ? `<span>외 ${missing.length - 6}명</span>` : ""}</div></span>
                <button type="button" class="btn ${k === 0 ? "btn-primary" : "btn-ghost"} btn-sm" data-win="${k}">확정</button></div>`;
            }).join("")}</div>` : `<div class="empty x-p20">${polled.length ? `${mi.practice_minutes}분 연속으로 겹치는 시간이 아직 없어요.` : "아직 칠한 사람이 없어요."}</div>`}
            ${pollMissing.length ? `<div style="border-top:1px solid var(--tint-2);padding-top:10px"><b class="small">아직 안 낸 사람 ${pollMissing.length}명</b><div class="ppl x-mt4">${pollMissing.map((m) => `<span>${esc(m.name)}</span>`).join("")}</div></div>` : ""}
            <p class="small muted x-m0">${multi ? "여기 추천은 '가능'으로 답한 사람 전체 기준이에요. 확정할 때 예배를 골라요." : "확정하면 연습이 멤버 화면에 보이고, 취합은 닫혀요."} 연습 출석 탭에서 출석을 체크해요.</p></section>
        </div>`;
    }
    body.innerHTML = `${pollHTML}
      <section class="box"><h2>정해진 연습 <small>${prs.length}회</small></h2>
        ${prList || `<span class="small muted">${mi.practice_mode === "poll" ? "추천 시간을 확정하거나 직접 추가해요." : "연습을 추가해 주세요."}</span>`}
        <button type="button" class="btn btn-ghost btn-sm x-ss" id="prAdd">+ 연습 직접 추가</button></section>`;

    // 예배별 연습 (예배 1개면 그 예배, 여러 개면 고른 예배 · 정해진 연습은 '모든 예배'도 가능)
    const svcPick = (allowAll) => multi ? `<label class="field">어느 예배 연습인가요<select id="xS">${allowAll ? `<option value="">모든 예배</option>` : ""}${svs.map((s) => `<option value="${s.id}">${esc(s.label || mi.name)} · ${mdw(s.service_date)}</option>`).join("")}</select></label>` : "";
    const pickedSvc = () => multi ? ($("#xS")?.value || null) : svs[0]?.id || null;
    const addPractice = async (d, a, z, closePoll, sid) => {
      const { data, error } = await sb.from("ministry_practices").insert({ ministry_id: id, service_id: sid, practice_date: d, start_time: a, end_time: z }).select("id").single();
      if (error) throw new Error("연습을 저장하지 못했습니다");
      const done = new Set([...prs.map((p) => p.service_id), sid]);
      if (closePoll && mi.poll_open && (done.has(null) || svs.every((s) => done.has(s.id)))) await sb.from("ministries").update({ poll_open: false }).eq("id", id);
      return data.id;
    };
    const practicePush = () => pushRow("practice", [], "그 예배에 배치된 사람에게 '연습 시간이 정해졌어요' 알림 (배치 전이면 팀원 전체)");
    const pracMsg = (p) => `[찬양팀] ${mi.name}${multi && p.service_id ? " " + svcName(p.service_id) : ""} 연습 안내\n${fmtDate(p.practice_date, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(p.start_time, p.end_time)}에 모여요.${c.req.length ? "" : ""}\n\n${location.origin}/me.html`;
    $$("[data-win]").forEach((b) => b.addEventListener("click", async () => {
      const w = wins[+b.dataset.win];
      const pr = await practicePush();
      modal({ title: "연습 시간 확정", body: `<p class="x-m0"><b>${mdw(w.d)} ${w.start} – ${w.end}</b>로 확정할까요? 가능 ${w.set.length}명${w.missingReq.length ? ` · <span class="x-bad">${w.missingReq.map((p) => POS_SHORT[p] || positionName(p)).join("·")} 없음</span>` : ""}</p>${svcPick(false)}${pr}${msgOnly(pracMsg({ practice_date: w.d, start_time: w.start, end_time: w.end }))}`,
        confirmLabel: "확정 · 복사",
        onConfirm: async (close) => {
          const push = pushChecked();
          const pid = await addPractice(w.d, w.start, w.end, true, pickedSvc()); await copyText($("#mMsg").textContent);
          const t = push ? await sendPush("practice", { practice_id: pid }) : "";
          close(); toast(`연습을 확정했어요. 안내 문구를 복사했어요${t}`, 4000); renderMinistry(id);
        } });
    }));
    $("#prAdd").onclick = async () => {
      const pr = mi.practice_mode === "poll" ? await practicePush() : "";
      modal({ title: "연습 추가",
        body: `${svcPick(mi.practice_mode === "fixed")}<div class="row"><label class="field">날짜<input type="date" id="xD"></label><label class="field">시작<input type="time" id="xA" value="20:00" step="600"></label><label class="field">끝<input type="time" id="xB" value="${fromMin(toMin("20:00") + mi.practice_minutes)}" step="600"></label></div>${pr}`,
        confirmLabel: "추가",
        onConfirm: async (close) => {
          const d = $("#xD").value, a = $("#xA").value, z = $("#xB").value; if (!d || !a || !z || z <= a) throw new Error("날짜와 시간을 다시 확인해 주세요.");
          const push = pushChecked();
          const pid = await addPractice(d, a, z, false, pickedSvc());
          const t = push ? await sendPush("practice", { practice_id: pid }) : "";
          close(); toast(`연습을 추가했어요${t}`, 4000); renderMinistry(id);
        } });
    };
    $$("[data-pdel]").forEach((b) => b.addEventListener("click", () => modal({ title: "연습 삭제", body: `<p class="x-m0">이 연습의 가능 응답·출석 기록도 함께 지워져요.</p>`, confirmLabel: "삭제", danger: true,
      onConfirm: async (close) => { const { error } = await sb.from("ministry_practices").delete().eq("id", b.dataset.pdel); if (error) throw new Error("삭제하지 못했습니다"); close(); toast("삭제했어요"); renderMinistry(id); } })));
    // 연습 안내: 그 예배에 배치된 사람 (배치 전이면 본 섬김 '가능'인 사람)
    $$("[data-pcopy]").forEach((b) => b.addEventListener("click", () => {
      const p = prs.find((x) => x.id === b.dataset.pcopy);
      const ids = new Set(svs.filter((s) => !p.service_id || s.id === p.service_id).flatMap((s) => (s.assignments || []).map((a) => a.member_id)).filter(Boolean));
      const who = ids.size ? S.members.filter((m) => ids.has(m.id) && m.is_active) : availPeople;
      const nm = `${mi.name}${multi && p.service_id ? " " + svcName(p.service_id) : ""}`;
      openSend({ title: `${nm} 연습 안내 보내기`, ctx: `practice-info:${p.id}`, label: `${nm} 연습 안내`, url: `/me.html#practice/${p.id}`,
        groups: [{ id: "p", label: ids.size ? "배치된 사람" : "본 섬김 가능", people: who }],
        push: () => ({ title: `${nm} 연습 안내`, body: `${fmtDate(p.practice_date, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(p.start_time, p.end_time)}에 모여요` }),
        text: () => pracMsg(p) });
    }));
    $("#pToggle")?.addEventListener("click", async () => {
      if (!mi.poll_open && !pollDays(mi).length) return toast("먼저 '수정'에서 후보 날짜를 정해 주세요");
      if (mi.poll_open) {
        const { error } = await sb.from("ministries").update({ poll_open: false }).eq("id", id);
        toast(error ? "바꾸지 못했습니다" : "취합을 마감했어요"); return renderMinistry(id);
      }
      const msg = `[찬양팀] ${mi.name} 연습 시간을 맞추려고 해요.\n${mi.poll_deadline ? fmtDate(mi.poll_deadline, { month: "long", day: "numeric", weekday: "short" }) + "까지 " : ""}${mi.poll_dates?.length ? pollDays(mi).map(md).join(", ") : `${md(mi.poll_from)}~${md(mi.poll_to)}`} 중 되는 시간을 골라 주세요.\n(본 섬김 '가능'으로 응답한 분만 보여요)\n\n${location.origin}/me.html#respond`;
      const pr = await pushRow("poll", [`poll:${id}`], `본 섬김 '가능' 응답자 ${availPeople.length}명에게 '연습 시간을 골라 주세요' 알림`);
      modal({ title: `${mi.name} 연습 가능 시간 취합 열기`, body: `${pr}${msgOnly(msg)}`, confirmLabel: "열기 · 복사",
        onConfirm: async (close) => {
          const push = pushChecked();
          const { error } = await sb.from("ministries").update({ poll_open: true }).eq("id", id);
          if (error) throw new Error("바꾸지 못했습니다");
          await copyText(msg);
          const t = push ? await sendPush("poll", { ministry_id: id }) : "";
          close(); toast(`취합을 열었어요. 안내 문구를 복사했어요${t}`, 4000); renderMinistry(id);
        } });
    });
    $("#pNudge")?.addEventListener("click", () => openSend({ title: "연습 시간 독촉 보내기", ctx: `nudge-poll:${id}`, label: `${mi.name} 연습 시간 독촉`, url: "/me.html#respond/poll:all",
      groups: [{ id: "poll", label: "안 낸 사람", people: pollMissing }],
      push: () => ({ title: `${mi.name} 연습 시간을 아직 안 고르셨어요`, body: `${dlText(mi.poll_deadline)} 되는 칸을 눌러 주세요`.trim() }),
      text: (sel, names) => `[찬양팀] ${namesNim(names)}\n${mi.name} 연습 가능 시간을 아직 안 칠하셨어요.${mi.poll_deadline ? " " + dlText(mi.poll_deadline) : ""} 부탁드려요!\n\n${location.origin}/me.html#respond` }));
  }

  // 연습 출석: 이 사역에 배치된 사람
  function drawPracticeAtt(body, c) {
    const { mi, svs, prs, patt, today } = c;
    // 연습 대상: 그 예배에 배치된 사람 (예배 지정이 없으면 이 사역 전체)
    const peopleOf = (p) => [...new Set(svs.filter((s) => !p.service_id || s.id === p.service_id).flatMap((s) => (s.assignments || []).map((a) => a.member_id)).filter(Boolean))]
      .map(memOf).filter(Boolean).sort(byPos);
    const people = [...new Set(prs.flatMap((p) => peopleOf(p)))];
    const recOfP = (pid, mid) => patt.find((r) => r.practice_id === pid && r.member_id === mid);
    if (!prs.length) { body.innerHTML = `<div class="empty">정해진 연습이 아직 없어요. 연습 탭에서 확정해 주세요.</div>`; return; }
    if (!people.length) { body.innerHTML = `<div class="empty">배치된 사람이 아직 없어요. 배치표에서 먼저 배치해 주세요.</div>`; return; }
    body.innerHTML = `<p class="lead x-m0">${ACT.j("practice", "과")} 같은 규칙이에요. 결석은 사유를 골라야 저장돼요. 객원은 출석을 따로 보지 않아요.</p>
      <div class="att-cols">${prs.map((p) => {
        const people = peopleOf(p);
        const future = p.practice_date > today;
        const rs = patt.filter((r) => r.practice_id === p.id);
        const cnt = (k) => rs.filter((r) => r.status === k).length;
        return `<section class="att-col"><div class="dcard-head"><h2>${svs.length > 1 && p.service_id ? esc(svs.find((s) => s.id === p.service_id)?.label || "") + " · " : ""}${mdw(p.practice_date)} ${hm(p.start_time)}</h2><span class="small muted">${timeRange(p.start_time, p.end_time)} · ${people.length}명</span></div>
          <div class="att-sum"><span class="chip chip-ok">출석 ${cnt("present")}</span><span class="chip chip-mid">지각 ${cnt("late")}</span><span class="chip ${cnt("absent") ? "chip-bad" : "chip-gray"}">결석 ${cnt("absent")}</span><span class="chip chip-gray">미기록 ${Math.max(people.length - rs.length, 0)}</span></div>
          ${future ? `<p class="notice ok x-m0">아직 오지 않은 연습이에요. 그날부터 체크할 수 있어요.</p>` : ""}
          ${people.map((m) => {
            const r = recOfP(p.id, m.id), open = MS.open && MS.open.pid === p.id && MS.open.mid === m.id;
            return `<div class="att-row" data-p="${p.id}" data-m="${m.id}"><span class="who"><b>${esc(m.name)}</b><span>${esc(positionName(m.main_position))}${r?.status === "absent" ? ` · 결석: ${esc(reasonText(r))}` : ""}</span></span>
              <div class="seg">${ATT_KEYS.map((k) => `<button type="button" data-v="${k}" data-tone="${k}" aria-pressed="${open ? k === "absent" : r?.status === k}" ${future ? "disabled" : ""}>${ATT[k]}</button>`).join("")}</div>
              ${open ? `<div class="reason" data-reason><b class="small x-bad">결석 사유를 골라 주세요</b>
                <div class="chips">${REASON_TAGS.map((t) => `<button type="button" data-tag="${t}" aria-pressed="${r?.reason_tag === t}">${t}</button>`).join("")}</div>
                <div class="x-row x-wrap x-g6"><input type="text" maxlength="200" data-rtext value="${esc(r?.reason || "")}" placeholder="직접 입력" style="flex:1 1 160px">
                  <button type="button" class="btn btn-primary btn-sm" data-rsave>저장</button><button type="button" class="btn btn-ghost btn-sm" data-rcancel>취소</button></div></div>` : ""}</div>`;
          }).join("")}
          ${future ? "" : `<button type="button" class="btn btn-soft btn-sm x-ss" data-pall="${p.id}">남은 사람 모두 출석</button>`}</section>`;
      }).join("")}</div>`;
    const reload = () => renderMinistry(mi.id);
    body.querySelectorAll(".att-row").forEach((row) => {
      const key = { practice_id: row.dataset.p, member_id: row.dataset.m };
      const cur = recOfP(key.practice_id, key.member_id);
      row.querySelector(".seg").addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b || b.disabled) return;
        if (b.dataset.v === "absent" && cur?.status !== "absent") { MS.open = { pid: key.practice_id, mid: key.member_id }; return reload(); }
        MS.open = null;
        const { error } = cur?.status === b.dataset.v ? await sb.from("practice_attendance").delete().match(key)
          : await sb.from("practice_attendance").upsert({ ...key, status: b.dataset.v, reason_tag: null, reason: null });
        if (error) toast("저장하지 못했습니다");
        reload();
      });
      const box = row.querySelector("[data-reason]"); if (!box) return;
      box.querySelector(".chips").addEventListener("click", (e) => { const t = e.target.closest("[data-tag]"); if (!t) return; const on = t.getAttribute("aria-pressed") !== "true"; box.querySelectorAll("[data-tag]").forEach((x) => x.setAttribute("aria-pressed", String(on && x === t))); });
      box.querySelector("[data-rcancel]").onclick = () => { MS.open = null; reload(); };
      box.querySelector("[data-rsave]").onclick = async () => {
        const tag = box.querySelector("[data-tag][aria-pressed=true]")?.dataset.tag || null, text = box.querySelector("[data-rtext]").value.trim();
        if (!tag && !text) return toast("사유 칩을 고르거나 직접 적어 주세요");
        const { error } = await sb.from("practice_attendance").upsert({ ...key, status: "absent", reason_tag: tag, reason: text || null });
        if (error) return toast("저장하지 못했습니다");
        MS.open = null; reload();
      };
    });
    body.querySelectorAll("[data-pall]").forEach((b) => b.addEventListener("click", async () => {
      const rest = peopleOf(prs.find((p) => p.id === b.dataset.pall)).filter((m) => !recOfP(b.dataset.pall, m.id));
      if (!rest.length) return toast("모두 기록했어요");
      const { error } = await sb.from("practice_attendance").upsert(rest.map((m) => ({ practice_id: b.dataset.pall, member_id: m.id, status: "present" })));
      if (error) return toast("저장하지 못했습니다");
      toast(`${rest.length}명을 출석으로 기록했어요`); reload();
    }));
  }

  // ---------------------------------------------------------------- 정기 활동 (041 · 042)
  //  기본 3개: 이름 · 짧은 이름만 / 새 활동(범용): 이름 · 요일 · 기본 시간 · 주기 · 대상 · 열리는지 확인 · 빼기
  function bindActs() {
    const all = S.settings.activity_all;   // null = 표가 없음(migration_041 전)
    const canAdd = !!all && all.some((x) => "start_time" in x);   // migration_042 전이면 추가 없음
    const DAY = ["일", "월", "화", "수", "목", "금", "토"];
    const dayText = (off) => (off === 0 ? "예배 당일" : `예배 ${-off}일 전 (${DAY[(WK.dow + 7 + off) % 7]})`);
    const DO = { has_status: "열리는지 확인", asks_response: "섬김 응답", serve_required: "가능해야 배치", streak: "연속 결석 경고", self_report: "불참 미리 알리기", time_vote: "시간 바꾸기 · 투표" };
    const sun0 = nextWorship();
    const cp = (x) => JSON.parse(JSON.stringify(x));
    const L = ACT.rows.map((r) => { const row = (all || []).find((x) => x.code === r.code) || r;
      return { code: r.code, base: ACT.base(r.code), name: r.name, short: r.short || "", offset_days: row.offset_days ?? 0, start_time: row.start_time ? hm(row.start_time) : "", end_time: row.end_time ? hm(row.end_time) : "",
        rule: cp(row.rule || { type: "weekly" }), target: row.target || "lineup", has_status: !!row.has_status, asks_response: !!row.asks_response, serve_required: !!row.serve_required, row }; });
    const L0 = cp(L);   // v42.1 바꾸기 전 (영향 미리 보기)
    const upcoming = (r) => { const out = []; for (let d = sun0, i = 0; i < 60 && out.length < 3; i++, d = addDays(d, 7)) if (PROCK.hits(r, d)) out.push(d); return out; };
    const ruleCtl = (a, i) => { const r = a.rule, t = r.type;
      return `<select class="select x-wa" data-act="${i}:rtype" aria-label="주기">${[["weekly", "매주"], ["every", "N주마다"], ["monthly", "매월 몇째 주"]].map(([v, l]) => `<option value="${v}" ${t === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        ${t === "every" ? `<select class="select x-wa" data-act="${i}:n">${[2, 3, 4].map((n) => `<option value="${n}" ${+r.n === n ? "selected" : ""}>${n}주마다</option>`).join("")}</select><label class="x-row x-ac x-g4 small">기준 예배<input type="date" class="input x-wa" data-act="${i}:from" value="${esc(r.from || "")}"></label>` : ""}
        ${t === "monthly" ? `<span class="x-row x-g4 x-wrap">${[1, 2, 3, 4, 5, -1].map((w) => `<button type="button" class="btn btn-ghost btn-sm" data-actwk="${i}:${w}" aria-pressed="${r.weeks.includes(w)}" style="${r.weeks.includes(w) ? "background:var(--violet);color:#fff" : ""}">${w === -1 ? "마지막" : ["첫째", "둘째", "셋째", "넷째", "다섯째"][w - 1]}</button>`).join("")}</span>` : ""}`; };
    const draw = () => {
      $("#actBody").innerHTML = L.map((a, i) => {
        const head = `<input type="text" class="input" data-act="${i}:name" value="${esc(a.name)}" maxlength="12" style="width:140px" aria-label="활동 이름">
          <input type="text" class="input" data-act="${i}:short" value="${esc(a.short)}" maxlength="6" placeholder="짧게" style="width:76px" aria-label="짧은 이름">`;
        if (a.base) return `<div class="x-row x-ac x-g8 x-wrap" style="padding:8px 0;border-top:${i ? "1px solid var(--line)" : "0"}">${head}
          <span class="small">${a.code === "rehearsal" ? `<b>${dayText(a.offset_days)}</b>` : `<select class="select x-wa" data-act="${i}:offset_days" aria-label="${esc(a.name)} 요일">${[-6, -5, -4, -3, -2, -1, 0].map((o) => `<option value="${o}" ${a.offset_days === o ? "selected" : ""}>${dayText(o)}</option>`).join("")}</select>`} · ${PROCK.ruleText(a.rule)} · ${a.target === "all" || !PRODUCTS.on("ops.serve") ? "팀원 전체" : "그 주 섬기는 사람"}</span>
          <span class="x-row x-g4 x-wrap">${Object.entries(DO).filter(([k]) => a.row[k] && (PRODUCTS.on("ops.serve") || !["asks_response", "serve_required"].includes(k))).map(([, l]) => `<span class="chip chip-gray">${l}</span>`).join("")}</span></div>`;
        const nx = upcoming(a.rule);
        return `<div class="x-col x-g6" style="padding:10px 12px;margin-top:6px;border:1px solid var(--line);border-radius:12px">
          <div class="x-row x-ac x-g8 x-wrap">${head}<span class="chip chip-violet">새 활동</span>
            <button type="button" class="lu-x" data-actdel="${i}" aria-label="${esc(a.name || "활동")} 빼기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
          <div class="x-row x-ac x-g6 x-wrap">
            <select class="select x-wa" data-act="${i}:offset_days" aria-label="요일">${[-6, -5, -4, -3, -2, -1, 0].map((o) => `<option value="${o}" ${a.offset_days === o ? "selected" : ""}>${dayText(o)}</option>`).join("")}</select>
            <input type="time" class="input x-wa" data-act="${i}:start_time" value="${esc(a.start_time)}" aria-label="시작"><span class="small">–</span><input type="time" class="input x-wa" data-act="${i}:end_time" value="${esc(a.end_time)}" aria-label="끝">
            ${!PRODUCTS.on("ops.serve") ? "" : `<select class="select x-wa" data-act="${i}:target" aria-label="대상"><option value="lineup" ${a.target === "lineup" ? "selected" : ""}>그 주 섬기는 사람</option><option value="all" ${a.target === "all" ? "selected" : ""}>팀원 전체</option></select>`}
            <label class="x-row x-ac x-g4 small"><input type="checkbox" data-act="${i}:has_status" ${a.has_status ? "checked" : ""}>열리는지 확인 (있음 · 없음 · 미정)</label></div>
          ${!PRODUCTS.on("ops.serve") ? "" : `<div class="x-row x-ac x-g10 x-wrap">
            <label class="x-row x-ac x-g4 small"><input type="checkbox" data-act="${i}:asks_response" ${a.asks_response ? "checked" : ""}>섬김 응답 받기 (월말 응답에 칸)</label>
            <label class="x-row x-ac x-g4 small" style="${a.asks_response ? "" : "opacity:.5"}"><input type="checkbox" data-act="${i}:serve_required" ${a.serve_required ? "checked" : ""} ${a.asks_response ? "" : "disabled"}>가능해야 배치 (자동 추천 조건)</label></div>`}
          <div class="x-row x-ac x-g6 x-wrap">${ruleCtl(a, i)}</div>
          <span class="small muted">${esc(PROCK.ruleText(a.rule))} · 다음 ${nx.length ? nx.map((d) => md(addDays(d, a.offset_days))).join(", ") : "앞으로 1년 안에 없어요"}</span></div>`;
      }).join("") + (all ? "" : `<p class="small muted x-m0">migration_041을 실행하면 여기서 이름을 바꿔요.</p>`)
        + (canAdd ? `<button type="button" class="btn btn-ghost btn-sm x-ss" style="margin-top:6px" data-actadd ${L.filter((a) => !a.base).length >= 6 ? "disabled" : ""}>+ 정기 활동 추가</button>
          <span class="small muted">새 활동은 출석 · 주마다 시간 바꾸기 · 취소 · 열리는지 확인 · 섬김 응답 · 가능해야 배치까지 돼요(응답 · 배치는 migration_043 뒤). 연속 결석 · 미리 알리기 · 시간 투표는 기본 활동에만 있어요.</span>` : all ? `<p class="small muted x-m0">migration_042를 실행하면 활동을 더할 수 있어요.</p>` : "");
    };
    draw();
    const card = $("#actCard");
    card.addEventListener("input", (e) => {
      const t = e.target.closest("[data-act]"); if (!t) return;
      const [i, f] = t.dataset.act.split(":"), a = L[+i];
      if (f === "has_status") a.has_status = t.checked;
      else if (f === "asks_response") { a.asks_response = t.checked; if (!t.checked) a.serve_required = false; draw(); }
      else if (f === "serve_required") a.serve_required = t.checked;
      else if (f === "offset_days") { a.offset_days = +t.value; draw(); }
      else if (f === "rtype") { a.rule = t.value === "every" ? { type: "every", n: 2, from: sun0 } : t.value === "monthly" ? { type: "monthly", weeks: [1] } : { type: "weekly" }; draw(); }
      else if (f === "n") { a.rule.n = +t.value; draw(); }
      else if (f === "from") { a.rule.from = t.value; if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) draw(); }
      else a[f] = t.value;
    });
    card.addEventListener("click", (e) => {
      const b = e.target.closest("[data-actadd],[data-actdel],[data-actwk]"); if (!b) return;
      if (b.dataset.actadd !== undefined) {
        L.push({ code: `a_${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`, base: false, name: "", short: "", offset_days: -1, start_time: "", end_time: "", rule: { type: "weekly" }, target: "lineup", has_status: false, asks_response: false, serve_required: false, row: {} });
        draw(); $$(`#actBody [data-act="${L.length - 1}:name"]`)[0]?.focus(); return;
      }
      if (b.dataset.actdel) { L.splice(+b.dataset.actdel, 1); return draw(); }
      const [i, w] = b.dataset.actwk.split(":").map(Number), ws = L[i].rule.weeks, j = ws.indexOf(w);
      if (j >= 0) { if (ws.length > 1) ws.splice(j, 1); } else ws.push(w);
      ws.sort((x, y) => +(x === -1) - +(y === -1) || x - y); draw();
    });
    const btn = $("#actSave");
    btn.onclick = async () => {
      if (!all) return toast("migration_041을 먼저 실행해 주세요", 4000);
      const rows = L.map((a) => ({ ...a, name: a.name.trim(), short: a.short.trim() || null }));
      if (rows.some((r) => !r.name)) return toast("활동 이름을 비울 수 없어요", 3500);
      if (rows.some((r) => /[<>&"'`]/.test(r.name + (r.short || "")))) return toast("이름에 < > & \" ' ` 는 쓸 수 없어요", 3500);
      if (new Set(rows.map((r) => r.name)).size < rows.length) return toast("활동 이름이 겹쳐요", 3500);
      if (rows.some((r) => !r.base && r.start_time && r.end_time && r.end_time <= r.start_time)) return toast("끝 시간이 시작보다 늦어야 해요", 3500);
      if (rows.some((r) => !r.base && r.rule.type === "every" && !/^\d{4}-\d{2}-\d{2}$/.test(r.rule.from || ""))) return toast("N주마다는 기준 예배 날짜를 골라 주세요", 3500);
      // v42.1 저장 전 영향 미리 보기 (요일 · 주기 · 대상 · 응답 · 배치 조건 · 빼기) — 예배 요일은 설정 › 팀 › 정기 예배에서 따로 (4.2.7)
      const nr = (a) => ({ code: a.code, name: a.name.trim(), base: a.base, offset_days: a.offset_days, rule: a.rule, target: a.target, asks_response: a.asks_response, serve_required: a.asks_response && a.serve_required });
      let blocks = [];
      btn.disabled = true;
      try {
        const R = IMPACT.range(), before = L0.map(nr), after = rows.map(nr);
        const codes = before.filter((b) => { const a = after.find((x) => x.code === b.code); return !a || JSON.stringify(a) !== JSON.stringify(b); }).map((b) => b.code)
          .concat(after.filter((a) => !before.some((b) => b.code === a.code)).map((a) => a.code));
        if (codes.length) {
          const [{ data: avail }, { data: svcs }] = await Promise.all([
            sb.from("availability").select("member_id, date, kind").in("kind", [...codes, "sunday"]).gte("date", R.from),
            sb.from("services").select("service_date, status, ministry_id").gte("service_date", R.from).lte("service_date", R.to)]);
          blocks = IMPACT.acts(before.filter((b) => codes.includes(b.code)), after.filter((a) => codes.includes(a.code)),
            { avail: avail || [], svcs: (svcs || []).filter((x) => x.service_date >= R.from && x.service_date <= R.to) }, R);
        }
      } catch (e) { console.error(e); }
      btn.disabled = false;
      impactConfirm(blocks, () => save(rows));
    };
    const save = async (rows) => {
      btn.disabled = true;
      try {
        for (const r of rows.filter((x) => x.base)) {
          const cur = all.find((x) => x.code === r.code);
          if (cur && cur.name === r.name && (cur.short || null) === r.short && cur.offset_days === r.offset_days) continue;
          // v41.5: 토요 연습 · 팀모임 요일 (migration_044 뒤)
          const { error } = await sb.from("activity_types").update({ name: r.name, short: r.short, ...(cur && cur.offset_days !== r.offset_days ? { offset_days: r.offset_days } : {}) }).eq("code", r.code);
          if (error) throw new Error(error.message);
        }
        const gen = rows.filter((x) => !x.base).map((r, i) => ({ code: r.code, name: r.name, short: r.short, offset_days: r.offset_days, start_time: r.start_time || null, end_time: r.end_time || null,
          rule: r.rule, target: r.target, has_status: r.has_status, sort_order: 10 + i, active: true,
          ...(r.asks_response || r.row.asks_response ? { asks_response: r.asks_response, serve_required: r.asks_response && r.serve_required } : {}) }));
        if (gen.length) { const { error } = await sb.from("activity_types").upsert(gen); if (error) throw new Error(error.message); }
        // 뺀 활동: 출석 기록이 있으면 숨기고(안 씀), 없으면 지워요
        const gone = all.filter((x) => !ACT.base(x.code) && x.active !== false && !gen.some((g) => g.code === x.code)).map((x) => x.code);
        if (gone.length) {
          const { data: used } = await sb.from("attendance").select("kind").in("kind", gone);
          const keep = [...new Set((used || []).map((u) => u.kind))], del = gone.filter((c) => !keep.includes(c));
          if (keep.length) { const { error } = await sb.from("activity_types").update({ active: false }).in("code", keep); if (error) throw new Error(error.message); }
          if (del.length) { const { error } = await sb.from("activity_types").delete().in("code", del); if (error) throw new Error(error.message); }
        }
        S.settings = await loadSettings(true); AD.emit("settings");
        toast("정기 활동을 저장했어요 · 화면을 새로 그려요"); route();
      } catch (e) { toast(/코드 · 요일 · 켜고 끄기/.test(e.message) ? "요일을 바꾸려면 migration_044를 먼저 실행해 주세요" : /섬김 응답 · 배치 조건/.test(e.message) ? "섬김 응답 · 배치 조건은 migration_043을 실행한 뒤에 켤 수 있어요" : "저장하지 못했어요: " + e.message, 4500); }
      finally { btn.disabled = false; }
    };
  }
  // 4.2.8 팀 운영 안 '섬김(배치)' 스위치 — team_settings.features["ops.serve"] (없으면 켬)
  //  끄면: 섬김 일정 · 배치표 · 월말 응답 · 사역 메뉴, 팀원 '섬김' 탭, 대시보드 배치 · 응답 카드, 섬김 알림이 빠지고 연습 · 리허설 대상 = 팀원 전체
  //  4.2.9 찬양이 켜진 팀도 끌 수 있어요 — 콘티 › 다가오는 예배에서 예배마다 인도자를 정해요 (CONTI.pickLeader)
  function servHTML() {
    const on = PRODUCTS.on("ops.serve"), mig = "features" in (S.settings || {});
    return `<section class="card bordered x-col x-g12" id="servCard"><h2 class="x-h">섬김(배치)</h2>
        <p class="small muted x-m0">월말 응답 · 배치표 · 자동 추천 · 섬김 일정 · 사역을 써요. 안 쓰면 정기 활동 · 출석 · 시간 투표만 남고, ${ACT.n("practice")} · ${ACT.n("rehearsal")} 대상이 팀원 전체가 돼요. 데이터는 지우지 않고 숨겨요.</p>
        <div class="seg x-ss" role="group" aria-label="섬김(배치)" id="servSeg"><button type="button" data-v="on" aria-pressed="${on}">켜기</button><button type="button" data-v="off" aria-pressed="${!on}" ${!mig ? "disabled" : ""}>끄기</button></div>
        ${!mig ? `<p class="small muted x-m0">migration_048을 실행하면 바꿀 수 있어요.</p>` : PRODUCTS.on("worship") ? `<p class="small muted x-m0">안 쓰면 콘티를 쓸 인도자는 찬양 › 콘티에서 예배마다 직접 정해요.</p>` : ""}</section>`;
  }
  async function servImpact(off) {
    const today = todayISO();
    if (!off) return [{ title: "섬김(배치)을 다시 쓸까요?", lines: [`섬김 일정 · 배치표 · 월말 응답 · 사역 메뉴와 팀원 '섬김' 탭이 다시 보여요.`, `${ACT.n("practice")} · ${ACT.n("rehearsal")} 대상이 다시 <b>그 주 섬기는 사람</b>이 돼요.`,
      ...(PRODUCTS.on("worship") ? ["콘티 인도자 · 콘티 알림은 다시 배치표를 따라가요. 직접 정한 인도자는 배치표에 인도로 남아 있어요."] : []), "숨겨 두었던 배치 · 응답은 그대로 다시 보여요."] }];
    const [sv, mo, mi] = await Promise.all([
      sb.from("services").select("service_date, status, ministry_id, assignments(id)").gte("service_date", today),
      sb.from("availability_months").select("month, is_open").eq("is_open", true),
      sb.from("ministries").select("id, services(service_date)"),
    ]);
    const svcs = (sv.data || []).filter((x) => !x.ministry_id && (x.assignments || []).length), pub = svcs.filter((x) => x.status === "published").length;
    const minis = (mi.data || []).filter((m) => (m.services || []).some((x) => x.service_date >= today)).length;
    const L = [];
    if (svcs.length) L.push(`다가오는 배치표 <b>${svcs.length}개</b>${pub ? `(공개 ${pub}개)` : ""}가 숨겨져요`);
    if ((mo.data || []).length) L.push(`응답 받는 중인 <b>${mo.data.map((x) => monthLabel(x.month)).join(" · ")}</b> 섬김 응답이 숨겨지고 마감 임박 알림이 멈춰요`);
    if (minis) L.push(`다가오는 사역 <b>${minis}개</b>가 숨겨져요`);
    L.push(`${ACT.n("practice")} · ${ACT.n("rehearsal")} 대상이 <b>팀원 전체(${meetingPeople(lastSaturday()).length}명)</b>가 돼요`);
    L.push(`알림 ${["open", "minopen", "poll", "lineup", "practice"].map((k) => `'${NOTIFY_NAME[k]}'`).join(" · ")}이 안 가고, 마감 임박은 ${PRODUCTS.on("comm") ? "공지 투표만" : "안"} 보내요`);
    L.push(`팀원 화면의 '섬김' 탭(배치표 · 섬김 응답)이 빠져요`);
    if (PRODUCTS.on("worship")) {
      L.push(`콘티를 쓸 인도자는 <b>찬양 › 콘티에서 예배마다 직접 정해요</b>. 이미 배치된 예배의 인도자는 그대로예요`);
      L.push(`콘티 · 적용찬양 · 백업찬양 · 악보 알림은 그 예배 섬김자 대신 <b>팀원 전체</b>에게 가요 (사역은 그대로)`);
      L.push(`악보 올리기 · 콘티 악보 바꾸기 · BPM은 <b>밴드 포지션 팀원</b>도, 악보 필기는 <b>팀원 누구나</b> 할 수 있어요 (사역은 그대로 라인업)`);
      L.push(`밴드 마스터 · 싱어 리더 · 내 파트처럼 배치를 따라가는 콘티 기능은 이미 배치된 예배에서만 남아요`);
    }
    L.push("지우지 않아서 다시 켜면 그대로 보여요");
    return [{ title: "섬김(배치)을 끌까요?", lines: L }];
  }
  function bindServ(after) {
    $("#servSeg").onclick = async (e) => {
      const b = e.target.closest("button[data-v]"); if (!b || b.disabled) return;
      const off = b.dataset.v === "off";
      if (off === !PRODUCTS.on("ops.serve")) return;
      const blocks = await servImpact(off);
      impactConfirm(blocks, async () => {
        const f = { ...(S.settings.features || {}), "ops.serve": !off }; delete f["ops.serve_auto"];   // 4.5.1 직접 고르면 자동 표시는 없앰
        const { error } = await sb.from("team_settings").update({ features: f }).eq("id", 1);
        if (error) return toast("저장하지 못했어요: " + (/features/.test(error.message) ? "migration_048을 먼저 실행해 주세요" : error.message), 4000);
        S.settings = await loadSettings(true); AD.emit("settings"); filterAreas(); adDraw();
        toast(off ? "섬김(배치)을 껐어요 · 모임만 써요" : "섬김(배치)을 다시 켰어요", 3500); after();
      }, { confirmLabel: off ? "끄기" : "켜기", danger: off });
    };
  }
  async function opsImpact(key, off) {   // 4.2.15 사역
    if (!off) return [{ title: "사역을 다시 쓸까요?", lines: ["섬김 일정의 사역 줄 · '+ 사역 추가' · 사역 화면이 다시 보여요", "섬김 응답 · 배치표 · 콘티 · 팀원 홈과 응답에 사역이 다시 들어가요",
      `알림 ${["minopen", "poll", "practice"].map((k) => `'${NOTIFY_NAME[k]}'`).join(" · ")}이 다시 켜져요 (알림마다 켜고 끈 설정은 그대로)`, "숨겨 두었던 사역은 그대로 다시 보여요"] }];
    const today = todayISO();
    const { data } = await sb.from("ministries").select("id, name, services(service_date)");
    const up = (data || []).filter((m) => (m.services || []).some((x) => x.service_date >= today));
    const L = [];
    if (up.length) L.push(`다가오는 사역 <b>${up.length}개</b>(${up.slice(0, 3).map((m) => esc(m.name)).join(" · ")}${up.length > 3 ? " …" : ""})가 지우지 않고 숨겨져요`);
    L.push("섬김 일정의 사역 줄 · '+ 사역 추가' · 사역 화면이 빠져요");
    L.push("섬김 응답 · 배치표 · 콘티 목록 · 대시보드 할 일에서 사역이 빠져요");
    L.push("팀원 홈 · 섬김 응답에서 사역(따로 받는 응답 · 연습 시간 고르기)이 빠져요");
    L.push(`알림 ${["minopen", "poll", "practice"].map((k) => `'${NOTIFY_NAME[k]}'`).join(" · ")}이 안 가고, 마감 임박에서 사역 응답 · 연습 시간이 빠져요`);
    L.push(`${WK.name} 예배 · 월말 응답 · 배치표는 그대로예요`);
    L.push("지우지 않아서 다시 켜면 그대로 보여요");
    return [{ title: "사역을 끌까요?", lines: L }];
  }

  // ---------------------------------------------------------------- 섬김 일정 | 섬김 응답 (021: 한 메뉴)
  //  v34.3: 메뉴 '섬김 일정' 안 = 일정 | 응답 · (4.2.7: 설정은 분류 목록으로 — 안내 문구 · 백업 · 변경 기록은 '‹ 설정' 돌아가기)
  const SERVE_TABS = [["schedule", "일정"], ["respond", "응답"]];
  const PAGE_TABS = { schedule: SERVE_TABS, respond: SERVE_TABS };
  new MutationObserver(() => {
    const v = (location.hash.slice(1) || "dashboard").split("/");
    const tabs = v.length === 1 && PAGE_TABS[v[0]];
    const c = $("#content"), cur = c.querySelector(":scope > .page-tabs");
    if (!tabs) return void cur?.remove();
    if (cur && cur.dataset.v === v[0] && !c.querySelector(":scope > .u-skc")) return;
    cur?.remove();
    const first = c.firstElementChild; if (!first || first.classList.contains("u-skc")) return;   // 뼈대 로딩 중엔 안 붙여요
    const html = `<div class="tabs page-tabs" role="tablist" data-v="${v[0]}">${tabs.map(([k, l]) => `<button type="button" role="tab" data-ptab="${k}" aria-selected="${k === v[0]}">${l}</button>`).join("")}</div>`;
    if (first.classList.contains("page-head")) first.insertAdjacentHTML("afterend", html); else c.insertAdjacentHTML("afterbegin", html);   // 화면 제목 아래 · 밑줄 탭(③)
  }).observe($("#content"), { childList: true });
  $("#content").addEventListener("click", (e) => { const b = e.target.closest("[data-ptab]"); if (b && b.getAttribute("aria-selected") !== "true") nav(b.dataset.ptab); });

  // ================================================================ 바탕에 등록 (설정 분류 · 카드 · 스위치)
  AD.setCat({ key: "ops", name: "팀 운영", at: 40, product: "ops" });
  AD.card("servCard", { cat: "ops", at: 10, name: "섬김(배치)", html: () => servHTML(), bind: (c) => bindServ(c.after) });
  AD.sw("ops.ministry", { cat: "ops", at: 20, id: "minCard", name: "사역", get desc() { return `${WK.name} 예배 말고 따로 섬기는 예배(수련회 · 특별 예배 등)를 만들고, 따로 응답을 받거나 연습 가능 시간을 모아요.`; },
    impact: (off) => opsImpact("ops.ministry", off), on: () => PRODUCTS.on("ops.serve") });   // 4.2.15 사역 스위치는 섬김을 쓸 때만
  AD.card("actCard", { cat: "ops", at: 30, name: "정기 활동",
    html: (c) => { return `
      <section class="card bordered x-col x-g14" id="actCard">
        <h2 class="x-h">정기 활동</h2>
        <p class="small muted x-m0">주기마다 돌아오는 연습 · 모임 · 리허설이에요. 이름을 바꾸면 출석 · 홈 · 섬김 응답 같은 화면 글자가 따라가요(알림 문구는 설정 › 알림에서 따로). 기본 3개는 이름과 연습 · 모임 요일을 바꾸고(리허설은 예배 당일), 활동을 더하면 요일 · 시간 · 주기 · 대상을 정해요. 출석은 출석 › 주간 체크에서.</p>
        <div class="x-col x-g8" id="actBody"></div>
        <button type="button" class="btn btn-primary btn-sm x-ss" id="actSave">저장</button>
      </section>
`; },
    bind: (c) => {
    bindActs();
    }, });
  // 배치 추천 기준 — 4.2.8 섬김을 쓸 때만
  AD.card("recCard", { adv: true, cat: "ops", at: 40, name: "배치 추천 기준", on: () => PRODUCTS.on("ops.serve"),
    prep: (c) => {
      c.order = (c.set.rec_order || ["skill", "balance", "consecutive", "gender"]).slice();
      c.orderHTML = () => c.order.map((k, i) => `<div class="ordrow"><span class="n">${i + 1}</span><span><b>${REC_LABEL[k][0]}</b><br><span class="small muted">${REC_LABEL[k][1]}</span></span>
      <span class="row" style="gap:4px"><button type="button" class="btn btn-ghost btn-sm" data-up="${i}" ${i ? "" : "disabled"} aria-label="${REC_LABEL[k][0]} 위로">↑</button><button type="button" class="btn btn-ghost btn-sm" data-down="${i}" ${i < c.order.length - 1 ? "" : "disabled"} aria-label="${REC_LABEL[k][0]} 아래로">↓</button></span></div>`).join("");
    },
    html: (c) => { const set = c.set; return `
      <section class="card bordered x-col x-g12" id="recCard">
        <h2 class="x-h">배치 추천 기준</h2>
        <p class="small muted x-m0">위에 있을수록 더 크게 반영돼요.</p>
        <div class="ordrow lock"><span class="n">🔒</span><span><b>반드시 지킴</b><br><span class="small muted">${WK.name}은 ${ACT.n("practice")}·${WK.name} 모두 가능, 사역은 그 예배 가능 · 본인 포지션 · 하루 한 자리 · 다른 파트 탭에 들어간 사람은 고정 · 남녀 최소 1명씩</span></span></div>
        <div class="x-col x-g8" id="ordList">${c.orderHTML()}</div>
        <div class="row"><span class="small x-b">골고루 기본값</span><div class="seg" id="sBasis"><button type="button" data-v="month" aria-pressed="${set.rec_basis === "month"}">이번 달</button><button type="button" data-v="quarter" aria-pressed="${set.rec_basis === "quarter"}">최근 3개월</button></div></div>
        <div class="row"><button type="button" class="btn btn-ghost btn-sm" id="sRecReset">기본값으로</button><button type="button" class="btn btn-primary btn-sm" id="sRecSave">저장</button></div>
      </section>
`; },
    bind: (c) => {
      const set = c.set, orderHTML = c.orderHTML;
    const bindOrder = () => {
      $$("#ordList [data-up]").forEach((b) => b.onclick = () => { const i = +b.dataset.up; [c.order[i - 1], c.order[i]] = [c.order[i], c.order[i - 1]]; $("#ordList").innerHTML = orderHTML(); bindOrder(); });
      $$("#ordList [data-down]").forEach((b) => b.onclick = () => { const i = +b.dataset.down; [c.order[i + 1], c.order[i]] = [c.order[i], c.order[i + 1]]; $("#ordList").innerHTML = orderHTML(); bindOrder(); });
    };
    if ($("#recCard")) {
    bindOrder();
    $("#sBasis").onclick = (e) => { const b = e.target.closest("button"); if (b) $$("#sBasis button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); };
    $("#sRecReset").onclick = () => { c.order = ["skill", "balance", "consecutive", "gender"]; $("#ordList").innerHTML = orderHTML(); bindOrder(); $$("#sBasis button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === "month"))); };
    $("#sRecSave").onclick = async () => {
      const { error } = await sb.from("team_settings").update({ rec_order: c.order, rec_basis: $("#sBasis [aria-pressed=true]").dataset.v }).eq("id", 1);
      if (error) return toast("저장하지 못했습니다");
      S.settings = await loadSettings(true); V.basis = S.settings.rec_basis; toast("추천 기준을 저장했어요");
    };
    }
    } });


  // ================================================================ 4.3.1 바탕에 등록 (대시보드)
  //  원래 대시보드 한 함수에 섞여 있던 것을 제품마다 나눴어요. at = 같은 종류(할 일 · 칸 · 상자) 안의 순서
  // ---- 팀 운영: 모임 · 출석 (토요일 줄)
  AD.dash({ product: "ops",
    load: async (d) => {
      const since = addDays(d.lastSat, -7 * 15);
      await ensureSaturdays([...new Set([d.lastSat, d.thisSat])]);
      const tm = await sb.from("team_meetings").select("*, attendance(*)").gte("meeting_date", since).lte("meeting_date", d.thisSat).order("meeting_date");
      if (tm.error) console.error(tm.error);
      d.meetings = tm.data || [];
      d.mtOf = (x) => d.meetings.find((y) => y.meeting_date === x) || { meeting_status: "tbd", attendance: [] };
      d.ts = d.mtOf(d.thisSat);
    },
    load2: () => loadNurture().catch(() => null),
    bind: (d, c) => {
      c.querySelectorAll("[data-sat]").forEach((a) => a.addEventListener("click", () => { A.tab = "week"; A.sel = a.dataset.sat; A.month = monthOf(a.dataset.sat); }));
      c.querySelectorAll("[data-stats]").forEach((a) => a.addEventListener("click", () => { A.tab = "stats"; }));
    } });
  AD.dash({ product: "ops", at: 10, todo: (d, item) => {
    const ts = d.ts, thisSat = d.thisSat;
    return ts.meeting_status === "tbd" ? { todos: [item("", `${md(ACT.date("meeting", thisSat))} ${ACT.n("meeting")} 여부 정하기`, "미정", "#attendance", `data-sat="${thisSat}"`)] }
      : { done: [`${md(ACT.date("meeting", thisSat))} ${ACT.n("meeting")} ${MEETING[ts.meeting_status]}`] };
  } });
  AD.dash({ product: "ops", at: 40, todo: (d, item) => {
    const { lastSat, today, services } = d;
    const r = d.mtOf(lastSat);
    const p = servePeople(lastSat, services, r.attendance).list.length;
    const c = (k) => r.attendance.filter((x) => x.kind === k).length;
    const mtot = meetingPeople(lastSat).length;
    const gaps = [!r.practice_cancelled && p > c("practice") && `연습 ${c("practice")}/${p}`, r.meeting_status === "yes" && mtot > c("meeting") && `모임 ${c("meeting")}/${mtot}`,
      addDays(lastSat, 1) <= today && p > c("rehearsal") && `${ACT.s("rehearsal")} ${c("rehearsal")}/${p}`, r.meeting_status === "tbd" && `${ACT.n("meeting")} 여부 미정`].filter(Boolean);
    return gaps.length ? { todos: [item("", `${md(lastSat)} 출석 기록 마저 하기`, gaps.join(" · "), "#attendance", `data-sat="${lastSat}"`)] } : { done: [`${md(lastSat)} 출석 기록`] };
  } });
  AD.dash({ product: "ops", at: 30, step: (d, stp) => {
    const { thisSat, services, ts } = d, SV = PRODUCTS.on("ops.serve");
    const tsP = servePeople(thisSat, services, ts.attendance).list.length;
    const who = SV ? "섬김자" : "대상";
    // 4.2.15 연습 시간 = 그날 바꾼 시간, 없으면 설정 › 팀 기본 시간 (satTime — 팀원 화면 · 출석 화면과 같게). 예전엔 바꾼 시간만 봐서 늘 '시간 미정'
    const pr = ts.practice_cancelled ? ["취소", `당일 ${ACT.s("rehearsal")}만`, "", "#attendance", `data-sat="${thisSat}"`]
      : [(() => { const t = satTime(ts, S.settings)[0]; return t ? String(t).slice(0, 5) : "시간 미정"; })(), `${tsP ? `${who} ${tsP}명` : ""}${ts.meeting_status === "yes" ? ` · ${ACT.n("meeting")}${preN(ts) ? ` · 불참 미리 알림 ${preN(ts)}` : ""}` : ts.meeting_status === "tbd" ? ` · ${ACT.n("meeting")} 미정` : ` · ${ACT.n("meeting")} 없음`}`.replace(/^ · /, ""), ts.meeting_status === "tbd" ? "wait" : "", "#attendance", `data-sat="${thisSat}"`];
    const r0 = d.resp?.[0];
    setNavSub("schedule", `${ACT.dc("practice")} 연습 ${pr[0]}${r0 ? ` · ${monthLabel(r0.m.month).replace("월 ", "월")} 응답 ${r0.done.length}/${r0.total}` : ""}`);
    return stp(`${ACT.n("practice")} ${md(ACT.date("practice", thisSat))}`, pr);
  } });
  AD.dash({ product: "ops", at: 40, step: (d, stp) => {
    const { lastSat, thisSat, services } = d;
    const r = d.mtOf(lastSat), lp = servePeople(lastSat, services, r.attendance).list.length, c = (k) => r.attendance.filter((x) => x.kind === k).length;
    const gaps = [!r.practice_cancelled && lp > c("practice") && "연습", r.meeting_status === "yes" && meetingPeople(lastSat).length > c("meeting") && `${ACT.n("meeting")}`, lp > c("rehearsal") && `${ACT.s("rehearsal")}`].filter(Boolean);
    const att = lastSat < thisSat && gaps.length ? [`${md(lastSat)} 미기록`, gaps.join(" · "), "wait", "#attendance", `data-sat="${lastSat}"`]
      : [`${md(lastSat)} 기록 끝`, `연습 · ${ACT.n("meeting")} · ${ACT.s("rehearsal")}`, "ok", "#attendance", `data-sat="${lastSat}"`];
    setNavSub("attendance", att[0]);
    return stp("출석", att);
  } });
  AD.dash({ product: "ops", at: 30, box: (d) => {
    const { today, lastSat, thisSat, ts } = d, meetings = d.meetings;
    const past = meetings.filter((x) => x.meeting_date <= today);
    const held = past.filter((x) => x.meeting_status === "yes").slice(-7);
    const rec = held.flatMap((x) => x.attendance.filter((a) => a.kind === "meeting"));
    const rate = rec.length ? Math.round(100 * rec.filter((a) => a.status !== "absent").length / rec.length) : null;
    const people = S.members.filter((m) => m.is_active);
    const streaks = people.map((m) => ({ m, ...absenceStreak(m, meetings, today) })).filter((x) => x.n >= streakLimit()).sort((a, b) => b.n - a.n);
    const lateFrom = addDays(lastSat, -7 * (LATE_WEEKS - 1));
    const ngLows = people.map((m) => ({ m, g: ngOf(m.id) })).filter((x) => x.g && ngLow(x.g.grade)).sort((a, b) => b.g.grade.localeCompare(a.g.grade) || byPos(a.m, b.m));
    const lates = people.map((m) => ({ m, n: past.filter((x) => x.meeting_date >= lateFrom).flatMap((x) => ["practice", "rehearsal"].map((k) => recOf(x, m.id, k))).filter((r) => r?.status === "late").length }))
      .filter((x) => x.n > 0).sort((a, b) => b.n - a.n || byPos(a.m, b.m));
    return `
        <section class="box" aria-label="출석"><h2>출석 <a href="#attendance" data-stats>통계 보기</a></h2>
          <a href="#attendance" data-stats class="head-num" style="text-decoration:none;color:inherit"><b>${rate === null ? "–" : rate + "%"}</b><span class="muted">${ACT.n("meeting")} 출석률 · 최근 ${held.length}회</span></a>
          ${ts.meeting_status === "yes" && preN(ts) ? `<a href="#attendance" data-sat="${thisSat}" class="prebox"><b>${md(ACT.date("meeting", thisSat))} ${ACT.n("meeting")} 불참 미리 알림 ${preN(ts)}명</b>
            <span class="small">${preList(ts).map((r) => `${esc(memberName(r.member_id))}${reasonText(r) ? ` <span class="muted">(${esc(reasonText(r))})</span>` : ""}`).join(", ")}</span></a>` : ""}
          <div class="plist">
            ${streaks.map((x) => `<div><a class="x-plain" href="#member/${x.m.id}"><b>${esc(x.m.name)}</b> <span class="muted small">${esc(positionName(x.m.main_position))}</span></a>
              <span class="chip chip-bad">모임 ${x.n}회 연속 결석${x.lastReason ? " · " + esc(x.lastReason) : ""}</span></div>`).join("")}
            ${lates.map((x) => `<div><a class="x-plain" href="#member/${x.m.id}"><b>${esc(x.m.name)}</b> <span class="muted small">${esc(positionName(x.m.main_position))}</span></a>
              <span class="chip chip-mid">지각 ${x.n} / ${LATE_WEEKS}주</span></div>`).join("")}
            ${ngLows.map((x) => `<div><a class="x-plain" href="#member/${x.m.id}"><b>${esc(x.m.name)}</b> <span class="muted small">${esc(positionName(x.m.main_position))}</span></a>
              ${ngChip(x.g, "양육 출석")}</div>`).join("")}
            ${!streaks.length && !lates.length && !ngLows.length ? `<div><span class="small muted">${ACT.n("meeting")} 연속 결석 ${streakLimit()}회 이상·최근 ${LATE_WEEKS}주 지각${S.nurture?.map.size ? "·양육 출석 C 이하" : ""} 없음</span></div>` : ""}
          </div></section>`;
  } });
  // ---- 팀 운영: 섬김(배치) — 4.2.8 섬김을 끄면 배치 · 응답 · 사역 카드가 없어요
  AD.dash({ product: "ops.serve",
    load: async (d) => {
      const mo = await sb.from("availability_months").select("*").gte("month", monthOf(d.today)).order("month");
      d.months = mo.data || [];
      d.openMonths = d.months.filter((m) => m.is_open);
      d.resp = await Promise.all(d.openMonths.map(async (m) => {
        const slots = slotsOfMonth(m.month);
        const { data } = await sb.from("availability").select("member_id, date, kind").gte("date", slots[0].date).lte("date", slots[slots.length - 1].date);
        const people = servingMembers();
        const cnt = (mm) => (data || []).filter((a) => a.member_id === mm.id).length;
        return { m, total: people.length, done: people.filter((p) => cnt(p) >= slots.length), partial: people.filter((p) => cnt(p) > 0 && cnt(p) < slots.length), none: people.filter((p) => cnt(p) === 0) };
      }));
    },
    bind: (d, c) => {
      c.querySelectorAll("[data-lmonth]").forEach((a) => a.addEventListener("click", () => { V.lineupMonth = a.dataset.lmonth; V.view = a.dataset.lview || "month"; }));
      c.querySelectorAll("[data-rmonth]").forEach((a) => a.addEventListener("click", () => { V.month = a.dataset.rmonth; }));
      c.querySelectorAll("[data-nudge]").forEach((b) => b.addEventListener("click", () => {
        const r = d.resp.find((x) => x.m.month === b.dataset.nudge);
        const what = `${monthLabel(r.m.month)} 섬김 응답`;
        openSend({ title: "독촉 보내기", ctx: `nudge:${r.m.month}`, label: `${what} 독촉`, url: `/me.html#respond/month:${r.m.month}`,
          groups: [{ id: "resp", label: "미응답", people: [...r.none, ...r.partial] }],
          push: () => ({ title: `${what}이 아직 남아 있어요`, body: `${dlText(r.m.deadline)} 체크 부탁드려요!`.trim() }),
          text: (sel, names) => `[찬양팀] ${namesNim(names)}\n${what}이 아직 남아 있어요.${r.m.deadline ? " " + dlText(r.m.deadline) : ""} 체크 부탁드려요!\n\n${location.origin}/me.html#respond` });
      }));
    } });
  AD.dash({ product: "ops.serve", at: 30, todo: (d, item) => {
    const todos = [], done = [], missRole = [];
    d.suns.forEach((sun) => {
      const s = d.services.find((x) => x.service_date === sun), list = (s?.assignments || []).filter((a) => a.member_id || a.guest_id);
      const at = `data-lmonth="${monthOf(sun)}"`;
      if (!list.length) return todos.push(item("", `${md(sun)} ${WK.name} 배치표 비어 있음`, "배치하기", "#lineup", at));
      if (s.status !== "published") return todos.push(item("", `${md(sun)} ${WK.name} 배치표 아직 공개 전`, `${list.length}명 · 비공개`, "#lineup", at));
      const kinds = list.map((x) => d.POS.find((p) => p.code === x.position_code)?.kind);
      const miss = [kinds.includes("vocal") && !list.some((x) => x.is_singer_leader) && "싱어 리더", kinds.includes("band") && !list.some((x) => x.is_band_master) && "밴드 마스터"].filter(Boolean);
      if (miss.length) missRole.push({ sun, miss });
      else done.push(`${md(sun)} 배치표 공개`);
    });
    if (missRole.length) {
      const same = missRole.every((x) => x.miss.join() === missRole[0].miss.join());
      todos.push(same ? item("mid", `${missRole.map((x) => md(x.sun)).join(" · ")} ${missRole[0].miss.join(", ")} 미지정`, "공개됨", "#lineup", `data-lmonth="${monthOf(missRole[0].sun)}"`)
        : missRole.map((x) => item("mid", `${md(x.sun)} ${x.miss.join(", ")} 미지정`, "공개됨", "#lineup", `data-lmonth="${monthOf(x.sun)}"`)).join(""));
    }
    return { todos, done };
  } });
  AD.dash({ product: "ops.serve", at: 70, todo: (d, item) => {
    const todos = [], { today, months, openMonths } = d;
    const nextM = addMonths(monthOf(today), 1);
    if (+today.slice(8) >= 15 && !months.some((m) => m.month === nextM))
      todos.push(item("", `${monthLabel(nextM)} 섬김 응답 열기`, "아직 안 열었어요", "#respond", `data-rmonth="${nextM}"`));
    openMonths.filter((m) => m.deadline && m.deadline < today).forEach((m) =>
      todos.push(item("mid", `${monthLabel(m.month)} 섬김 응답 마감일 지남`, "마감하기", "#respond", `data-rmonth="${m.month}"`)));
    return { todos };
  } });
  AD.dash({ product: "ops.serve", at: 10, step: (d, stp) => {
    const { svc, sun } = d;
    const list = (svc?.assignments || []).filter((a) => a.member_id || a.guest_id);
    const kinds = list.map((x) => d.POS.find((p) => p.code === x.position_code)?.kind);
    const roles = [kinds.includes("vocal") && (list.some((x) => x.is_singer_leader) ? "싱어 리더" : null), kinds.includes("band") && (list.some((x) => x.is_band_master) ? "밴마" : null)].filter(Boolean);
    const lu = !list.length ? ["아직", "배치하기", "", "#lineup", `data-lmonth="${monthOf(sun)}"`]
      : svc.status !== "published" ? ["공개 전", `${list.length}명 · 비공개`, "wait", "#lineup", `data-lmonth="${monthOf(sun)}"`]
      : ["공개됨", `${list.length}명${roles.length ? ` · ${roles.join(" · ")} 지정` : ""}`, "ok", "#lineup", `data-lmonth="${monthOf(sun)}"`];
    setNavSub("lineup", `${md(sun)} ${lu[0]}`);
    return stp("배치표", lu);
  } });
  AD.dash({ product: "ops.serve", at: 20, box: (d) => {
    const r0 = d.resp[0];
    const respBox = r0 ? `
      <div class="head-num"><b>${r0.done.length}</b><span class="muted">/ ${r0.total}명 완료${r0.m.deadline ? ` · ${fmtDate(r0.m.deadline, { month: "long", day: "numeric", weekday: "short" })} 마감 · ${dday(r0.m.deadline)}` : ""}</span></div>
      <div style="height:10px;border-radius:999px;background:var(--tint-2);overflow:hidden" role="img" aria-label="응답 완료 ${r0.done.length}/${r0.total}"><div style="width:${r0.total ? Math.round(100 * r0.done.length / r0.total) : 0}%;height:10px;background:var(--violet)"></div></div>
      <div class="plist"><div><span>미응답</span><b class="x2-47">${r0.none.map((p) => esc(p.name)).join(", ") || "없음"}</b></div>
        <div><span>응답 중</span><b class="x2-47">${r0.partial.map((p) => esc(p.name)).join(", ") || "없음"}</b></div></div>
      ${r0.none.length + r0.partial.length ? `<button type="button" class="btn btn-soft btn-sm x-ss" data-nudge="${r0.m.month}">독촉 보내기</button>` : `<span class="small x2-48">모두 응답했어요</span>`}
      ${d.resp.length > 1 ? `<span class="small muted">${d.resp.slice(1).map((x) => `${monthLabel(x.m.month)} 응답도 받는 중 (${x.done.length}/${x.total})`).join(" · ")}</span>` : ""}`
      : `<div class="head-num"><b class="muted">–</b><span class="muted">지금 응답 받는 달이 없어요</span></div>`;
    return `
        <section class="box" aria-label="섬김 응답"><h2>${r0 ? monthLabel(r0.m.month) + " " : ""}섬김 응답 <a href="#respond" ${r0 ? `data-rmonth="${r0.m.month}"` : ""}>응답 현황</a></h2>${respBox}</section>`;
  } });
  // ---- 팀 운영: 사역 (30일 안에 있는 것) — 4.2.15 사역 스위치
  AD.dash({ product: "ops.ministry", on: () => PRODUCTS.on("ops.serve"), at: 50,
    load: async (d) => {
      const msv = await sb.from("services").select("service_date, status, ministry_id, assignments(id), ministries(id, name, practice_mode, poll_open, poll_deadline, ministry_practices(id))")
        .not("ministry_id", "is", null).gte("service_date", d.today).lte("service_date", addDays(d.today, 30)).order("service_date");
      d.msv = msv.data || [];
    },
    todo: (d, item) => {
      const todos = [], today = d.today;
      const minis = [...new Map(d.msv.filter((s) => s.ministries).map((s) => [s.ministry_id, { ...s.ministries, first: s.service_date }])).values()];
      minis.forEach((mi) => {
        const its = d.msv.filter((s) => s.ministry_id === mi.id);
        const href = `#ministry/${mi.id}`;
        if (!mi.ministry_practices.length) {
          if (mi.poll_open && mi.poll_deadline && mi.poll_deadline < today) todos.push(item("mid", `${esc(mi.name)} 연습 시간 확정하기`, "취합 마감일 지남", href));
          else if (!mi.poll_open) todos.push(item("", `${esc(mi.name)} 연습 일정 정하기`, `${md(mi.first)} 섬김`, href));
        }
        if (mi.first <= addDays(today, 14) && its.some((s) => s.status !== "published")) todos.push(item("", `${esc(mi.name)} 배치 ${its.some((s) => s.assignments.length) ? "공개 전" : "비어 있음"}`, `${md(mi.first)}`, "#lineup", `data-lmonth="${monthOf(mi.first)}" data-lview="${its.length > 1 ? mi.id : "month"}"`));
      });
      return { todos };
    } });
  // 팀 운영: 객원 · 숙련도
  AD.table("guests", () => sb.from("guests").select("*").order("name"), { product: "ops", hint: "migration_010을 실행했는지 확인해 주세요." });
  AD.table("skills", () => sb.from("member_skills").select("*"), { product: "ops", hint: "migration_010을 실행했는지 확인해 주세요." });

  // ================================================================ 4.3.1 바탕에 등록 (기억할 칸 · 시작 뒤)
  AD.keep("V", V, ["month", "respView", "lineupMonth", "view", "part"]);
  AD.keep("A", A, ["tab", "month", "mfilter", "skind", "srange"]);
  AD.keep("SC", SC, ["month"]);
  AD.keep("MS", MS, ["tab", "id"]);

  // ================================================================ 4.3.4 바탕에 등록 (멤버 화면 — AD.memberExt)
  //  목록: 객원 칸 · 섬김 · 출석 숫자 칸 · 연속 결석 칩 / 상세: 연속 결석 · 숙련도 · 숫자 칸 4개 · 섬김 통계 · 출석 12주 / 정보 수정 · 등록 · 엑셀: 숙련도
  const skillCard = (st) => {
    if (st.obs) return;
    $("#eSkills").innerHTML = st.curPos().map((c, i) => `<div class="skrow"><span><b>${esc(positionName(c))}</b>${i === 0 ? ` <span class="chip chip-violet">주</span>` : ""}</span>
        <div class="seg" data-skill="${c}">${[3, 2, 1].map((k) => `<button type="button" data-v="${k}" aria-pressed="${st.lv[c] === k}">${LEVEL[k]}</button>`).join("")}</div></div>`).join("");
  };
  AD.memberExt({ product: "ops",
    // ---- 목록
    filter: { key: "guests", at: 10, label: () => `객원 ${S.guests.length}`,
      render: (head) => {
        const redraw = () => AD.renderMembers();
        $("#content").innerHTML = `${head}<p class="lead">우리 섬김을 대신 서 주는 외부 분들이에요. 계정 없이 이름·포지션만 저장하고, 배치표에서 '객원'으로 끌어다 넣어요. 출석·통계에는 들어가지 않아요.</p>
        <div><button type="button" class="btn btn-primary" id="gAdd">+ 객원 추가</button></div>
        <div class="mtable">${S.guests.map((g) => `<div class="mrow grow" style="grid-template-columns:minmax(140px,1fr) minmax(160px,1.4fr) 130px minmax(0,1fr) auto">
            <span class="nm">${esc(g.name)} <span class="chip chip-violet">객원</span>${g.is_active ? "" : ` <span class="chip chip-gray">숨김</span>`}</span>
            <span class="sub">${g.positions.map(positionName).join(" · ")}</span><span class="sub">${esc(g.phone) || "—"}</span><span class="sub">${esc(g.note) || ""}</span>
            <span><button type="button" class="btn btn-ghost btn-sm" data-gedit="${g.id}">수정</button></span></div>`).join("")
          || `<div class="empty x2-34">아직 저장한 객원이 없어요.</div>`}</div>`;
        $("#mFilter").onclick = (e) => { const b = e.target.closest("button"); if (b) { S.memberFilter = b.dataset.f; redraw(); } };
        $("#gAdd").onclick = () => openGuestEdit(null, redraw);
        $$("[data-gedit]").forEach((b) => b.addEventListener("click", () => openGuestEdit(S.guests.find((g) => g.id === b.dataset.gedit), redraw)));
      } },
    listLoad: async (ctx) => {
      const today = ctx.today;
      const act = await loadActivity(addDays(today, -100));
      const lastSat = lastSaturday(today);
      const lateFrom = addDays(lastSat, -7 * (LATE_WEEKS - 1));
      const pastMeetings = act.meetings.filter((x) => x.meeting_date <= today);
      const held = pastMeetings.filter((x) => x.meeting_status === "yes").slice(-5);
      const memo = new Map();
      ctx.held = held;
      ctx.stat = (m) => {
        if (memo.has(m.id)) return memo.get(m.id);
        const served = servedList(act.services, m.id);
        const monthN = served.filter((s) => s.date.slice(0, 7) === today.slice(0, 7)).length;
        const q3 = served.filter((s) => s.date >= addDays(today, -91) && s.date.slice(0, 7) <= today.slice(0, 7)).length;
        const marks = held.map((x) => recOf(x, m.id, "meeting")?.status || null);
        const lates = pastMeetings.filter((x) => x.meeting_date >= lateFrom)
          .flatMap((x) => ["practice", "rehearsal"].map((k) => recOf(x, m.id, k))).filter((r) => r?.status === "late").length;
        const r = { monthN, q3, marks, lates, streak: absenceStreak(m, act.meetings, today).n };
        memo.set(m.id, r); return r;
      };
    },
    listChip: { at: 60, html: (m, ctx) => { const n = ctx.stat(m).streak; return n >= streakLimit() && `<span class="chip chip-bad">${ACT.n("meeting")} ${n}회 연속 결석</span>`; } },
    cols: {
      head: (ctx) => `<span>이번 달 섬김</span><span>최근 3개월</span><span>최근 ${ACT.n("meeting")} ${ctx.held.length}회</span><span>지각 ${LATE_WEEKS}주</span>`,
      cell: (m, ctx) => { const s = ctx.stat(m); return `${m.status === "trainee" ? `<span class="sub">–</span><span class="sub">–</span>` : `<span class="num"><b>${s.monthN}</b>회</span><span class="num"><b>${s.q3}</b>회</span>`}
        ${s.marks.length ? dotsHTML(s.marks) : `<span class="sub">–</span>`}
        ${s.lates ? `<span style="color:var(--mid);font-weight:600">${s.lates}회</span>` : `<span class="sub">–</span>`}`; },
    },
    listWords: () => "·섬김 통계·출석",
    listNote: () => ` 지각은 ${ACT.n("practice")}·${ACT.n("rehearsal")} 합계예요.`,
    // ---- 상세
    load: async (m, ctx) => {
      const id = m.id, today = ctx.today;
      const lastSat = lastSaturday(today);
      const weeks = Array.from({ length: 12 }, (_, i) => addDays(lastSat, -7 * (11 - i)));
      const from = addDays(monthOf(today), -31 * 6).slice(0, 8) + "01";
      const [act, avail, y2rows] = await Promise.all([
        loadActivity(from < weeks[0] ? from : weeks[0]),
        (async () => {
          const { data: mo } = await sb.from("availability_months").select("*").eq("is_open", true).gte("month", monthOf(today)).order("month").limit(1);
          const open = mo?.[0]; if (!open) return null;
          const slots = slotsOfMonth(open.month);
          const { data } = await sb.from("availability").select("date").eq("member_id", id).gte("date", slots[0].date).lte("date", slots[slots.length - 1].date);
          return { open, total: slots.length, done: (data || []).length };
        })(),
        loadServed2y(id, today),
      ]);
      ctx.ops = { weeks, act, avail, y2: served2ySummary(y2rows), streak: absenceStreak(m, act.meetings, today) };
    },
    chip2: (m, ctx) => { const n = ctx.ops.streak.n; return n >= streakLimit() ? `<span class="chip chip-bad">${ACT.n("meeting")} ${n}회 연속 결석</span>` : ""; },
    info: [{ at: 80, html: (m) => {
      const myPos = [m.main_position, ...extrasOf(m.id)];
      const skillLine = myPos.map((c) => `${POS_SHORT[c] || positionName(c)} ${skillSet(m.id, c) ? LEVEL[skillSet(m.id, c)] : "–"}`).join(" · ");
      return `<div><dt>숙련도 · 리더십만</dt><dd>${esc(skillLine)}</dd></div>`;
    } }],
    kpi: (m, ctx) => {
      const id = m.id, today = ctx.today, { weeks, act, avail } = ctx.ops;
      const mt = (d) => act.meetings.find((x) => x.meeting_date === d);
      const served = servedList(act.services, id);
      const q3 = served.filter((s) => s.date >= addDays(today, -91) && s.date.slice(0, 7) <= today.slice(0, 7)).length;
      const actives = S.members.filter((x) => x.is_active && x.status === "active");
      const avg = actives.length ? actives.reduce((s, x) => s + servedList(act.services, x.id).filter((v) => v.date >= addDays(today, -91) && v.date.slice(0, 7) <= today.slice(0, 7)).length, 0) / actives.length : 0;
      const monthN = served.filter((s) => s.date.slice(0, 7) === today.slice(0, 7)).length;
      const heldWeeks = weeks.filter((d) => mt(d)?.meeting_status === "yes");
      const mrec = heldWeeks.map((d) => recOf(mt(d), id, "meeting")).filter(Boolean);
      const mAtt = mrec.filter((r) => r.status !== "absent").length, mLate = mrec.filter((r) => r.status === "late").length;
      const srec = weeks.flatMap((d) => ["practice", "rehearsal"].map((k) => recOf(mt(d), id, k))).filter(Boolean);
      const sLate = srec.filter((r) => r.status === "late").length;
      const respTile = m.status !== "active" ? `<span>섬김 응답</span><b class="muted">대상 아님</b><small>${m.status === "trainee" ? "수습 중" : ""}</small>`
        : !avail ? `<span>섬김 응답</span><b class="muted">–</b><small>지금 받는 달 없음</small>`
        : avail.done >= avail.total ? `<span>섬김 응답</span><b class="x2-38">완료</b><small>${monthLabel(avail.open.month)} 응답${avail.open.deadline ? " · " + dday(avail.open.deadline) : ""}</small>`
        : `<span>섬김 응답</span><b class="x2-13">${avail.done ? `${avail.done}/${avail.total}` : "미응답"}</b><small>${monthLabel(avail.open.month)} 응답${avail.open.deadline ? " · " + dday(avail.open.deadline) : ""}</small>`;
      return `<div class="kpi"><span>섬김 · 최근 3개월</span><b>${q3}회</b><small>팀 평균 ${avg.toFixed(1)}회 · 이번 달 ${monthN}회</small></div>
        <div class="kpi"><span>${ACT.n("meeting")} 출석률 · 최근 12주</span><b>${mrec.length ? Math.round(100 * mAtt / mrec.length) + "%" : "–"}</b><small>${mrec.length ? `${mrec.length}회 중 ${mAtt}회 (지각 ${mLate})` : "기록 없음"}</small></div>
        <div class="kpi"><span>지각 · 최근 12주</span><b style="color:${sLate ? "var(--mid)" : "inherit"}">${sLate}회</b><small>연습·${ACT.s("rehearsal")} 기록 ${srec.length}회 중</small></div>
        <div class="kpi">${respTile}</div>`;
    },
    body: (m, ctx) => {
      const id = m.id, today = ctx.today, { weeks, act, y2, streak } = ctx.ops;
      const mt = (d) => act.meetings.find((x) => x.meeting_date === d);
      const served = servedList(act.services, id);
      const past = served.filter((s) => s.date <= today);
      const lastLate = weeks.slice().reverse().find((d) => ["practice", "rehearsal", "meeting"].some((k) => recOf(mt(d), id, k)?.status === "late"));
      // 섬김 통계: 최근 6개월 막대
      const months = Array.from({ length: 6 }, (_, i) => addMonths(monthOf(today), i - 5));
      const perMonth = months.map((mo) => served.filter((s) => s.date.slice(0, 7) === mo.slice(0, 7)).length);
      const maxM = Math.max(1, ...perMonth);
      const byPosCount = {};
      past.forEach((s) => { byPosCount[s.position_code] = (byPosCount[s.position_code] || 0) + 1; });
      const sl = past.filter((s) => s.is_singer_leader).length, bm = past.filter((s) => s.is_band_master).length;
      const recent = served.filter((s) => s.date <= addDays(today, 14)).slice(-5).reverse();
      const sunStatus = (s) => {
        if (s.date > today) return `<span class="muted small">예정</span>`;
        const sat = mt(addDays(s.date, -1));
        const p = recOf(sat, id, "practice"), r = recOf(sat, id, "rehearsal");
        const t = (x, label) => !x ? "" : `<span style="color:${x.status === "present" ? "var(--ok)" : x.status === "late" ? "var(--mid)" : "var(--bad)"}">${label} ${ATT[x.status]}</span>`;
        return `<span class="small" style="font-weight:600;display:flex;gap:8px">${[t(p, "연습"), t(r, `${ACT.s("rehearsal")}`)].filter(Boolean).join("") || `<span class="muted">출석 기록 없음</span>`}</span>`;
      };
      // 출석 12주
      const short = { present: "출", late: "지", absent: "결" };
      const servedOnSun = (d) => served.some((s) => s.date === addDays(d, 1));
      const cell = (d, kind) => {
        const row = mt(d);
        if (!row) return `<span class="c o" title="${md(d)} 기록 없음">·</span>`;
        if (kind === "meeting" && row.meeting_status === "no") return `<span class="c o">없음</span>`;
        if (kind === "practice" && row.practice_cancelled) return `<span class="c o" title="${md(ACT.date("practice", d))} ${ACT.n("practice")} 취소 · 당일 ${ACT.s("rehearsal")}만">취소</span>`;
        if (!ACT.base(kind)) { const st = ACT.state(row, kind, d);
          if (st === "off") return `<span class="c o">·</span>`;
          if (st === "cancel" || st === "no") return `<span class="c o">${st === "cancel" ? "취소" : "없음"}</span>`; }
        if (PRODUCTS.on("ops.serve") && kind !== "meeting" && ACT.row(kind).target !== "all" && !servedOnSun(d) && !recOf(row, id, kind)) return `<span class="c o">·</span>`;
        const r = recOf(row, id, kind);
        if (!r) return `<span class="c n" title="${md(d)} ${ACT_KINDS[kind]} 미기록">–</span>`;
        return `<span class="c ${r.status[0]}" title="${md(ACT.date(kind, d))} ${ACT_KINDS[kind]} ${ATT[r.status]}${r.status === "absent" ? " · " + esc(reasonText(r)) : ""}">${short[r.status]}</span>`;
      };
      const absences = weeks.slice().reverse().flatMap((d) => ACT.rows.map((r) => r.code).map((k) => ({ d, k, r: recOf(mt(d), id, k) })))
        .filter((x) => x.r?.status === "absent");
      return `
      <div class="two">
        <section class="panel">
          <h2>섬김 통계 <small>${md(cutoverDate())} 전은 콘티방 기록 · 그날부터 공개된 배치표</small></h2>
          <div class="bars" role="img" aria-label="최근 6개월 월별 섬김 횟수">${months.map((mo, i) => `<div><b>${perMonth[i]}</b><i class="${i === 5 ? "cur" : ""}" style="height:${Math.max(4, Math.round(100 * perMonth[i] / maxM))}%" title="${monthLabel(mo)} ${perMonth[i]}회"></i>${monthLabel(mo)}</div>`).join("")}</div>
          <div class="split">${Object.entries(byPosCount).map(([c, n]) => `<span>${esc(positionName(c))}<b>${n}</b></span>`).join("")}
            ${sl ? `<span>싱어 리더<b>${sl}</b></span>` : ""}${bm ? `<span>밴드 마스터<b>${bm}</b></span>` : ""}${!past.length ? `<span class="muted">최근 6개월 섬김 기록 없음</span>` : ""}</div>
          <div class="y2"><b class="small">최근 2년</b> <span class="small muted">${y2.n ? `${y2.n}회 · ${y2.years.map(([y, n]) => `${y}년 ${n}`).join(" · ")} · 처음 기록 ${fmtDate(y2.first, { year: "numeric", month: "numeric", day: "numeric" })}` : "기록 없음"}</span>
            ${y2.n ? `<div class="split" style="margin-top:6px">${y2.pos.map(([c, n]) => `<span>${esc(positionName(c))}<b>${n}</b></span>`).join("")}</div>` : ""}</div>
          ${recent.length ? `<div><b class="small">최근 섬김</b><div class="hist x-mt4">${recent.map((s) => `<div><b>${md(s.date)}</b>
            <span>${esc(positionName(s.position_code))} ${s.is_singer_leader ? `<span class="chip chip-violet">싱어 리더</span>` : ""}${s.is_band_master ? `<span class="chip chip-violet">밴마</span>` : ""}</span>${sunStatus(s)}</div>`).join("")}</div></div>` : ""}
        </section>
        <section class="panel">
          <h2>출석 <small>최근 12주</small></h2>
          <div class="agrid" style="grid-template-columns:64px repeat(12, minmax(0, 1fr))">
            <span></span>${weeks.map((d) => `<span class="h">${md(d)}</span>`).join("")}
            <span class="l">${ACT.dc("practice")} 연습</span>${weeks.map((d) => cell(d, "practice")).join("")}
            <span class="l">${ACT.n("meeting")}</span>${weeks.map((d) => cell(d, "meeting")).join("")}
            <span class="l">${ACT.n("rehearsal")}</span>${weeks.map((d) => cell(d, "rehearsal")).join("")}
            ${ACT.generic().map((r) => `<span class="l">${esc(r.name)}</span>${weeks.map((d) => cell(d, r.code)).join("")}`).join("")}
          </div>
          <div class="legend"><span><i class="x2-39"></i>출석</span><span><i style="background:var(--mid-bg)"></i>지각</span><span><i style="background:var(--bad)"></i>결석</span><span>– 미기록 · · 섬김 없는 주</span></div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
            <div class="x2-40"><b style="font-size:17px;color:${streak.n >= streakLimit() ? "var(--bad)" : "inherit"}">${streak.n}회</b><br><span class="small muted">${ACT.n("meeting")} 연속 결석</span></div>
            <div class="x2-40"><b style="font-size:17px">${lastLate ? md(lastLate) : "–"}</b><br><span class="small muted">마지막 지각</span></div>
          </div>
          ${absences.length ? `<div><b class="small">결석 사유</b><div class="hist x-mt4">${absences.map((x) => `<div style="grid-template-columns:56px 84px minmax(0,1fr)"><b>${md(x.k === "rehearsal" ? addDays(x.d, 1) : x.d)}</b><span class="muted small">${ACT_KINDS[x.k]}</span><span>${esc(reasonText(x.r))}</span></div>`).join("")}</div></div>` : ""}
        </section>
      </div>
`;
    },
    // ---- 정보 수정: 포지션별 숙련도 (포지션을 바꿔도 화면에서 고친 값은 유지)
    edit: { slot: "pos",
      base: (m, b, st) => { st.lv = Object.fromEntries(S.skills.filter((k) => k.member_id === m.id).map((k) => [k.position_code, k.level])); b.skills = { ...st.lv }; st.skills0 = b.skills; },
      html: () => `
        <div class="field"><span class="lrow">포지션별 숙련도 <span class="chip chip-violet">리더십만 봐요</span></span>
          <div id="eSkills" class="sklist"></div>
          <span class="hint">배치 자동 추천에서 주마다 실력이 고르게 섞이도록 써요. 비워 두면 '중'으로 계산해요.</span></div>`,
      pos: (st) => skillCard(st),
      input: (e, st) => {
        const k = e.target?.closest?.("[data-skill] button");
        if (k && e.type === "click") {
          const c = k.closest("[data-skill]").dataset.skill, v = +k.dataset.v;
          st.lv[c] = st.lv[c] === v ? null : v;
          skillCard(st);
        }
      },
      // 숙련도: 지금 포지션만 남김 (빠진 포지션 · 비운 칸은 null = 지움)
      after: (m, a, st) => {
        const keep = [st.main, ...st.want], b = st.skills0;
        a.skills = st.obs ? { ...b } : Object.fromEntries([...new Set([...Object.keys(b), ...keep])].map((c) => [c, keep.includes(c) && st.lv[c] ? st.lv[c] : null]));
      },
      conflict: (c, b) => { if (!c.field.startsWith("skill:")) return false; b.skills[c.field.slice(6)] = c.now; return true; },
    },
    // ---- 개별 등록 · 엑셀
    add: { at: 10, html: (st, segBtns) => `          <div class="field"><span>숙련도 <span class="hint">· 주 포지션 · 비우면 '중'</span></span>${segBtns("aSkill", [[3, "상"], [2, "중"], [1, "하"]], st.skill ?? null)}</div>
`,
      click: (box, vv, st) => { if (box === "aSkill") st.skill = vv ? +vv : null; }, val: (st) => ({ skill: st.skill ?? null }) },
    bulk: { at: 90, head: "숙련도(상/중/하)", ex: ["중", "상"], w: 14, key: "skill", col: ["숙련도"], guide: { at: 75, row: ["숙련도", "상 / 중 / 하 — 주 포지션 기준, 비우면 '중'"] },
      parse: (sk) => ({ "상": 3, "중": 2, "하": 1 }[sk] ?? (sk ? "?" : null)), errAt: 55, err: "숙련도는 상/중/하", field: "skill", th: "숙련도", td: (row) => (row.skill ? LEVEL[row.skill] : "–") },
  });

  // ================================================================ 4.3.4.1 바탕에 등록 (다른 사람이 고친 데이터 알림 — 화면마다 보는 표)
  AD.live(["schedule"], ["team_meetings", "activity_days", "practice_votes", "services", "ministries", "ministry_practices", "availability_months"]);
  AD.live(["respond"], ["availability_months", "availability", "availability_notes", "ministry_availability", "practice_answers", "ministry_poll", "ministries", "services"]);
  AD.live(["ministry"], ["ministries", "services", "ministry_targets", "ministry_practices", "ministry_availability", "practice_answers", "ministry_poll", "practice_attendance", "assignments"]);
  AD.live(["lineup"], ["assignments", "services", "availability", "ministry_availability", "practice_answers", "guests", "member_skills"]);
  AD.live(["attendance"], ["attendance", "team_meetings", "activity_days", "practice_attendance"]);
  AD.live(["members", "member"], ["guests", "member_skills", "attendance", "assignments"]);   // 멤버 화면의 객원 · 숙련도 · 섬김 · 출석 칸

  // ================================================================ 4.3.1 바탕에 등록 (메뉴 · 주소)
  //  제품마다 한 묶음 — 4.3.2 ~ 4.3.5에서 제품 폴더로 옮길 때 이 묶음도 같이 가요
  // 팀 운영 (섬김 · 모임)
  AD.menu("serve", "schedule", "섬김 일정", { at: 10, sub: () => (PRODUCTS.on("ops.ministry") ? "일정 · 응답 · 사역" : "일정 · 응답") });
  AD.menu("serve", "lineup", "배치표", { at: 20, sub: () => "인도 · 싱어 · 밴드" });
  AD.menu("serve", "attendance", "출석", { at: 30, sub: () => `연습 · ${ACT.n("meeting")} · ${ACT.s("rehearsal")}` });
  AD.page("schedule", renderSchedule);
  AD.page("respond", renderRespondAdmin, { nav: "schedule", main: true });
  AD.page("ministry", renderMinistry, { nav: "schedule", id: true });
  AD.page("lineup", renderLineupAdmin);
  AD.page("attendance", renderAttendance);

  // 4.6.2 업무 도우미 (글은 help/tasks.json)
  AD.task({ id: "task.lineup", product: "ops.serve" });
  AD.task({ id: "task.attendance", product: "ops" });
})();
