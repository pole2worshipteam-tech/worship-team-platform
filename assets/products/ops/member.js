// =====================================================================
//  팀 운영 · 팀원 화면 (4.3.4 assets/products/ops/) — 이번 주 모임 · 불참 알리기 · 섬김 응답(주일 · 사역 · 연습 시간) · 배치표
//  · 홈 칸(이번 주 섬김 · 다음 섬김 · 할 일) · 수습생 홈 팀모임 칸 · #practice 바로 가기
//  me.js 다음, 사람 · 소통보다 먼저 불러와요. 맨 아래 '바탕에 등록' 묶음이 탭 · 화면 · 홈 칸을 바탕에 알려요
// =====================================================================

(function () {
  const ME = /** @type {MEBox} */ (window.ME = window.ME || /** @type {any} */ ({}));
  const { deepNote, go, hit, isObs, VIEWS } = ME;

  // 연습 확정 알림: 정해진 연습이고 아직 답할 수 있으면 그 칸으로, 아니면 홈 맨 위에 연습 카드
  async function resolvePractice() {
    const id = ME.deep.arg; ME.deep = null;
    const [D, pr] = await Promise.all([loadMinistries(), sb.from("ministry_practices").select("*, ministries(name, practice_mode, response_mode), services(label)").eq("id", id).maybeSingle()]);
    const p = pr.data;
    const mi = p && D.list.find((x) => x.id === p.ministry_id);
    if (mi && fixedAsk(D, mi).some((x) => x.id === id)) {
      const months = await openMonths();
      const key = mi.response_mode === "separate" ? (mi.response_open ? `min:${mi.id}` : null)
        : (months.find((m) => mi.svs.some((s) => monthOf(s.service_date) === m.month))?.month ? `month:${months.find((m) => mi.svs.some((s) => monthOf(s.service_date) === m.month)).month}` : null);
      if (key) { ME.deep = { v: "respond", arg: key, pid: id }; return go("respond"); }
    }
    if (location.hash !== "#home") { go("home"); }
    VIEWS.forEach((k) => $(`#view-${k}`).classList.toggle("hidden", k !== "home"));
    $$("#tabbar button").forEach((b) => b.classList.toggle("on", b.dataset.tab === "home"));
    $("#serveNav").classList.add("hidden");
    $("#practiceCard")?.remove();
    if (!p) { toast("연습 일정을 찾을 수 없어요. 바뀌었을 수 있어요", 3500); return; }
    const ans = D.pa.find((a) => a.practice_id === id)?.available;
    $("#view-home").insertAdjacentHTML("afterbegin", `<section class="card bordered" id="practiceCard" style="display:flex;flex-direction:column;gap:6px;border-color:var(--violet-soft)">
      <span class="muted small">확정된 연습</span>
      <b class="x2-12">${esc(p.ministries?.name || "사역")}${p.services?.label ? " · " + esc(p.services.label) : ""}</b>
      <span class="x-b">${fmtDate(p.practice_date, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(p.start_time, p.end_time)}</span>
      ${ans === undefined ? "" : `<span class="chip ${ans ? "chip-ok" : "chip-gray"}" style="align-self:flex-start">내 답 · ${ans ? "가능" : "불가"}</span>`}</section>`);
    window.scrollTo(0, 0);
    hit($("#practiceCard"), "start");
  }

  // ---------- 이번 주 팀모임 + 최근 출석 ----------
  // 016: 팀모임 불참 미리 알리기 — 팀모임 '있음'인 토요일 낮 12시까지, 사유 필수
  let preForm = null;   // { tag, text }
  const preUntil = (sat) => new Date(`${ACT.date("meeting", sat)}T12:00:00+09:00`);   // v41.5 팀모임 날 낮 12시
  async function meetingCard() {
    const sat = upcomingSaturday();
    const [tm, at] = await Promise.all([
      sb.from("team_meetings").select("meeting_date, meeting_status").eq("meeting_date", sat).maybeSingle(),
      sb.from("attendance").select("status, kind, reason_tag, reason, self_reported_at, team_meetings(meeting_date, meeting_status)").eq("member_id", ME.me.id).eq("kind", "meeting"),
    ]);
    const ms = tm.data?.meeting_status || "tbd";
    const chip = { yes: "chip-ok", no: "chip-gray", tbd: "chip-mid" }[ms];
    const sub = { yes: `${ACT.n("practice")} 후 함께 모여요`, no: `이번 주는 ${ACT.j("meeting", "이")} 없어요`, tbd: "정해지면 여기에 보여요" }[ms];
    const today = todayISO();
    const mine = (at.data || []).find((r) => r.team_meetings?.meeting_date === sat);
    const open = Date.now() < preUntil(sat).getTime();
    const why = (r) => [r?.reason_tag, r?.reason].filter(Boolean).join(" · ");
    let pre = "";
    if (ms === "yes" && mine?.self_reported_at) {
      pre = `<div class="prerep on"><span><b>불참으로 알렸어요</b><span class="small">${esc(why(mine))}${open ? ` · ${md(ACT.date("meeting", sat))} 낮 12시까지 바꿀 수 있어요` : ""}</span></span>
        ${open ? `<button type="button" class="btn btn-ghost btn-sm" data-pre="cancel">참석으로 바꾸기</button>` : ""}</div>`;
    } else if (ms === "yes" && !mine && open) {
      pre = preForm ? `<div class="prerep-form" role="group" aria-label="${ACT.n("meeting")} 불참 알리기">
          <b class="x-14">못 오는 이유를 알려 주세요</b>
          <div class="chips2" data-pre-tags>${REASON_TAGS.map((t) => `<button type="button" data-tag="${t}" aria-pressed="${preForm.tag === t}">${t}</button>`).join("")}</div>
          <input type="text" class="input" data-pre-text maxlength="200" value="${esc(preForm.text)}" placeholder="직접 적기 (칩 없이 적어도 돼요)">
          <span class="small muted">리더십에게만 보여요. 출석에는 결석(미리 알림)으로 들어가요.</span>
          <div class="row x-je"><button type="button" class="btn btn-ghost btn-sm" data-pre="close">취소</button><button type="button" class="btn btn-primary btn-sm" data-pre="send">불참 알리기</button></div></div>`
        : `<div class="prerep"><span class="small muted">못 오게 되면 미리 알려 주세요 · ${md(ACT.date("meeting", sat))} 낮 12시까지</span><button type="button" class="btn btn-soft btn-sm" data-pre="open">불참 알리기</button></div>`;
    }
    const recs = (at.data || []).filter((r) => r.team_meetings && r.team_meetings.meeting_status === "yes" && !(r.self_reported_at && r.team_meetings.meeting_date >= today))
      .sort((a, b) => b.team_meetings.meeting_date.localeCompare(a.team_meetings.meeting_date)).slice(0, 5).reverse();
    const attended = recs.filter((r) => r.status === "present" || r.status === "late").length;
    const color = (s) => s === "present" ? "var(--violet)" : s === "late" ? "#D9A066" : s === "excused" ? BRAND.col("#C3BACF") : BRAND.col("#D8D2E3");
    return `<section class="card x-col x-g12" id="meetCard">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <span class="x2-2"><span class="muted small">이번 주 ${ACT.n("meeting")} · ${fmtDate(ACT.date("meeting", sat), { month: "long", day: "numeric", weekday: "short" })}</span>
          <b class="x2-45">${sub}</b></span>
        <span class="chip ${chip}" style="font-size:13px;padding:6px 12px;border-radius:999px">${MEETING[ms]}</span>
      </div>${pre}
      ${recs.length ? `<div style="display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding-top:12px">
        <span class="x2-2"><span class="muted small">최근 ${ACT.n("meeting")} 출석</span><b>${recs.length}번 중 ${attended}번</b></span>
        <span class="x-row x-g6" role="img" aria-label="최근 ${recs.length}번 중 ${attended}번 출석">${recs.map((r) =>
          `<span title="${fmtDate(r.team_meetings.meeting_date)} ${ATT[r.status]}" style="width:10px;height:10px;border-radius:999px;background:${color(r.status)}"></span>`).join("")}</span></div>` : ""}
    </section>`;
  }

  async function redrawMeet() { const el = $("#meetCard"); if (el) el.outerHTML = await meetingCard(); }
  document.addEventListener("click", async (e) => {
    const card = e.target.closest("#meetCard"); if (!card) return;
    const tag = e.target.closest("[data-pre-tags] [data-tag]");
    if (tag && preForm) { preForm.text = card.querySelector("[data-pre-text]").value; preForm.tag = preForm.tag === tag.dataset.tag ? null : tag.dataset.tag;
      card.querySelectorAll("[data-pre-tags] [data-tag]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tag === preForm.tag))); return; }
    const b = e.target.closest("[data-pre]"); if (!b) return;
    const sat = upcomingSaturday(), act = b.dataset.pre;
    if (act === "open") { preForm = { tag: null, text: "" }; await redrawMeet(); return $("#meetCard [data-pre-tags] button")?.focus(); }
    if (act === "close") { preForm = null; return redrawMeet(); }
    if (act === "send") {
      const text = card.querySelector("[data-pre-text]").value.trim();
      if (!preForm.tag && !text) return toast("불참 사유를 고르거나 적어 주세요");
      b.disabled = true;
      const { error } = await sb.rpc("report_meeting_absence", { p_date: sat, p_tag: preForm.tag, p_reason: text || null });
      if (error) { b.disabled = false; toast(error.message || "알리지 못했어요", 4000); return redrawMeet(); }
      preForm = null; toast("리더십에게 불참을 알렸어요"); return redrawMeet();
    }
    if (act === "cancel") {
      if (!confirm("불참 알림을 취소하고 참석으로 바꿀까요?")) return;
      const { error } = await sb.rpc("cancel_meeting_absence", { p_date: sat });
      toast(error ? error.message || "바꾸지 못했어요" : "참석으로 바꿨어요", 3500); return redrawMeet();
    }
  });
  document.addEventListener("input", (e) => { if (preForm && e.target.matches("#meetCard [data-pre-text]")) preForm.text = e.target.value; });

  // ---------- 섬김 (주일 · 사역) 공용 ----------
  // 공개 배치를 예배 단위로 묶음
  const groupLineup = (rows) => {
    const by = new Map();
    rows.forEach((r) => { const k = r.service_id || r.service_date; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    return [...by.values()].sort((a, b) => a[0].service_date.localeCompare(b[0].service_date) || hm(a[0].start_time).localeCompare(hm(b[0].start_time)));
  };
  const svcTitle = (r, multi) => r.ministry_id ? `${r.ministry_name}${multi && r.label ? " · " + r.label : ""}` : `${WK.name}`;
  const svcTime = (r) => r.ministry_id ? timeRange(r.start_time, r.end_time) : timeRange(...sunTime(r, ME.ST));
  async function satRows(sundays) {
    if (!sundays.length) return [];
    const { data } = await sb.from("team_meetings").select(/** @type {"meeting_date, practice_start, practice_end, practice_cancelled, activity_days(*)"} */ (`meeting_date, practice_start, practice_end, practice_cancelled${ACT.generic().length ? ", activity_days(*)" : ""}`)).in("meeting_date", sundays.map((d) => addDays(d, -1)));
    return data || [];
  }
  // 023: 토요 연습 시작 시간 · 취소한 주는 '없음 · 당일 리허설'
  const satStart = (sr) => (sr?.practice_cancelled ? `없음 · 당일 ${ACT.s("rehearsal")}` : hm(satTime(sr, ME.ST)[0]));

  // ---------- 멤버 홈 ----------
  // v34.1: 홈 = 이번 주 머리 · 할 일 · 이번 주 섬김(타임라인) · 다음 섬김 3개 · 기도제목 (PLAN-034 · 목업 '구조안 · 팀원 홈')
  const DOWS = ["일", "월", "화", "수", "목", "금", "토"];
  const dmd = (iso) => `${DOWS[new Date(iso + "T00:00:00Z").getUTCDay()]} ${md(iso)}`;   // '토 11/14' — 같은 길이
  const HOME = { svc: null };
  // 4.3.4 홈 틀은 바탕(base/member-home.js) — 팀 운영은 mid 칸 두 개(이번 주 섬김 · 다음 섬김)를 붙여요. 두 칸이 같은 데이터라 한 번만 읽어요(ctx.ops)
  const homeOps = (ctx) => ctx.ops || (ctx.ops = loadHome(ctx));
  async function loadHome(ctx) {
    const { today, sat } = ctx;
    const [lu, prs, md0] = await Promise.all([
      sb.from("published_lineups").select("*").gte("service_date", today).order("service_date"),
      sb.from("ministry_practices").select("ministry_id, service_id, practice_date, start_time, end_time").gte("practice_date", today).order("practice_date"),
      meetingData(sat),
    ]);
    const SV = PRODUCTS.on("ops.serve");   // 4.2.8 섬김을 끄면 배치가 없어요 — 연습 · 리허설은 팀원 전체
    const rows = SV ? lu.data || [] : [];
    const mine = rows.filter((r) => r.member_id === ME.me.id);
    const groups = groupLineup(rows);
    const multiOf = (r) => groups.filter((g) => g[0].ministry_id && g[0].ministry_id === r.ministry_id).length > 1;
    const sats = await satRows([...new Set([...mine.filter((r) => !r.ministry_id).map((r) => r.service_date), ...(ACT.generic().length || !SV ? [addDays(sat, 1)] : [])])]);
    const roleOf = (r) => r.is_singer_leader ? "싱어 리더" : r.is_band_master ? "밴드 마스터" : "";
    const sameOf = (r) => rows.filter((x) => (x.service_id || x.service_date) === (r.service_id || r.service_date));
    const leadOf = (r) => sameOf(r).filter((x) => x.position_code === "leader").map((x) => x.member_name).join(", ");
    const bmOf = (r) => sameOf(r).find((x) => x.is_band_master)?.member_name || "";
    const practiceOf = (r) => {
      if (r.ministry_id) {
        const p = (prs.data || []).find((x) => x.ministry_id === r.ministry_id && x.service_id === r.service_id) || (prs.data || []).find((x) => x.ministry_id === r.ministry_id && !x.service_id);
        return p ? { date: p.practice_date, start: hm(p.start_time), end: hm(p.end_time), label: "연습" } : null;
      }
      const sd = addDays(r.service_date, -1), sr = sats.find((x) => x.meeting_date === sd);
      if (sr?.practice_cancelled) return { date: ACT.date("practice", sd), cancelled: true, label: `${ACT.n("practice")}` };
      const [a, b] = satTime(sr, ME.ST); return { date: ACT.date("practice", sd), start: hm(a), end: hm(b), label: `${ACT.n("practice")}` };
    };
    // v41.3: 이번 주 범용 활동 줄 — mine = 그 주 섬기는지 (대상 '그 주 섬기는 사람'이면 섬길 때만)
    const genTl = (sat0, mine) => ACT.generic().filter((r) => ACT.hits(r.code, sat0) && (r.target === "all" || mine)).map((r) => {
      const row = sats.find((x) => x.meeting_date === sat0), st = ACT.state(row, r.code, sat0), [a, z] = ACT.time(row, r.code), day = ACT.date(r.code, sat0), off = st === "cancel" || st === "no";
      return { d: day, h: `<div class="u-tli ${off ? "u-off" : ""}"><span class="u-tlt"><b>${dmd(day)}</b>${a && !off ? hm(a) : ""}</span><span class="u-tld"><i></i></span><span class="u-tlm"><b>${esc(r.name)}</b><small>${st === "cancel" ? "이번 주는 취소" : st === "no" ? "이번 주는 없어요" : st === "tbd" ? "정해지면 알려 드려요" : a ? timeRange(a, z) : ""}</small></span></div>` };
    });
    // 이번 주 = 다가오는 토요일 다음 날(주일)까지
    const weekEnd = addDays(sat, 1);
    const cur = mine.find((r) => r.service_date <= weekEnd);

    // 이번 주 섬김 (타임라인)
    let weekCard;
    const meetRow = () => {
      const st = md0.ms, mineAbs = md0.mine?.self_reported_at;
      const sameDay = ACT.date("meeting", sat) === ACT.date("practice", sat);
      const sub = st === "yes" ? (mineAbs ? `불참으로 알렸어요 · ${esc(md0.why)}` : sameDay ? "연습 끝나고" : "있어요") : st === "no" ? "이번 주는 없어요" : "정해지면 알려 드려요";
      const act = st === "yes" && md0.open ? (mineAbs ? `<button type="button" class="u-b u-gh u-sm" data-home-abs="cancel">참석으로</button>` : !md0.mine ? `<button type="button" class="u-b u-gh u-sm" data-home-abs="open">불참 알리기</button>` : "<span></span>") : st === "tbd" ? `<span class="u-badge u-mid">미정</span>` : "<span></span>";
      return `<div class="u-tli ${st === "no" || mineAbs ? "u-off" : ""}"><span class="u-tlt"><b>${dmd(ACT.date("meeting", sat))}</b>${st === "yes" && sameDay ? "연습 후" : ""}</span><span class="u-tld"><i></i></span><span class="u-tlm"><b>${ACT.n("meeting")}</b><small>${sub}</small></span>${act}</div>`;
    };
    const attLine = md0.recs.length ? `<div class="u-callout" style="background:transparent;padding:0 0;margin:0 16px"><span>최근 ${ACT.n("meeting")} 출석 <b>${md0.recs.length}번 중 ${md0.attended}번</b></span><span style="display:flex;gap:5px;flex:none" role="img" aria-label="최근 ${md0.recs.length}번 중 ${md0.attended}번 출석">${md0.recs.map((r) => `<i style="width:8px;height:8px;border-radius:4px;background:${md0.color(r.status)}" title="${md(r.team_meetings.meeting_date)} ${ATT[r.status]}"></i>`).join("")}</span></div>` : "";
    if (cur) {
      HOME.svc = null;
      const pr = practiceOf(cur), role = roleOf(cur), lead = leadOf(cur), bm = bmOf(cur);
      const [s0, s1] = cur.ministry_id ? [hm(cur.start_time), hm(cur.end_time)] : sunTime(cur, ME.ST).map(hm);
      const tl = [], tlD = [];
      if (pr) tlD.push(pr.date);
      if (pr) tl.push(`<div class="u-tli ${pr.cancelled ? "u-off" : ""}"><span class="u-tlt"><b>${dmd(pr.date)}</b>${pr.cancelled ? "" : pr.start}</span><span class="u-tld"><i></i></span><span class="u-tlm"><b>${pr.label}</b><small>${pr.cancelled ? `없음 · 당일 ${ACT.j("rehearsal", "으로", true)} 모여요` : `${pr.start}–${pr.end}${!cur.ministry_id ? " · 사전 모임 포함" : ""}`}</small></span><span></span></div>`);
      if (!cur.ministry_id || cur.service_date === weekEnd) { const md1 = ACT.date("meeting", sat), i = tlD.findIndex((x) => x > md1); tl.splice(i < 0 ? tl.length : i, 0, meetRow()); tlD.splice(i < 0 ? tlD.length : i, 0, md1); }
      tlD.push(cur.service_date);
      tl.push(`<div class="u-tli u-now"><span class="u-tlt"><b>${dmd(cur.service_date)}</b>${s0}</span><span class="u-tld"><i></i></span><span class="u-tlm"><b>${cur.ministry_id ? esc(svcTitle(cur, multiOf(cur))) : `${ACT.s("rehearsal")} · 섬김`}</b><small>${s0}–${s1}</small></span><span></span></div>`);
      // v41.3: 범용 활동 (그 주 섬김이면 '섬기는 사람' 대상도) — 날짜 순서대로 끼움
      genTl(sat, true).forEach((g) => { const i = tlD.findIndex((x) => x > g.d); tl.splice(i < 0 ? tl.length : i, 0, g.h); tlD.splice(i < 0 ? tlD.length : i, 0, g.d); });
      weekCard = `<section class="u-card" id="weekCard" data-sid="${cur.service_id || ""}">
        <div class="u-ch"><h2 class="u-ct">${fmtDate(cur.service_date, { month: "long", day: "numeric" })} ${esc(svcTitle(cur, multiOf(cur)))} 섬김</h2>
          <span class="u-cd">${[esc(cur.position_name), lead && "인도 " + esc(lead), bm && "밴마 " + esc(bm)].filter(Boolean).join(" · ")}</span>
          ${role ? `<span class="u-ca"><span class="u-badge">${role}</span></span>` : ""}</div>
        <div class="u-tl">${tl.join("")}</div>
        ${PRODUCTS.on("worship") ? `<div class="u-callout" id="weekConti"><i class="u-wait"></i><span>콘티 확인 중…</span></div>
        <div class="u-cf"><button type="button" class="u-b u-p" data-home="pdf" disabled>${UI.ICON.file}악보 열기</button><button type="button" class="u-b u-o" data-home="conti">콘티 보기</button></div>
        ` : ""}${attLine}</section>`;   // 4.3.4 콘티 줄 · 악보 열기는 찬양이 켜져 있을 때만
    } else if (!SV && !PRODUCTS.on("ops")) {
      weekCard = "";   // 4.2.9 팀 운영이 없는 팀(찬양만): 연습 · 모임 카드 없음
    } else if (!SV) {
      // 4.2.8 모임만: 이번 주 연습 · 팀모임 · 리허설 · 범용 활동 (모두 팀원 전체)
      const pr = practiceOf({ service_date: weekEnd }), [s0] = sunTime(null, ME.ST).map(hm);
      const items = [[pr.date, `<div class="u-tli ${pr.cancelled ? "u-off" : ""}"><span class="u-tlt"><b>${dmd(pr.date)}</b>${pr.cancelled ? "" : pr.start}</span><span class="u-tld"><i></i></span><span class="u-tlm"><b>${pr.label}</b><small>${pr.cancelled ? `없음 · 당일 ${ACT.j("rehearsal", "으로", true)} 모여요` : `${pr.start}–${pr.end} · 사전 모임 포함`}</small></span><span></span></div>`],
        [ACT.date("meeting", sat), meetRow()],
        [weekEnd, `<div class="u-tli"><span class="u-tlt"><b>${dmd(weekEnd)}</b>${s0}</span><span class="u-tld"><i></i></span><span class="u-tlm"><b>${ACT.n("rehearsal")}</b><small>${WK.name} · 팀원 전체</small></span><span></span></div>`],
        ...genTl(sat, true).map((g) => [g.d, g.h])];
      weekCard = `<section class="u-card" id="weekCard">
        <div class="u-ch"><h2 class="u-ct">이번 주 모임</h2><span class="u-cd">${fmtDate(weekEnd, { month: "long", day: "numeric" })} ${WK.name}까지</span></div>
        <div class="u-tl">${items.sort((a, b) => a[0].localeCompare(b[0])).map((x) => x[1]).join("")}</div>${attLine}</section>`;
    } else {
      weekCard = `<section class="u-card" id="weekCard">
        <div class="u-ch"><h2 class="u-ct">이번 주 ${ACT.n("meeting")}</h2><span class="u-cd">이번 주는 섬김이 없어요</span></div>
        <div class="u-tl">${[[ACT.date("meeting", sat), meetRow()], ...genTl(sat, false).map((g) => [g.d, g.h])].sort((a, b) => a[0].localeCompare(b[0])).map((x) => x[1]).join("")}</div>${attLine}</section>`;
    }

    // 다음 섬김 3개
    const next3 = mine.slice(0, 3), monthN = mine.filter((r) => r.service_date.slice(0, 7) === today.slice(0, 7)).length;
    const nextCard = `<section class="u-card">
      <div class="u-ch"><h2 class="u-ct">다음 섬김</h2><span class="u-cd">${mine.length ? `앞으로 ${mine.length}번${monthN ? ` · ${+today.slice(5, 7)}월에 ${monthN}번` : ""}` : "배치표가 확정되면 보여요"}</span><span class="u-ca"><a class="u-lnk" href="#lineup">배치표</a></span></div>
      ${next3.length ? `<div class="u-ig">${next3.map((r, i) => { const pr = practiceOf(r), lead = leadOf(r), role = roleOf(r);
        return `<div class="u-itm"><span class="u-dbx ${i === 0 && r === cur ? "u-on" : ""}"><b>${+r.service_date.slice(8, 10)}</b>${+r.service_date.slice(5, 7)}월 · ${DOWS[new Date(r.service_date + "T00:00:00Z").getUTCDay()]}</span>
          <span class="u-ic"><span class="u-it">${esc(svcTitle(r, multiOf(r)))} · ${esc(r.position_name)}</span><span class="u-id">${[pr ? (pr.cancelled ? `${pr.label} 없음 · 당일 ${ACT.s("rehearsal")}` : `${pr.label} ${md(pr.date)} ${pr.start}`) : "", lead && "인도 " + esc(lead)].filter(Boolean).join(" · ")}</span></span>
          ${r.ministry_id ? `<span class="u-badge u-ok">사역</span>` : role ? `<span class="u-badge">${role}</span>` : ""}</div>`; }).join("")}</div>`
        : `<div class="u-cb"><p class="muted small x-m0">다가오는 섬김이 아직 없어요.</p></div>`}</section>`;

    return { weekCard, nextCard: SV ? nextCard : "", sid: cur?.service_id || null };
  }
  // 이번 주 콘티 상태 한 줄 + 악보 열기
  async function fillWeekConti(sid) {
    const box = $("#weekConti"); if (!box) return;
    let svc = null;
    try { const { data } = await sb.rpc("conti_one", { p_service: sid }); svc = data; } catch {}
    if (!box.isConnected) return;
    const sl = svc?.setlist, pub = sl?.status === "published", items = sl?.items || [];
    const rt = items.reduce((a, x) => a + (x.duration_sec || 0), 0);
    const songs = items.filter((x) => !x.join_prev).length;
    if (pub) {
      HOME.svc = svc;
      box.innerHTML = `<i></i><span>콘티 ${sl.changes ? "수정됨" : "올라옴"} · ${songs}곡${rt ? ` · RT ${mmss(rt)}` : ""}</span>`;
      const b = $('#weekCard [data-home="pdf"]'); if (b) b.disabled = false;
    } else {
      const dl = svc?.deadline ? fmtDate(ME.fmtISO(svc.deadline), { month: "long", day: "numeric", weekday: "short" }) : "";
      box.innerHTML = `<i class="u-wait"></i><span>${sl ? "인도자가 콘티를 쓰는 중이에요" : "아직 콘티 전이에요"}${dl ? ` · 마감 ${dl}` : ""}</span>`;
    }
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#weekCard [data-home]"); if (!b) return;
    if (b.dataset.home === "pdf" && HOME.svc) return CONTI.openViewer(HOME.svc, {});
    if (b.dataset.home === "conti") ME.openConti?.($("#weekCard").dataset.sid);
  });

  // 팀모임 데이터 (홈 타임라인 · 불참 알리기)
  async function meetingData(sat) {
    const [tm, at] = await Promise.all([
      sb.from("team_meetings").select("meeting_date, meeting_status").eq("meeting_date", sat).maybeSingle(),
      sb.from("attendance").select("status, kind, reason_tag, reason, self_reported_at, team_meetings(meeting_date, meeting_status)").eq("member_id", ME.me.id).eq("kind", "meeting"),
    ]);
    const today = todayISO();
    const mine = (at.data || []).find((r) => r.team_meetings?.meeting_date === sat);
    const recs = (at.data || []).filter((r) => r.team_meetings && r.team_meetings.meeting_status === "yes" && !(r.self_reported_at && r.team_meetings.meeting_date >= today))
      .sort((a, b) => b.team_meetings.meeting_date.localeCompare(a.team_meetings.meeting_date)).slice(0, 5).reverse();
    return { sat, ms: tm.data?.meeting_status || "tbd", mine, open: Date.now() < preUntil(sat).getTime(),
      why: [mine?.reason_tag, mine?.reason].filter(Boolean).join(" · "), recs,
      attended: recs.filter((r) => r.status === "present" || r.status === "late").length,
      color: (s) => s === "present" ? "var(--primary)" : s === "late" ? "#D9A066" : s === "excused" ? BRAND.col("#C3BACF") : BRAND.col("#D8D2E3") };
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-home-abs]"); if (!b) return;
    const sat = upcomingSaturday();
    if (b.dataset.homeAbs === "cancel") {
      if (!(await UI.confirm({ title: "참석으로 바꿀까요?", msg: "불참 알림을 취소해요.", ok: "참석으로 바꾸기" }))) return;
      const { error } = await sb.rpc("cancel_meeting_absence", { p_date: sat });
      toast(error ? error.message || "바꾸지 못했어요" : "참석으로 바꿨어요", 3500); return ME.drawHome();
    }
    const f = { tag: null };
    const s = UI.sheet({ title: `${ACT.n("meeting")} 불참 알리기`, desc: `${fmtDate(sat, { month: "long", day: "numeric", weekday: "short" })} · 낮 12시까지 · 리더십에게만 보여요`,
      html: `<div class="chips2" data-abs-tags>${REASON_TAGS.map((t) => `<button type="button" data-tag="${t}" aria-pressed="false">${t}</button>`).join("")}</div>
        <input type="text" class="input x2-54" data-abs-text maxlength="200" placeholder="직접 적기 (칩 없이 적어도 돼요)">
        <p class="small muted" style="margin:8px 0 12px">출석에는 결석(미리 알림)으로 들어가요.</p>
        <div class="u-cf-acts"><button type="button" class="u-b u-o" data-u-close>취소</button><button type="button" class="u-b u-p" data-abs-send>불참 알리기</button></div>` });
    s.el.addEventListener("click", async (ev) => {
      const t = ev.target.closest("[data-abs-tags] [data-tag]");
      if (t) { f.tag = f.tag === t.dataset.tag ? null : t.dataset.tag; s.el.querySelectorAll("[data-abs-tags] [data-tag]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.tag === f.tag))); return; }
      const go2 = ev.target.closest("[data-abs-send]"); if (!go2) return;
      const text = s.el.querySelector("[data-abs-text]").value.trim();
      if (!f.tag && !text) return toast("불참 사유를 고르거나 적어 주세요");
      go2.disabled = true;
      const { error } = await sb.rpc("report_meeting_absence", { p_date: sat, p_tag: f.tag, p_reason: text || null });
      if (error) { go2.disabled = false; return toast(error.message || "알리지 못했어요", 4000); }
      s.close(); toast("리더십에게 불참을 알렸어요"); ME.drawHome();
    });
  });

  // ---------- 섬김 응답: 데이터 ----------
  async function openMonths() {
    const { data } = await sb.from("availability_months").select("*").eq("is_open", true)
      .gte("month", monthOf(todayISO())).order("month");
    return data || [];
  }
  function slotsOf(month) {
    return sundaysOf(month).flatMap((sun) => ACT.slots(sun));   // v41.4: 토요 연습 · 응답 받는 새 활동 · 주일
  }
  async function myAnswers(month) {
    const slots = slotsOf(month);
    const { data } = await sb.from("availability").select("date, kind, available, maybe, reason_tag, reason").eq("member_id", ME.me.id)
      .gte("date", slots[0].date).lte("date", slots[slots.length - 1].date);
    return data || [];
  }
  // 사역: 나에게 해당하는 것만 (대상 · 아직 지나지 않은 것)
  async function loadMinistries() {
    if (!PRODUCTS.on("ops.ministry")) return { list: [], av: [], pa: [], po: [] };   // 4.2.15 사역 스위치
    const today = todayISO();
    const [mi, tg, av, pa, po] = await Promise.all([
      sb.from("ministries").select("*, services(id, service_date, label, start_time, end_time, sort_order), ministry_practices(*)"),
      sb.from("ministry_targets").select("ministry_id").eq("member_id", ME.me.id),
      sb.from("ministry_availability").select("service_id, available, maybe, reason_tag, reason").eq("member_id", ME.me.id),
      sb.from("practice_answers").select("practice_id, available, maybe, reason_tag, reason").eq("member_id", ME.me.id),
      sb.from("ministry_poll").select("ministry_id, slots").eq("member_id", ME.me.id),
    ]);
    if (mi.error) return { list: [], av: [], pa: [], po: [] };
    const mine = new Set((tg.data || []).map((t) => t.ministry_id));
    const list = (mi.data || []).filter((m) => (m.target_mode === "all" || mine.has(m.id)) && m.services.some((s) => s.service_date >= today))
      .map((m) => ({ ...m, svs: m.services.slice().sort((a, b) => a.service_date.localeCompare(b.service_date) || a.sort_order - b.sort_order),
        prs: m.ministry_practices.slice().sort((a, b) => a.practice_date.localeCompare(b.practice_date)) }));
    return { list, av: av.data || [], pa: pa.data || [], po: po.data || [] };
  }
  // v37: 답 = true(가능) · "maybe"(미정) · false(불가) · undefined(아직)
  const ansV = (r) => (r ? (r.maybe ? "maybe" : r.available) : undefined);
  const ansRs = (r) => (r && !r.available ? { tag: r.reason_tag || null, text: r.reason || null } : null);
  const myAvail = (D, sid) => ansV(D.av.find((a) => a.service_id === sid));
  const myPract = (D, pid) => ansV(D.pa.find((a) => a.practice_id === pid));
  const pollable = (D, m) => m.practice_mode === "poll" && m.poll_open && m.svs.some((s) => myAvail(D, s.id) === true);
  // 정해진 연습 중 지금 물어볼 것: 본 섬김이 '가능'인 예배의 연습만 (불가로 바꾸면 숨김 · 답은 남겨 둠)
  const fixedAsk = (D, m) => m.practice_mode === "fixed" ? m.prs.filter((p) => p.practice_date >= todayISO()
    && (p.service_id ? myAvail(D, p.service_id) === true : m.svs.some((s) => myAvail(D, s.id) === true))) : [];
  // 사역 한 개에서 내가 답할 칸 수 / 답한 칸 수 (예배 + 정해진 연습)
  const minCount = (D, m) => {
    const fixed = fixedAsk(D, m);
    const total = m.svs.length + fixed.length;
    const sure = (v) => v === true || v === false;   // v37: 미정은 아직 남은 것으로 셈 (마감 전 독촉)
    const done = m.svs.filter((s) => sure(myAvail(D, s.id))).length + fixed.filter((p) => sure(myPract(D, p.id))).length;
    const maybe = m.svs.filter((s) => myAvail(D, s.id) === "maybe").length + fixed.filter((p) => myPract(D, p.id) === "maybe").length;
    return { total, done, maybe };
  };

  async function respondTodos() {   // v34.1: 홈 '할 일' 줄 (예전 배너)
    if (isObs() || !PRODUCTS.on("ops.serve")) return [];   // 4.2.8 섬김을 끄면 응답이 없어요
    const [months, D] = await Promise.all([openMonths(), loadMinistries()]);
    const out = [];
    for (const m of months) {
      const mins = D.list.filter((x) => x.response_mode === "monthly" && x.svs.some((s) => monthOf(s.service_date) === m.month));
      const total = slotsOf(m.month).length + mins.reduce((n, x) => n + minCount(D, x).total, 0);
      const mine = await myAnswers(m.month);
      const done = mine.filter((a) => !a.maybe).length + mins.reduce((n, x) => n + minCount(D, x).done, 0);
      const mb = mine.filter((a) => a.maybe).length + mins.reduce((n, x) => n + minCount(D, x).maybe, 0);
      if (done < total) out.push(banner(`${monthLabel(m.month)} 섬김 응답을 받고 있어요`, `${m.deadline ? fmtDate(m.deadline, { month: "long", day: "numeric", weekday: "short" }) + "까지 · " : ""}${done || mb ? `${total - done}개 남았어요${mb ? ` (미정 ${mb})` : ""}` : "아직 응답 전"}`, m.deadline, `month:${m.month}`));
    }
    D.list.filter((x) => x.response_mode === "separate" && x.response_open).forEach((x) => {
      const c = minCount(D, x);
      if (c.done < c.total) out.push(banner(`${x.name} 섬김 응답`, `${x.response_deadline ? fmtDate(x.response_deadline, { month: "long", day: "numeric", weekday: "short" }) + "까지 · " : ""}${x.svs.length > 1 ? `예배 ${x.svs.length}개` : mdw(x.svs[0].service_date)}`, x.response_deadline, `min:${x.id}`));
    });
    const todoPoll = D.list.filter((x) => pollable(D, x) && !D.po.some((p) => p.ministry_id === x.id));
    if (todoPoll.length) {
      const dl = todoPoll.map((x) => x.poll_deadline).filter(Boolean).sort()[0];
      out.push(banner(`${todoPoll.map((x) => x.name).join(" · ")} 연습 시간을 골라 주세요`, `${dl ? fmtDate(dl, { month: "long", day: "numeric", weekday: "short" }) + "까지 · " : ""}되는 칸을 눌러 고르기`, dl, "poll:all"));
    }
    return out;
    function banner(t, sub, dl, key) {
      return { kind: key.startsWith("poll") ? "poll" : "resp", title: t, sub: esc(sub) + (dl ? ` · ${dday(dl)}` : ""), href: "#respond", key, btn: key.startsWith("poll") ? "고르기" : "응답하기" };
    }
  }

  // ---------- 섬김 응답 화면 ----------
  ME.respondKey = null;
  const paints = {};   // 연습 시간 칠하기 상태 (사역 묶음별)
  async function renderRespond() {
    const v = $("#view-respond");
    const dp = ME.deep?.v === "respond" ? ME.deep : null;
    if (dp) { ME.deep = null; ME.respondKey = dp.arg.startsWith("poll:") ? "poll:all" : dp.arg; }
    const [months, D] = await Promise.all([openMonths(), loadMinistries()]);
    const items = [
      ...months.map((m) => ({ key: `month:${m.month}`, title: `${monthLabel(m.month)} 섬김`, sub: m.deadline ? `${md(m.deadline)}까지` : "응답 받는 중" })),
      ...D.list.filter((x) => x.response_mode === "separate" && x.response_open).map((x) => ({ key: `min:${x.id}`, title: x.name, sub: x.response_deadline ? `${md(x.response_deadline)}까지` : "섬김 응답" })),
      ...(D.list.some((x) => pollable(D, x)) ? [{ key: "poll:all", title: "연습 시간", sub: `${D.list.filter((x) => pollable(D, x)).length}개 사역` }] : []),
    ];
    if (!items.length) {
      v.innerHTML = `<h1 class="x2-1">섬김 응답</h1>
        <div class="empty">지금은 응답 받는 일정이 없어요.<br>리더가 응답을 열면 여기에 보여요.</div>`;
      if (dp) deepNote(v, "알림의 응답은 이미 마감됐어요.");
      return;
    }
    const gone = dp && !items.some((i) => i.key === ME.respondKey);
    if (!items.some((i) => i.key === ME.respondKey)) ME.respondKey = items[0].key;
    const pick = items.length > 1 ? `<div class="resp-pick" id="respPick">${items.map((i) => `<button type="button" data-key="${i.key}" aria-pressed="${i.key === ME.respondKey}"><b>${esc(i.title)}</b><span>${esc(i.sub)}</span></button>`).join("")}</div>` : "";
    const [kind, id] = ME.respondKey.split(":");
    if (kind === "month") await drawMonth(v, months.find((m) => m.month === id), D, pick);
    if (kind === "min") drawMinistry(v, D.list.find((x) => x.id === id), D, pick);
    if (kind === "poll") drawPoll(v, D, pick);
    $("#respPick")?.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { ME.respondKey = b.dataset.key; renderRespond(); } });
    if (dp) focusRespond(v, dp, gone);
  }
  // 알림으로 들어왔을 때: 아직 안 한 첫 칸으로. 다 했으면 '이미 응답했어요'
  function focusRespond(v, dp, gone) {
    if (gone) return deepNote(v, "알림의 응답은 마감됐거나 대상이 아니에요. 지금 받는 응답을 보여 드려요.");
    if (dp.pid) { const r = v.querySelector(`[data-pid="${dp.pid}"]`); if (r) return hit(r); }
    if (ME.respondKey === "poll:all") {
      const anyPicked = !!v.querySelector('.c[aria-pressed="true"]');
      if (anyPicked) { deepNote(v, "이미 연습 시간을 골랐어요. 바꾸고 싶으면 칸을 다시 눌러 주세요."); return window.scrollTo(0, 0); }
      return hit(v.querySelector("[data-pwrap]"), "start");
    }
    const rows = $$(".ans-row", v).filter((r) => r.offsetParent);
    const todo = rows.find((r) => !r.querySelector('[aria-pressed="true"]'));
    if (todo) return hit(todo);
    const poll = v.querySelector("[data-poll-inline] [data-pwrap]");
    if (poll && !poll.querySelector('.c[aria-pressed="true"]')) return hit(poll, "start");
    deepNote(v, "이미 모두 응답했어요. 바꾸고 싶으면 다시 눌러 주세요.");
    window.scrollTo(0, 0);
  }

  // 가능/미정/불가 한 줄 — v37: 미정 · 불가는 사유(칩 · 직접)를 붙일 수 있어요 (리더십에게만 보여요)
  const rsText = (rs) => [rs?.tag, rs?.text].filter(Boolean).join(" · ");
  const ansRow = (attrs, title, sub, x, rs) => `<div class="ans-row ansrow ans3" ${attrs}>
      <span style="display:flex;flex-direction:column"><b>${title}</b><span class="muted small">${sub}</span></span>
      <button type="button" class="ans" data-v="true" aria-pressed="${x === true}">가능</button>
      <button type="button" class="ans" data-v="maybe" aria-pressed="${x === "maybe"}">미정</button>
      <button type="button" class="ans" data-v="false" aria-pressed="${x === false}">불가</button>
      ${x === "maybe" || x === false ? `<button type="button" class="ans-rs ${rsText(rs) ? "" : "none"}" data-rs data-tag="${esc(rs?.tag || "")}" data-text="${esc(rs?.text || "")}">${rsText(rs) ? `사유 · ${esc(rsText(rs))}` : "+ 사유 적기"}</button>` : ""}</div>`;
  // 사역 예배·연습 줄
  //  본 섬김 '가능'을 누르면 바로 아래에 연습(정해진 연습 가능 여부 · 연습 시간 칠하기)이 펼쳐짐
  const minRows = (D, m) => {
    const fixed = fixedAsk(D, m);
    const poll = pollable(D, m);
    const unlock = m.svs.map((s) => s.id).join(" ");
    return `${m.svs.map((s) => ansRow(`data-sid="${s.id}"`, esc(m.svs.length > 1 ? s.label || m.name : m.name),
      `${fmtDate(s.service_date, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(s.start_time, s.end_time)}`, myAvail(D, s.id), ansRs(D.av.find((a) => a.service_id === s.id)))).join("")}
    ${fixed.length ? `<div class="prac-in" data-prac-for="${unlock}"><span class="small muted x-b">연습도 가능한지 알려 주세요</span>
      ${fixed.map((p) => ansRow(`data-pid="${p.id}"`, m.svs.length > 1 && p.service_id ? `${esc(m.svs.find((s) => s.id === p.service_id)?.label || "")} 연습` : "사전 연습",
        `${fmtDate(p.practice_date, { month: "long", day: "numeric", weekday: "short" })} ${timeRange(p.start_time, p.end_time)}`, myPract(D, p.id), ansRs(D.pa.find((a) => a.practice_id === p.id)))).join("")}</div>` : ""}
    ${poll ? `<div class="poll-in" data-prac-for="${unlock}" data-poll-inline="${m.id}"></div>` : ""}`;
  };
  // 화면 안 '연습 시간 고르기' 칸 그리기
  const mountPollInline = (v, D) => $$("[data-poll-inline]", v).forEach((el) => drawPoll(el, D, "", [el.dataset.pollInline]));
  const progress = (done, total, maybe = 0) => `<div class="prog-head x2-28"><span></span>
      <b class="small x2-17" id="progLabel">${done} / ${total} 응답${maybe ? ` · 미정 ${maybe}` : ""}</b></div>
    <div style="height:6px;border-radius:999px;background:var(--tint-2);overflow:hidden"><div id="progBar" style="height:6px;border-radius:999px;background:var(--violet);width:${total ? Math.round(done / total * 100) : 0}%"></div></div>`;

  // v37: 사유 고르기 (팀모임 불참과 같은 칩) — 비워도 저장돼요. 지난번 사유를 먼저 채워 둬요
  const RS_K = BRAND.key("resp.lastReason");
  function reasonSheet(what, cur) {
    return new Promise((done) => {
      const last = (() => { try { return JSON.parse(localStorage.getItem(RS_K) || "null"); } catch { return null; } })();
      const f = { tag: cur?.tag ?? last?.tag ?? null };
      const text0 = cur ? cur.text || "" : last?.text || "";
      let ok = false;
      const s = UI.sheet({ title: what === "maybe" ? "미정 · 사유" : "불가 · 사유", desc: "리더십에게만 보여요 · 비워도 돼요",
        html: `<div class="chips2" data-rs-tags>${REASON_TAGS.map((t) => `<button type="button" data-tag="${t}" aria-pressed="${f.tag === t}">${t}</button>`).join("")}</div>
          <input type="text" class="input x2-54" data-rs-text maxlength="200" placeholder="직접 적기 (예: 오후만 가능해요)" value="${esc(text0)}">
          <p class="small muted" style="margin:8px 0 12px">${what === "maybe" ? "미정은 마감 전에 가능 · 불가로 정해 주세요. 마감 전에 한 번 더 알려 드려요." : `${ACT.n("practice")} · ${WK.name} · 사역 어디서든 같은 사유 칩을 써요.`}</p>
          <div class="u-cf-acts"><button type="button" class="u-b u-o" data-rs-skip>사유 없이</button><button type="button" class="u-b u-p" data-rs-ok>저장</button></div>`,
        onClose: () => { if (!ok) done(null); } });
      s.el.addEventListener("click", (ev) => {
        const t = ev.target.closest("[data-rs-tags] [data-tag]");
        if (t) { f.tag = f.tag === t.dataset.tag ? null : t.dataset.tag; s.el.querySelectorAll("[data-rs-tags] [data-tag]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.tag === f.tag))); return; }
        const sk = ev.target.closest("[data-rs-skip]"), go = ev.target.closest("[data-rs-ok]"); if (!sk && !go) return;
        const text = sk ? "" : s.el.querySelector("[data-rs-text]").value.trim();
        const r = sk ? { tag: null, text: null } : { tag: f.tag, text: text || null };
        if (r.tag || r.text) { try { localStorage.setItem(RS_K, JSON.stringify(r)); } catch {} }
        ok = true; s.close(); done(r);
      });
    });
  }
  async function bindAnswers(v, total, monthSave) {
    const refresh = () => {
      const rows = $$(".ans-row", v);
      const n = rows.filter((r) => r.querySelector('.ans[data-v="true"][aria-pressed="true"], .ans[data-v="false"][aria-pressed="true"]')).length;
      const mb = rows.filter((r) => r.querySelector('.ans[data-v="maybe"][aria-pressed="true"]')).length;
      $("#progLabel").textContent = `${n} / ${total} 응답${mb ? ` · 미정 ${mb}` : ""}`;
      $("#progBar").style.width = Math.round(n / total * 100) + "%";
      if (n === total) toast("모두 응답했어요");
    };
    const save = (row, row2) => {
      if (row.dataset.sid) return sb.from("ministry_availability").upsert({ service_id: row.dataset.sid, member_id: ME.me.id, ...row2 });
      if (row.dataset.pid) return sb.from("practice_answers").upsert({ practice_id: row.dataset.pid, member_id: ME.me.id, ...row2 });
      return monthSave([{ date: row.dataset.date, kind: row.dataset.kind, ...row2 }]);
    };
    v.querySelectorAll(".ans-row").forEach((row) => row.addEventListener("click", async (e) => {
      const rb = e.target.closest("[data-rs]");
      const b = rb ? row.querySelector('.ans[aria-pressed="true"]') : e.target.closest(".ans"); if (!b) return;
      const val = b.dataset.v;
      if (!rb && b.getAttribute("aria-pressed") === "true" && val === "true") return;
      let rs = { tag: null, text: null };
      if (val !== "true") {
        const got = await reasonSheet(val, rb ? row._rs || null : null);
        if (!got) return;   // 창을 닫으면 그대로
        rs = got;
      }
      const row2 = { available: val === "true", maybe: val === "maybe", reason_tag: rs.tag, reason: rs.text };
      const { error } = await save(row, row2);
      if (error) { toast("저장하지 못했어요. 응답이 마감됐는지 확인해 주세요"); return renderRespond(); }
      if (row.dataset.sid) return afterServiceAnswer(row.dataset.sid, val === "true");
      row._rs = rs;
      row.querySelectorAll(".ans").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      row.querySelector("[data-rs]")?.remove();
      if (val !== "true") row.insertAdjacentHTML("beforeend", `<button type="button" class="ans-rs ${rsText(rs) ? "" : "none"}" data-rs>${rsText(rs) ? `사유 · ${esc(rsText(rs))}` : "+ 사유 적기"}</button>`);
      refresh();
    }));
    // 이미 저장된 사유를 줄에 기억 (고칠 때 채워 둠)
    v.querySelectorAll(".ans-row").forEach((row) => { const t = row.querySelector("[data-rs]"); if (t && t.dataset.tag !== undefined) row._rs = { tag: t.dataset.tag || null, text: t.dataset.text || null }; });
  }

  // 사역 본 섬김을 바꾸면: 연습 칸이 바로 펼쳐지거나 숨겨지도록 다시 그리고, 새로 펼쳐진 칸으로 스크롤
  async function afterServiceAnswer(sid, val) {
    const had = !!document.querySelector(`#view-respond [data-prac-for~="${sid}"]`);
    const y = window.scrollY;
    await renderRespond();
    window.scrollTo(0, y);
    const box = document.querySelector(`#view-respond [data-prac-for~="${sid}"]`);
    if (val && box && !had) {
      box.classList.add("just");
      const r = box.getBoundingClientRect();
      if (r.top > window.innerHeight - 160 || r.bottom > window.innerHeight) window.scrollTo({ top: window.scrollY + r.top - 120, behavior: "smooth" });
    }
  }

  async function drawMonth(v, m, D, pick) {
    const slots = slotsOf(m.month);
    const ans = await myAnswers(m.month);
    const sats = await satRows(sundaysOf(m.month));
    const { data: noteRow } = await sb.from("availability_notes").select("note").eq("member_id", ME.me.id).eq("month", m.month).maybeSingle();
    const rowOf = (s) => ans.find((x) => x.date === s.date && x.kind === s.kind);
    const val = (s) => ansV(rowOf(s));
    const mins = D.list.filter((x) => x.response_mode === "monthly" && x.svs.some((s) => monthOf(s.service_date) === m.month));
    const total = slots.length + mins.reduce((n, x) => n + minCount(D, x).total, 0);
    const done = slots.filter((s) => val(s) === true || val(s) === false).length + mins.reduce((n, x) => n + minCount(D, x).done, 0);
    const maybeN = slots.filter((s) => val(s) === "maybe").length + mins.reduce((n, x) => n + minCount(D, x).maybe, 0);
    const save = (rows) => sb.from("availability").upsert(rows.map((r) => ({ member_id: ME.me.id, ...r })));

    v.innerHTML = `
      <div class="x-col x-g10">
        ${pick}
        <h1 class="x2-1">${monthLabel(m.month)} 섬김 응답</h1>
        <div class="card" style="display:flex;flex-direction:column;gap:10px;padding:14px 18px">
          <span class="muted small">${m.deadline ? fmtDate(m.deadline, { month: "long", day: "numeric", weekday: "short" }) + "까지" : "마감일 미정"}</span>
          ${progress(done, total, maybeN)}
          <button type="button" class="btn btn-soft" id="allYes">${[ACT.n("practice"), ...[...new Set(slots.filter((s) => !["sat_practice", "sunday"].includes(s.kind)).map((s) => s.kind))].map((k) => ACT.n(k))].join("·")}·${WK.name} 전부 가능으로 채우기</button>
        </div>
      </div>
      ${sundaysOf(m.month).map((sun) => `<section class="card" style="display:flex;flex-direction:column;gap:12px;padding:16px 18px">
        <h2 class="x-14 x-b">${fmtDate(sun, { month: "long", day: "numeric" })} ${WK.name} 주간</h2>
        ${slots.filter((s) => s.sun === sun).map((s) => ansRow(`data-date="${s.date}" data-kind="${s.kind}"`, s.kind === "sunday" ? `${WK.name} 예배` : s.kind === "sat_practice" ? `${ACT.n("practice")}` : ACT.n(s.kind),
          `${fmtDate(s.day || s.date, { month: "long", day: "numeric", weekday: "short" })}${s.kind === "sunday" ? " " + hm(ME.ST.sunday_start) : s.kind === "sat_practice" ? " " + satStart(sats.find((x) => x.meeting_date === s.date)) : ACT.row(s.kind).start_time ? " " + hm(ACT.row(s.kind).start_time) : ""}`, val(s), ansRs(rowOf(s)))).join("")}</section>`).join("")}
      ${mins.map((x) => `<section class="card" style="display:flex;flex-direction:column;gap:12px;padding:16px 18px;border:1px solid var(--violet-soft)">
        <h2 class="x-14 x-b">${esc(x.name)} <span class="chip chip-violet">사역</span></h2>
        ${minRows(D, x)}</section>`).join("")}
      <label class="field x-14 x-b">리더에게 전할 말
        <span class="hint">예: 11/15는 오후만 가능해요</span>
        <textarea class="x2-19" id="respNote" maxlength="300">${esc(noteRow?.note || "")}</textarea></label>
      <p class="muted small x2-63">누르는 즉시 저장돼요. 마감 전까지 언제든 바꿀 수 있어요.</p>`;
    bindAnswers(v, total, save);
    mountPollInline(v, D);
    $("#allYes").addEventListener("click", async () => {
      const { error } = await save(slots.map((s) => ({ date: s.date, kind: s.kind, available: true, maybe: false, reason_tag: null, reason: null })));
      if (error) return toast("저장하지 못했어요. 응답이 마감됐는지 확인해 주세요");
      renderRespond();
    });
    $("#respNote").addEventListener("change", async (e) => {
      const note = e.target.value.trim();
      const q = note
        ? sb.from("availability_notes").upsert({ member_id: ME.me.id, month: m.month, note })
        : sb.from("availability_notes").delete().eq("member_id", ME.me.id).eq("month", m.month);
      const { error } = await q;
      toast(error ? "저장하지 못했어요" : "리더에게 전할 말을 저장했어요");
    });
  }

  function drawMinistry(v, m, D, pick) {
    const c = minCount(D, m);
    const last = m.svs[m.svs.length - 1].service_date;
    const span = m.svs.length > 1 ? `${fmtDate(m.svs[0].service_date, { month: "long", day: "numeric", weekday: "short" })} – ${+last.slice(8)}일 (${["주일", "월", "화", "수", "목", "금", "토"][dowOf(last)]})` : "";
    const fixed = m.prs.filter((p) => p.practice_date >= todayISO());
    v.innerHTML = `${pick}
      <h1 class="x2-1">${esc(m.name)} 섬김 응답</h1>
      <div class="card" style="display:flex;flex-direction:column;gap:8px;padding:14px 18px">
        <span class="muted small">${span ? span + " · " : ""}${m.response_deadline ? fmtDate(m.response_deadline, { month: "long", day: "numeric" }) + "까지" : "마감일 미정"}</span>
        ${progress(c.done, c.total, c.maybe)}
        ${m.practice_mode === "poll" && fixed.length ? `<span class="small"><b>연습</b> ${fixed.map((p) => `${mdw(p.practice_date)} ${timeRange(p.start_time, p.end_time)}`).join(", ")} <span class="chip chip-ok">확정</span></span>` : ""}
        ${m.practice_mode === "poll" && !fixed.length ? `<span class="small muted">연습 시간은 '가능'으로 답한 분께 따로 여쭤봐요.</span>` : ""}
      </div>
      <section class="card x-col x-g12">${minRows(D, m)}</section>
      <p class="muted small x2-63">누르는 즉시 저장돼요. 마감 전까지 바꿀 수 있어요.</p>`;
    bindAnswers(v, c.total, null);
    mountPollInline(v, D);
  }

  // 연습 가능 시간 고르기 (30분 칸) — 취합 중인 사역이 여러 개면 한 화면에서 같이 받음
  //  한 번 누르면 선택, 다시 누르면 해제. 날짜를 누르면 그날 전체, 시간을 누르면 그 줄 전체. 누르는 즉시 저장
  //  고른 칸은 사역마다 그 사역의 후보 날짜·시간대에 들어가는 것만 나눠서 저장
  const PCOLORS = [BRAND.col("#8654CB"), "#C0612B", "#1F7A8C", "#A3366E"];
  //  only: 이 사역들만 (섬김 응답 화면 안에 펼칠 때) · keep: 칠하는 중 다시 그리기
  function drawPoll(v, D, pick, only = null, keep = false) {
    const inline = !!only;
    const mins = D.list.filter((x) => pollable(D, x) && (!only || only.includes(x.id)));
    if (!mins.length) { v.innerHTML = ""; return; }
    const info = mins.map((mi, i) => ({ mi, color: PCOLORS[i % PCOLORS.length], days: new Set(pollDays(mi)), t0: toMin(mi.poll_day_start), t1: toMin(mi.poll_day_end) }));
    const covers = (x, d, t) => x.days.has(d) && toMin(t) >= x.t0 && toMin(t) < x.t1;
    const valid = (d, t) => info.some((x) => covers(x, d, t));
    const days = [...new Set(info.flatMap((x) => [...x.days]))].sort();
    const T0 = Math.min(...info.map((x) => x.t0)), T1 = Math.max(...info.map((x) => x.t1));
    const times = []; for (let t = T0; t < T1; t += 30) times.push(fromMin(t));
    const key = mins.map((m) => m.id).join(",");
    let paint = paints[key];
    // 새로 그릴 때는 저장된 값으로 맞춤 (다른 화면에서 칠한 것 반영). 저장 대기 중이면 그대로
    if (!paint || (!keep && !paint.pending)) {
      const mine = (mi) => (D.po.find((p) => p.ministry_id === mi.id)?.slots || []).slice().sort();
      paint = paints[key] = { key, page: paint?.page || 0, sel: new Set(mins.flatMap(mine)), saved: Object.fromEntries(mins.map((mi) => [mi.id, JSON.stringify(mine(mi))])), at: paint?.at || "" };
    }
    // 7일이 넘으면 주(주일~토) 단위로 넘김
    const wk = (d) => addDays(d, -dowOf(d));
    const pages = days.length > 7 ? [...new Set(days.map(wk))].map((w) => days.filter((d) => wk(d) === w)) : [days];
    if (paint.page >= pages.length) paint.page = 0;
    const pd = pages[paint.page] || [];
    const DOW = ["주일", "월", "화", "수", "목", "금", "토"];
    const cols = `grid-template-columns:46px repeat(${pd.length}, minmax(0,1fr))`;
    const lenText = (n) => n % 60 ? `${Math.floor(n / 60)}시간 ${n % 60}분` : `${n / 60}시간`;
    const dls = mins.map((x) => x.poll_deadline).filter(Boolean).sort();
    // 사역별 요약: 고른 시간 + 연습 길이만큼 이어진 곳
    const summary = info.map((x) => {
      const L = Math.ceil((x.mi.practice_minutes || 120) / 30), parts = []; let long = 0;
      [...x.days].sort().forEach((d) => {
        let run = null;
        for (let t = x.t0; t <= x.t1; t += 30) {
          const on = t < x.t1 && paint.sel.has(`${d} ${fromMin(t)}`);
          if (on && run === null) run = t;
          if (!on && run !== null) { parts.push(`${md(d)} ${fromMin(run)}–${fromMin(t)}`); long += Math.max(0, Math.floor((t - run) / 30) - L + 1) > 0 ? 1 : 0; run = null; }
        }
      });
      return `<div><span class="x-row x-ac x-g6"><span class="mtag2" style="background:${x.color}">${esc(x.mi.name)}</span>
        <b class="small" style="color:${!parts.length || !long ? "var(--warn)" : "var(--ok)"}">${!parts.length ? "아직 안 골랐어요" : long ? `${lenText(x.mi.practice_minutes)} 이어진 시간 ${long}곳` : `${lenText(x.mi.practice_minutes)} 이어진 시간이 없어요`}</b></span>
        <span class="small muted" style="line-height:1.5">${parts.join(" · ") || "날짜 아래 표시를 보고 이 사역 날짜에서 골라 주세요"}</span></div>`;
    }).join("");

    v.innerHTML = `${pick}
      ${inline ? `<div class="poll-in-hd"><b>연습 가능 시간 고르기</b><span class="small muted">본 섬김 '가능'이라 연습 시간도 여쭤봐요</span></div>`
        : `<h1 class="x2-1">연습 시간 고르기</h1>`}
      <div class="card" style="display:flex;flex-direction:column;gap:8px;padding:14px 18px${inline ? ";background:var(--bg)" : ""}">
        <span class="muted small">${mins.length > 1 ? `'가능'으로 답한 사역 ${mins.length}개의 연습 시간을 한 번에 받아요. ` : ""}되는 칸을 누르면 바로 저장돼요.</span>
        ${info.map((x) => `<span class="small x2-30"><span class="mtag2" style="background:${x.color}">${esc(x.mi.name)}</span>
          ${x.mi.svs.filter((s) => myAvail(D, s.id) === true).map((s) => `${mdw(s.service_date)}${x.mi.svs.length > 1 && s.label ? " " + esc(s.label) : ""}`).join(", ")} · 연습 ${lenText(x.mi.practice_minutes)} · ${hm(x.mi.poll_day_start)}–${hm(x.mi.poll_day_end)}</span>`).join("")}
        ${dls.length ? `<b class="small x2-13">${fmtDate(dls[0], { month: "long", day: "numeric", weekday: "short" })}까지</b>` : ""}
      </div>
      <div class="wkpager">${pages.length > 1 ? pages.map((p, i) => `<button type="button" class="btn btn-ghost btn-sm" data-page="${i}" aria-pressed="${i === paint.page}">${md(p[0])} 주</button>`).join("") : ""}
        <span class="x-f1"></span><button type="button" class="btn btn-ghost btn-sm" data-pclear>모두 지우기</button></div>
      <span class="small muted x2-37">날짜를 누르면 그날 전체, 시간을 누르면 그 줄 전체가 켜지고 꺼져요.</span>
      <div class="pick2-wrap" data-pwrap>
        <div class="pick2-head"><div class="pick2" style="${cols};padding:0">
          <span class="small muted" style="align-self:end;text-align:center;font-size:10.5px">시간</span>
          ${pd.map((d) => {
            const mine = info.filter((x) => x.days.has(d)), any = times.some((t) => paint.sel.has(`${d} ${t}`)), dw = dowOf(d);
            return `<button type="button" class="dh ${dw === 0 || dw === 6 ? "we" : ""} ${any ? "any" : ""}" data-day="${d}" aria-label="${mdw(d)} 전체">
              <b>${+d.slice(8)}</b><span>${DOW[dw]}</span>${mine.map((x) => `<i style="background:${x.color}">${esc(x.mi.name)}</i>`).join("")}</button>`;
          }).join("")}</div></div>
        <div class="pick2" style="${cols}">
          ${times.map((t) => `<button type="button" class="th" data-time="${t}" aria-label="${t} 줄 전체">${t.endsWith(":00") ? t : ""}</button>${pd.map((d) => {
            const k = `${d} ${t}`, ok = valid(d, t);
            return `<button type="button" class="c" data-k="${k}" aria-pressed="${ok && paint.sel.has(k)}" ${ok ? "" : "disabled"} aria-label="${mdw(d)} ${t}${ok ? "" : " 받지 않는 시간"}"></button>`;
          }).join("")}`).join("")}
        </div>
      </div>
      <div class="psum">${summary}</div>
      <p class="small" style="margin:0;text-align:center;font-weight:600;color:var(--ok)" data-psaved>${paint.at || "누르는 즉시 저장돼요"}</p>`;

    const redraw = () => { drawPoll(v, D, pick, only, true); };
    const save = () => {
      clearTimeout(paint.timer);
      paint.pending = true;
      paint.timer = setTimeout(async () => {
        let fail = false;
        for (const x of info) {
          const slots = [...paint.sel].filter((k) => { const [d, t] = k.split(" "); return covers(x, d, t); }).sort();
          const js = JSON.stringify(slots);
          if (js === paint.saved[x.mi.id]) continue;
          const { error } = await sb.from("ministry_poll").upsert({ ministry_id: x.mi.id, member_id: ME.me.id, slots });
          if (error) { fail = true; continue; }
          paint.saved[x.mi.id] = js;
          const row = D.po.find((p) => p.ministry_id === x.mi.id);
          if (row) row.slots = slots; else D.po.push({ ministry_id: x.mi.id, slots });
        }
        const n = new Date();
        paint.at = fail ? "" : `저장됨 · ${n.getHours()}:${String(n.getMinutes()).padStart(2, "0")}`;
        if (fail) toast("저장하지 못했어요. 취합이 마감됐는지 확인해 주세요");
        paint.pending = false;
        const el = v.querySelector("[data-psaved]"); if (el) el.textContent = paint.at || "저장하지 못했어요";
      }, 400);
    };
    const setMany = (keys) => {
      if (!keys.length) return;
      const all = keys.every((k) => paint.sel.has(k));
      keys.forEach((k) => (all ? paint.sel.delete(k) : paint.sel.add(k)));
      save(); redraw();
    };
    v.querySelector("[data-pwrap]").addEventListener("click", (e) => {
      const c = e.target.closest(".c");
      if (c && !c.disabled) { paint.sel.has(c.dataset.k) ? paint.sel.delete(c.dataset.k) : paint.sel.add(c.dataset.k); save(); return redraw(); }
      const dh = e.target.closest("[data-day]");
      if (dh) return setMany(times.filter((t) => valid(dh.dataset.day, t)).map((t) => `${dh.dataset.day} ${t}`));
      const th = e.target.closest("[data-time]");
      if (th) return setMany(pd.filter((d) => valid(d, th.dataset.time)).map((d) => `${d} ${th.dataset.time}`));
    });
    $$("[data-page]", v).forEach((b) => b.addEventListener("click", () => { paint.page = +b.dataset.page; redraw(); }));
    v.querySelector("[data-pclear]").onclick = () => {
      if (!paint.sel.size) return;
      if (!confirm("고른 시간을 모두 지울까요?")) return;
      paint.sel.clear(); save(); redraw();
    };
  }

  // ---------- 배치표 ----------
  ME.lineupMonth = null; ME.lineupMode = "list"; ME.lineupTab = "month";
  ME.lineupMonth = null; ME.lineupMode = "list"; ME.lineupTab = "month";
  ME.lineupMonth = null; ME.lineupMode = "list"; ME.lineupTab = "month";
  // 전체 표: 한 달(주일 + 예배 1개 사역) / 예배 2개 이상 사역은 따로 탭
  function drawLineupTable(v, groups, multi, head) {
    const multis = [...new Map(groups.filter((g) => multi(g[0])).map((g) => [g[0].ministry_id, g[0].ministry_name])).entries()];
    if (ME.lineupTab !== "month" && !multis.some(([id]) => id === ME.lineupTab)) ME.lineupTab = "month";
    const shown = groups.filter((g) => ME.lineupTab === "month" ? !multi(g[0]) : g[0].ministry_id === ME.lineupTab);
    const multiTab = ME.lineupTab !== "month";
    const nameOf = (r) => String(r.member_name).replace(/ \(객원\)$/, "(G)");
    const rows = shown.map((list) => {
      const h = list[0];
      const cell = (code) => list.filter((r) => r.position_code === code).sort((a, b) => a.slot - b.slot).map((r) => ({ n: nameOf(r), b: !!(r.is_singer_leader || r.is_band_master), me: r.member_id === ME.me.id }));
      return { date: LTABLE.korDate(h.service_date), sub: h.ministry_id ? (multiTab ? (h.label || h.ministry_name) : h.ministry_name) : "", green: !!h.ministry_id && !multiTab,
        cells: Object.fromEntries(LTABLE.COLS.map(([k]) => [k, cell(k)])) };
    });
    const title = multiTab ? `${multis.find(([id]) => id === ME.lineupTab)[1]} 배치표` : `${monthLabel(ME.lineupMonth)} 배치표`;
    v.innerHTML = `${head}
      ${multis.length ? `<div class="chips2"><button type="button" data-lt="month" aria-pressed="${!multiTab}">${monthLabel(ME.lineupMonth)}</button>${multis.map(([id, nm]) => `<button type="button" data-lt="${id}" aria-pressed="${ME.lineupTab === id}">${esc(nm)}</button>`).join("")}</div>` : ""}
      ${rows.length ? `<div class="card m-lt x2-49">${LTABLE.html(rows)}</div>
        <span class="muted small">옆으로 밀어 보세요. 굵은 이름 = 싱어 리더·밴드 마스터, 보라 바탕 = 나</span>
        <button type="button" class="btn btn-primary btn-block" id="ltSave">${ICON.share}이미지로 저장 · 공유</button>`
        : `<div class="empty">${monthLabel(ME.lineupMonth)} 확정된 배치표가 아직 없어요.</div>`}`;
    $$("[data-lt]", v).forEach((b) => b.addEventListener("click", () => { ME.lineupTab = b.dataset.lt; renderLineup(); }));
    $("#ltSave")?.addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { const r = await LTABLE.save(await LTABLE.png(rows, title), `${title}.png`); if (r === "saved") toast(`${title}.png를 저장했어요`); }
      catch { toast("이미지를 만들지 못했어요"); }
      b.disabled = false;
    });
  }

  async function renderLineup() {
    const v = $("#view-lineup");
    const dp = ME.deep?.v === "lineup" ? ME.deep : null;
    if (dp) { ME.deep = null; if (/^\d{4}-\d{2}-01$/.test(dp.arg)) ME.lineupMonth = dp.arg; ME.lineupMode = "list"; }
    if (!ME.lineupMonth) ME.lineupMonth = monthOf(todayISO());
    const { data } = await sb.from("published_lineups").select("*")
      .gte("service_date", ME.lineupMonth).lt("service_date", addMonths(ME.lineupMonth, 1))
      .order("service_date").order("sort_order").order("slot");
    const rows = data || [];
    const groups = groupLineup(rows);
    const sats = await satRows([...new Set(rows.filter((r) => !r.ministry_id).map((r) => r.service_date))]);
    const multi = (r) => groups.filter((g) => g[0].ministry_id && g[0].ministry_id === r.ministry_id).length > 1;
    const role = (r) => r.is_singer_leader ? "싱어 리더" : r.is_band_master ? "밴드 마스터" : "";
    const head = `
      <div class="x2-64">
        <button type="button" class="btn btn-ghost btn-sm" id="prevM" aria-label="이전 달">이전 달</button>
        <h1 class="x2-1">${monthLabel(ME.lineupMonth)} 배치표</h1>
        <button type="button" class="btn btn-ghost btn-sm" id="nextM" aria-label="다음 달">다음 달</button>
      </div>
      <div class="segbar x2-56" role="group" aria-label="보기 방식"><button type="button" data-lm="list" aria-pressed="${ME.lineupMode === "list"}">예배별</button><button type="button" data-lm="table" aria-pressed="${ME.lineupMode === "table"}">전체 표</button></div>`;
    const bindNav = () => {
      $("#prevM").onclick = () => { ME.lineupMonth = addMonths(ME.lineupMonth, -1); renderLineup(); };
      $("#nextM").onclick = () => { ME.lineupMonth = addMonths(ME.lineupMonth, 1); renderLineup(); };
      $$("[data-lm]", v).forEach((b) => b.addEventListener("click", () => { ME.lineupMode = b.dataset.lm; renderLineup(); }));
    };
    if (ME.lineupMode === "table") { drawLineupTable(v, groups, multi, head); return bindNav(); }
    v.innerHTML = `${head}
      ${groups.length ? groups.map((list) => {
        const h = list[0], d = h.service_date;
        const mine = list.some((r) => r.member_id === ME.me.id);
        const sub = h.ministry_id ? `${mdw(d)} · ${svcTime(h)}` : `${svcTime(h).split("–")[0]} · ${ACT.n("practice")} ${md(ACT.date("practice", addDays(d, -1)))} ${satStart(sats.find((x) => x.meeting_date === addDays(d, -1)))}`;
        return `<section class="card ${mine ? "bordered" : ""}" data-date="${d}" style="display:flex;flex-direction:column;gap:6px;${mine ? "border-color:var(--violet-soft)" : ""}">
          <div class="card-head" style="margin-bottom:4px;flex-wrap:wrap"><h2 class="card-title">${h.ministry_id ? `${esc(svcTitle(h, multi(h)))} <span class="chip chip-violet">사역</span>` : `${fmtDate(d, { month: "long", day: "numeric" })} ${WK.name}`}</h2>
            <span class="muted small">${sub}</span></div>
          ${h.note ? `<p class="muted small" style="margin:0 0 4px">${esc(h.note)}</p>` : ""}
          ${list.map((r) => `<div style="display:grid;grid-template-columns:84px minmax(0,1fr) auto;gap:10px;align-items:center;padding:7px 10px;border-radius:10px;${r.member_id === ME.me.id ? "background:var(--tint);" : ""}">
            <span class="muted small x-b">${esc(r.position_name)}</span>
            <span style="font-weight:${r.member_id === ME.me.id ? 800 : 500};${r.member_id === ME.me.id ? "color:var(--violet)" : ""}">${esc(r.member_name)}${r.member_id === ME.me.id ? " (나)" : ""}</span>
            ${role(r) ? `<span class="chip chip-violet">${role(r)}</span>` : "<span></span>"}</div>`).join("")}
        </section>`;
      }).join("") : `<div class="empty">${monthLabel(ME.lineupMonth)} 확정된 배치표가 아직 없어요.</div>`}`;
    bindNav();
    if (dp) {   // 배치표 공개 알림: 내가 섬기는 첫 예배로
      const mine = $$("section.card.bordered[data-date]", v);
      hit(mine.find((x) => x.dataset.date >= todayISO()) || mine[0], "start");
    }
  }
  // ---- 팀 운영: 섬김(배치표 | 섬김 응답) — 수습은 안 보여요, 예배MC · 교역자는 배치표만
  //  섬김 탭: 마지막에 본 화면 (처음엔 배치표)
  function serveLast() {
    let v = null; try { v = sessionStorage.getItem(BRAND.key("serve")); } catch {}
    return v === "respond" && !isObs() ? "respond" : "lineup";
  }
  ME.tab("serve", "섬김", "table", { at: 30, show: () => ME.me.status !== "trainee", to: () => serveLast() });
  ME.on("tabs", () => {
    if (isObs()) $('#serveNav [data-sv="respond"]').remove();
    $("#serveNav").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sv]"); if (!b) return;
      try { sessionStorage.setItem(BRAND.key("serve"), b.dataset.sv); } catch {}
      go(b.dataset.sv);
    });
  });
  const serveSync = (v) => {
    const sv = v === "respond" || v === "lineup";
    $("#serveNav").classList.toggle("hidden", !sv || ME.me.status === "trainee");
    $$("#serveNav [data-sv]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sv === v)));
    if (sv) { try { sessionStorage.setItem(BRAND.key("serve"), v); } catch {} }
  };
  const empty = (vw) => !vw.innerHTML.trim();
  ME.view("respond", { tab: "serve", allow: () => ME.me.status !== "trainee" && !isObs(), skel: empty, sync: serveSync, show: () => renderRespond() });
  ME.view("lineup", { tab: "serve", allow: () => ME.me.status !== "trainee", skel: empty, show: () => renderLineup() });
  ME.alias("practice", { base: "home", resolve: () => resolvePractice() });   // 사역 연습 확정 알림
  ME.keep("respondKey", "lineupMonth", "lineupMode", "lineupTab");
  // ---- 4.3.4.1 다른 사람이 고친 데이터 알림 (팀원은 섬김 응답 · 배치표에서 — 리더십이 응답 달 · 사역 · 배치를 바꿀 때)
  ME.live(["respond"], ["availability_months", "ministries", "ministry_targets", "ministry_practices", "services"]);
  ME.live(["lineup"], ["assignments", "services"]);
  // ---- 홈 (틀은 바탕 base/member-home.js — 4.3.4)
  ME.homeCard({ slot: "mid", at: 10, html: async (ctx) => (await homeOps(ctx)).weekCard,
    after: async (ctx) => { if (!ctx.ops) return; const d = await ctx.ops; if (d.sid && PRODUCTS.on("worship")) fillWeekConti(d.sid); } });
  ME.homeCard({ slot: "mid", at: 20, html: async (ctx) => (await homeOps(ctx)).nextCard });
  ME.homeTodo(() => respondTodos(), 10);   // 섬김 응답 · 연습 시간 (투표보다 먼저)
  ME.traineeCard({ at: 30, html: () => meetingCard() });   // 팀모임 카드 (팀 운영)
})();
