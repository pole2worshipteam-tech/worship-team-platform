// =====================================================================
//  소통 · 관리 화면 (4.3.2 assets/products/comm/) — 나눔 관리(기도제목 · 다짐) · 공지 보내기 · 투표 · 멤버 상세 '다짐 · 면담' · 설정 › 소통
//  admin.js 다음에 불러와요. 맨 아래 '바탕에 등록' 묶음이 메뉴 · 주소 · 알림 탭 · 설정 · 멤버 상세 칸을 바탕에 알려요
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { api, byPos, headCount, hourLabel, memberName, modal, namesNim, NDEF, nfill, NOTIFY_NAME, NV, openSend, posKind, renderNotify, S } = AD;


  // ---------------------------------------------------------------- 4.2.10 다짐 · 면담 기록 (migration_050)
  //  다짐 = 본인이 써요(리더십은 읽기만) · 면담 기록 = 리더십끼리만 (본인에게 안 보여요) · 알림 없음
  const PL_KIND = { quarter: "분기 체크인", half: "반기 원온원", etc: "그 밖에" };
  let talkForm = null;   // { member, date, kind, body }
  const plDay = (t) => md(String(t).slice(0, 10));
  async function drawPledgeBox(m) {
    const [pl, tk] = await Promise.all([
      sb.from("pledges").select("id, body, created_at, updated_at, ended_at").eq("member_id", m.id).order("created_at", { ascending: false }),
      sb.from("pledge_talks").select("id, talk_date, kind, body, author_id, created_at").eq("member_id", m.id).order("talk_date", { ascending: false }).order("created_at", { ascending: false }),
    ]);
    const box = $("#plBox"); if (!box || location.hash !== "#member/" + m.id) return;
    if (pl.error || tk.error) { box.innerHTML = `<section class="panel"><h2>다짐 · 면담</h2><span class="small muted">migration_050을 실행하면 보여요.</span></section>`; return; }
    const cur = (pl.data || []).find((p) => !p.ended_at), past = (pl.data || []).filter((p) => p.ended_at);
    const f = talkForm?.member === m.id ? talkForm : null;
    const edited = cur && String(cur.updated_at).slice(0, 10) !== String(cur.created_at).slice(0, 10);
    box.innerHTML = `<div class="two">
        <section class="panel" id="plPanel"><h2>다짐 <small>본인이 써요 · 본인과 리더십만 봐요</small></h2>
          ${cur ? `<p class="pl-body pl-hl x-m0">${esc(cur.body)}</p><span class="small muted">${plDay(cur.created_at)} 씀${edited ? ` · ${plDay(cur.updated_at)} 고침` : ""}</span>`
            : `<span class="small muted">아직 다짐이 없어요. 본인이 나눔 › 내 다짐에서 써요.</span>`}
          ${past.length ? `<details class="pl-past"><summary class="linkbtn">지난 다짐 ${past.length}개</summary>
            <div class="pl-hist x-mt4">${past.map((p) => `<div><span class="small muted">${plDay(p.created_at)} ~ ${plDay(p.ended_at)}</span><span class="pl-body">${esc(p.body)}</span></div>`).join("")}</div></details>` : ""}
        </section>
        <section class="panel" id="talkPanel"><h2>면담 기록 <small>리더십끼리만 봐요 · 본인에게는 안 보여요</small></h2>
          ${f ? `<div class="x-col x-g10" id="tkForm">
              <label class="field"><span>날짜</span><input type="date" class="input x-wa" id="tkDate" value="${f.date}"></label>
              <div class="seg x-ss" role="group" aria-label="면담 종류" id="tkKind">${Object.entries(PL_KIND).map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${f.kind === k}">${n}</button>`).join("")}</div>
              <textarea class="input" id="tkBody" rows="4" maxlength="2000" placeholder="이야기한 것 · 다음에 확인할 것" aria-label="면담 내용">${esc(f.body)}</textarea>
              <div class="row x-je"><button type="button" class="btn btn-ghost" id="tkCancel">취소</button><button type="button" class="btn btn-primary" id="tkSave">저장</button></div></div>`
            : `<button type="button" class="btn btn-ghost btn-sm x-ss" id="tkNew">+ 기록 남기기</button>`}
          ${(tk.data || []).length ? `<div class="pl-hist">${tk.data.map((t) => `<div data-tk="${t.id}"><div class="row x-ac x-g6"><span class="chip chip-violet">${PL_KIND[t.kind] || t.kind}</span>
              <span class="small muted">${plDay(t.talk_date)} · ${esc(memberName(t.author_id) || "—")}</span><button type="button" class="linkbtn pl-r" data-tk-del="${t.id}">삭제</button></div>
              <span class="pl-body">${esc(t.body)}</span></div>`).join("")}</div>`
            : f ? "" : `<span class="small muted">아직 면담 기록이 없어요.</span>`}
        </section></div>`;
    const keep = () => { if (!talkForm) return; talkForm.date = $("#tkDate")?.value || talkForm.date; talkForm.body = $("#tkBody")?.value ?? talkForm.body; };
    $("#tkNew")?.addEventListener("click", () => { talkForm = { member: m.id, date: todayISO(), kind: "quarter", body: "" }; drawPledgeBox(m).then(() => $("#tkBody")?.focus()); });
    $("#tkKind")?.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (!b) return; keep(); talkForm.kind = b.dataset.k; $$("#tkKind [data-k]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
    $("#tkCancel")?.addEventListener("click", () => { talkForm = null; drawPledgeBox(m); });
    $("#tkSave")?.addEventListener("click", async (e) => {
      keep();
      const body = talkForm.body.trim();
      if (!talkForm.date) return toast("날짜를 골라 주세요");
      if (!body) return toast("면담 내용을 적어 주세요");
      e.currentTarget.disabled = true;
      const { error } = await sb.from("pledge_talks").insert({ member_id: m.id, talk_date: talkForm.date, kind: talkForm.kind, body });
      if (error) { e.currentTarget.disabled = false; return toast("저장하지 못했어요: " + error.message, 4000); }
      talkForm = null; toast("면담 기록을 남겼어요"); drawPledgeBox(m);
    });
    $$("[data-tk-del]", box).forEach((b) => b.addEventListener("click", () => {
      const t = tk.data.find((x) => x.id === b.dataset.tkDel);
      modal({ title: "면담 기록 삭제", danger: true, confirmLabel: "삭제",
        body: `<p class="x-m0">${plDay(t.talk_date)} ${PL_KIND[t.kind]} 기록을 지울까요? 되돌릴 수 없어요.</p>`,
        onConfirm: async (close) => {
          const { error } = await sb.from("pledge_talks").delete().eq("id", t.id);
          if (error) return toast("지우지 못했어요: " + error.message, 4000);
          close(); toast("면담 기록을 지웠어요"); drawPledgeBox(m);
        } });
    }));
  }

  // 나눔 관리 › 다짐 — 모두의 지금 다짐 (정식 팀원 · 수습 · 예배MC · 교역자 빼고)
  const PLB = { part: "all" };
  async function renderPledgeBoard() {
    const { data, error } = await sb.from("pledges").select("member_id, body, created_at").is("ended_at", null);
    if (location.hash !== "#sharing" || SH.tab !== "pledge") return;
    const people = S.members.filter((m) => m.is_active && m.status === "active").sort((a, b) => a.name.localeCompare(b.name, "ko"));
    const byId = new Map((data || []).map((p) => [p.member_id, p]));
    const wrote = people.filter((m) => byId.has(m.id)), not = people.filter((m) => !byId.has(m.id));
    const part = (m) => posKind(m.main_position) === "band" ? "band" : posKind(m.main_position) === "vocal" ? "vocal" : "other";
    const shown = PLB.part === "none" ? [] : wrote.filter((m) => PLB.part === "all" || part(m) === PLB.part)
      .sort((a, b) => String(byId.get(b.id).created_at).localeCompare(String(byId.get(a.id).created_at)) || a.name.localeCompare(b.name, "ko"));
    const pct = people.length ? Math.round(100 * wrote.length / people.length) : 0;
    const chip = (k, t) => `<button type="button" data-plb="${k}" aria-pressed="${PLB.part === k}">${t}</button>`;
    const notList = (PLB.part === "none" ? not : not.filter((m) => PLB.part === "all" || part(m) === PLB.part));
    $("#shBody").innerHTML = error ? `<div class="empty">다짐을 불러오지 못했어요. migration_050을 실행했는지 확인해 주세요.</div>` : `
      <section class="panel" style="gap:12px" id="plBoard"><h2>모두의 다짐 <small>${wrote.length} / ${people.length}명이 썼어요 · 본인과 리더십만 봐요</small></h2>
        <div class="pl-bar" role="img" aria-label="${people.length}명 중 ${wrote.length}명이 썼어요"><i style="width:${pct}%"></i></div>
        <div class="row x-sb x-wrap x-g8"><div class="seg" role="group" aria-label="파트">${chip("all", "전체")}${chip("vocal", "싱어")}${chip("band", "밴드")}${chip("none", `아직 안 씀 ${not.length}`)}</div>
          <button type="button" class="btn btn-ghost btn-sm" id="plbReload">새로 고침</button></div>
        ${PLB.part === "none" ? "" : `<div class="pl-hist">${shown.map((m) => { const p = byId.get(m.id); return `<div><div class="row x-ac x-g6"><a class="x-plain x-b" href="#member/${m.id}">${esc(m.name)}</a>
            <span class="chip chip-violet">${esc(POS_SHORT[m.main_position] || positionName(m.main_position))}</span><span class="small muted pl-r">${plDay(p.created_at)}</span></div>
            <span class="pl-body">${esc(p.body)}</span></div>`; }).join("") || `<div class="empty">${PLB.part === "all" ? "아직 쓴 사람이 없어요." : "이 파트에서 쓴 사람이 없어요."}</div>`}</div>`}
      </section>
      ${notList.length ? `<section class="panel" id="plNot"><h2>아직 안 쓴 사람 <small>${notList.length}명</small></h2>
        <div class="row x-wrap x-g6">${notList.map((m) => `<a class="btn btn-ghost btn-sm" href="#member/${m.id}">${esc(m.name)}</a>`).join("")}</div></section>` : ""}`;
    $$("[data-plb]").forEach((b) => b.addEventListener("click", () => { PLB.part = b.dataset.plb; renderPledgeBoard(); }));
    $("#plbReload")?.addEventListener("click", () => renderPledgeBoard().then(() => toast("새로 불러왔어요")));
  }

  // ---------------------------------------------------------------- 설정 · 기본 시간 · 추천 기준 · 테스트 데이터
  // ================================================================ 나눔 관리 (019, 리더십)
  //  팀원 '나눔' 탭에 올라온 것을 리더십이 한눈에 보고 정리. 지금은 기도제목만 (QT · 성경읽기가 생기면 탭으로 붙임)
  //  숨기기: 팀원에게는 안 보이고(작성자 포함), 여기서 복원할 수 있어요. 작성자에게 알림은 가지 않아요
  const SH = { tab: "prayer", range: "4", week: "all", who: "all", by: "all", state: "shown", share: "all", q: "" };
  const SH_PICK = new Set();
  //  4.2.10 위쪽 탭 '기도 | 다짐' (다짐 = 모두의 다짐 · renderPledgeBoard)
  //  4.2.13 기도제목(comm.pray) · 다짐(comm.pledge) 스위치 — 하나만 켜져 있으면 탭 없이 그것만
  const shTabs = () => !(PRODUCTS.on("comm.pray") && PRODUCTS.on("comm.pledge")) ? "" : `<div class="tabs" role="tablist"><button type="button" role="tab" data-shtab="prayer" aria-selected="${SH.tab === "prayer"}">기도</button><button type="button" role="tab" data-shtab="pledge" aria-selected="${SH.tab === "pledge"}">다짐</button></div>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-shtab]"); if (!b || b.dataset.shtab === SH.tab) return;
    SH.tab = b.dataset.shtab; renderSharing();
  });
  async function renderSharing() {
    if (!PRODUCTS.on("comm.pray")) SH.tab = "pledge"; else if (!PRODUCTS.on("comm.pledge")) SH.tab = "prayer";   // 4.2.13
    if (SH.tab === "pledge") {
      $("#content").innerHTML = `<div class="page-head"><div class="x-col x-g4"><h1 class="page-title">나눔 관리 <span class="chip chip-violet x2-53">리더십 전용</span></h1>
          <p class="lead x-m0">정식 팀원의 지금 다짐을 한 화면에서 봐요. 다짐은 본인과 리더십만 보고, 이름을 누르면 지난 다짐 · 면담 기록으로 가요.</p></div></div>
        ${shTabs()}<div class="x-col x-g16" id="shBody">${UI.skel(2, 3)}</div>`;
      return renderPledgeBoard();
    }
    $("#content").innerHTML = `<div class="page-head"><h1 class="page-title">나눔 관리</h1></div>${UI.skel(2, 3)}`;
    const thisWeek = lastSaturday(todayISO());
    const weeksBack = SH.range === "all" ? 520 : +SH.range;
    const from = addDays(thisWeek, -7 * (weeksBack - 1));
    const trendFrom = addDays(thisWeek, -7 * 7);
    const [ps, st, roster] = await Promise.all([
      // v36: 표의 이름 칸은 함수로만 읽어요(익명) — 리더십은 모두 그대로
      sb.rpc("prayer_rows", { p_from: SH.range === "all" ? "2000-01-01" : (from < trendFrom ? from : trendFrom) }),
      sb.rpc("prayer_status", { p_from: from < trendFrom ? from : trendFrom }),
      sb.rpc("team_roster"),
    ]);
    if (ps.error) { $("#content").innerHTML = `<div class="empty">기도제목을 불러오지 못했어요. migration_035를 실행했는지 확인해 주세요.</div>`; return; }
    const all = (ps.data || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const nameOf = (id) => S.members.find((m) => m.id === id)?.name || (roster.data || []).find((m) => m.id === id)?.name || "팀원";
    const totals = new Map(((st.data || {}).weeks || []).map((w) => [w.week_of, w.total]));
    const inRange = all.filter((p) => p.week_of >= from);
    const shown = (p) => !p.hidden_at;
    // ---- 현황
    const cur = all.filter((p) => p.week_of === thisWeek && shown(p));
    const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
    const perWeek = weeks.map((w) => ({ w, n: all.filter((p) => p.week_of === w && shown(p)).length, t: totals.get(w) || 0 }));
    const maxN = Math.max(1, ...perWeek.map((x) => x.n));
    const hiddenN = inRange.filter((p) => !shown(p)).length;
    // ---- 목록 (필터)
    const weekOpts = [...new Set(inRange.map((p) => p.week_of))].sort().reverse();
    if (SH.week !== "all" && !weekOpts.includes(SH.week)) SH.week = "all";
    const owners = [...new Set(inRange.map((p) => p.member_id))].map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name, "ko"));
    if (SH.who !== "all" && !owners.some((o) => o.id === SH.who)) SH.who = "all";
    const q = SH.q.trim();
    const list = inRange.filter((p) => (SH.state === "hidden" ? !shown(p) : SH.state === "shown" ? shown(p) : true)
      && (SH.week === "all" || p.week_of === SH.week) && (SH.who === "all" || p.member_id === SH.who)
      && (SH.share === "all" || (SH.share === "on") === !!p.share)
      && (SH.by === "all" || (SH.by === "anon" ? p.anon : SH.by === "self" ? !p.author_id || p.author_id === p.member_id : p.author_id && p.author_id !== p.member_id))
      && (!q || KO.match(p.body, q) || KO.match(nameOf(p.member_id), q)));
    [...SH_PICK].forEach((id) => { if (!list.some((p) => String(p.id) === id)) SH_PICK.delete(id); });
    const seg = (key, opts) => `<div class="seg" data-sh="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${SH[key] === v}">${l}</button>`).join("")}</div>`;
    const row = (p) => {
      const proxy = p.author_id && p.author_id !== p.member_id;
      return `<div class="sh-row ${shown(p) ? "" : "off"} ${SH_PICK.has(String(p.id)) ? "on" : ""}" data-pid="${p.id}">
        <input type="checkbox" data-shpick="${p.id}" ${SH_PICK.has(String(p.id)) ? "checked" : ""} aria-label="${esc(nameOf(p.member_id))} 기도제목 고르기">
        <div class="sh-main"><div class="sh-hd"><b>${esc(nameOf(p.member_id))}</b>
            ${p.urgent ? `<span class="chip chip-warn">급한 기도</span>` : ""}
            ${p.anon ? `<span class="chip chip-gray" title="팀원에게는 '익명'으로 보여요">익명</span>` : ""}
            ${proxy ? `<span class="chip chip-violet">${esc(nameOf(p.author_id))} 올림</span>` : `<span class="chip chip-gray">본인이 올림</span>`}
            ${p.share ? `<span class="chip chip-violet" title="올린 사람이 중보기도방에 공유해도 된다고 했어요">중보기도방 공유</span>` : `<span class="chip chip-gray">공유 안 함</span>`}
            ${shown(p) ? "" : `<span class="chip chip-bad">숨김</span>`}</div>
          <p class="sh-body">${esc(p.body)}</p>
          <span class="small muted">${md(p.week_of)} 주간 · ${fmtDateTime(p.created_at)}${p.hidden_at ? ` · ${fmtDateTime(p.hidden_at)} ${esc(nameOf(p.hidden_by))} 숨김` : ""}</span></div>
        <div class="sh-act">${shown(p) ? `<button type="button" class="btn btn-ghost btn-sm" data-shhide="${p.id}">숨기기</button>` : `<button type="button" class="btn btn-soft btn-sm" data-shshow="${p.id}">복원</button>`}</div></div>`;
    };
    $("#content").innerHTML = `<div class="page-head"><div class="x-col x-g4"><h1 class="page-title">나눔 관리 <span class="chip chip-violet x2-53">리더십 전용</span></h1>
        <p class="lead x-m0">팀원 '나눔' 탭에 올라온 것을 한눈에 보고 정리해요. 숨긴 것은 팀원에게 안 보이고, 여기서 다시 복원할 수 있어요. 작성자에게 알림은 가지 않아요. '익명'은 팀원에게 이름 없이 보이고, 여기에서만 누구 것인지 보여요.</p></div></div>
      ${shTabs()}
      <div class="kpis">
        <div class="kpi x2-11"><span>이번 주 기도제목</span><b>${cur.length}개</b><small>${md(thisWeek)} ${ACT.n("meeting")} 주간</small></div>
        <div class="kpi"><span>이번 주 나눈 사람</span><b>${new Set(cur.map((p) => p.member_id)).size}명</b><small>대신 올린 것 ${cur.filter((p) => p.author_id && p.author_id !== p.member_id).length}개 · 급한 기도 ${cur.filter((p) => p.urgent).length}개</small></div>
        <div class="kpi"><span>이번 주 함께 기도</span><b>${totals.get(thisWeek) || 0}번</b><small>'기도했습니다' 누른 횟수</small></div>
        <div class="kpi"><span>숨긴 기도제목</span><b>${hiddenN}개</b><small>${SH.range === "all" ? "전체 기간" : `최근 ${SH.range}주`}</small></div>
      </div>
      <section class="panel"><h2>최근 8주 <small>막대 = 기도제목 수 · 아래 = 함께 기도 횟수</small></h2>
        <div class="sh-trend">${perWeek.map((x) => `<div class="${x.w === thisWeek ? "cur" : ""}" title="${md(x.w)} 주간 · 기도제목 ${x.n}개 · 함께 기도 ${x.t}번"><b>${x.n}</b><i style="height:${Math.max(x.n ? 6 : 2, Math.round(84 * x.n / maxN))}px"></i><span>${md(x.w)}</span><small>기도 ${x.t}</small></div>`).join("")}</div></section>
      <section class="panel" style="gap:12px">
        <div class="sh-filters">
          <div class="row"><span class="small muted x-b">기간</span>${seg("range", [["1", "이번 주"], ["4", "4주"], ["12", "12주"], ["all", "전체"]])}</div>
          <div class="row"><span class="small muted x-b">상태</span>${seg("state", [["shown", "보이는 것"], ["hidden", `숨김 ${hiddenN}`], ["any", "모두"]])}</div>
          <div class="row"><span class="small muted x-b">중보기도방</span>${seg("share", [["all", "전체"], ["on", "공유함"], ["off", "공유 안 함"]])}</div>
          <div class="row"><span class="small muted x-b">올린 방식</span>${seg("by", [["all", "전체"], ["self", "본인이 올림"], ["proxy", "나눔 리더가 대신"], ["anon", "익명"]])}</div>
          <div class="row">
            <select class="select" id="shWeek" aria-label="주차"><option value="all">모든 주차</option>${weekOpts.map((w) => `<option value="${w}" ${SH.week === w ? "selected" : ""}>${md(w)} 주간 · ${inRange.filter((p) => p.week_of === w).length}개</option>`).join("")}</select>
            <select class="select" id="shWho" aria-label="누구의 기도제목"><option value="all">모든 사람</option>${owners.map((o) => `<option value="${o.id}" ${SH.who === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>
            <input class="search" id="shQ" type="search" placeholder="내용·이름 검색" value="${esc(SH.q)}" aria-label="내용 검색"></div>
        </div>
        <div class="sh-bar"><label class="pillchk"><input type="checkbox" id="shAll" ${list.length && list.every((p) => SH_PICK.has(String(p.id))) ? "checked" : ""}>보이는 ${list.length}개 모두</label>
          <span class="small muted x-f1">${SH_PICK.size ? `${SH_PICK.size}개 골랐어요` : "여러 개를 골라 한 번에 숨기거나 복원할 수 있어요"}</span>
          <button type="button" class="btn btn-soft btn-sm" id="shRoom" ${list.some((p) => p.share && shown(p)) ? "" : "disabled"}>중보기도방 문구 복사</button>
          <button type="button" class="btn btn-ghost btn-sm" id="shHideN" ${[...SH_PICK].some((id) => shown(all.find((p) => String(p.id) === id) || {})) ? "" : "disabled"}>골라서 숨기기</button>
          <button type="button" class="btn btn-soft btn-sm" id="shShowN" ${[...SH_PICK].some((id) => !shown(all.find((p) => String(p.id) === id) || { hidden_at: null })) ? "" : "disabled"}>골라서 복원</button></div>
        <div class="sh-list">${list.map(row).join("") || `<div class="empty">${SH.state === "hidden" ? "숨긴 기도제목이 없어요." : "조건에 맞는 기도제목이 없어요."}</div>`}</div>
      </section>`;
    // ---- 이벤트
    $$("[data-sh]").forEach((box) => box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; SH[box.dataset.sh] = b.dataset.v; SH_PICK.clear(); renderSharing(); }));
    $("#shWeek").onchange = (e) => { SH.week = e.target.value; renderSharing(); };
    $("#shWho").onchange = (e) => { SH.who = e.target.value; renderSharing(); };
    $("#shQ").oninput = (e) => { SH.q = e.target.value; clearTimeout(renderSharing.t); renderSharing.t = setTimeout(async () => { await renderSharing(); const i = $("#shQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
    $$("[data-shpick]").forEach((c) => c.addEventListener("change", () => { c.checked ? SH_PICK.add(c.dataset.shpick) : SH_PICK.delete(c.dataset.shpick); renderSharing(); }));
    $("#shAll").onchange = (e) => { list.forEach((p) => (e.target.checked ? SH_PICK.add(String(p.id)) : SH_PICK.delete(String(p.id)))); renderSharing(); };
    const setHidden = async (ids, hide) => {
      if (!ids.length) return;
      const { error } = await sb.from("prayers").update({ hidden_at: hide ? new Date().toISOString() : null }).in("id", ids.map(Number));
      if (error) return toast((hide ? "숨기지" : "복원하지") + " 못했어요: " + error.message, 4000);
      ids.forEach((id) => SH_PICK.delete(String(id)));
      toast(hide ? `${ids.length}개를 숨겼어요 · 팀원에게 안 보여요` : `${ids.length}개를 복원했어요`); renderSharing();
    };
    $$("[data-shhide]").forEach((b) => b.addEventListener("click", () => setHidden([b.dataset.shhide], true)));
    $$("[data-shshow]").forEach((b) => b.addEventListener("click", () => setHidden([b.dataset.shshow], false)));
    $("#shHideN").onclick = () => {
      const ids = [...SH_PICK].filter((id) => shown(all.find((p) => String(p.id) === id) || {}));
      modal({ title: `기도제목 ${ids.length}개 숨기기`, confirmLabel: "숨기기",
        body: `<p class="x-m0">팀원 '나눔' 탭에서 바로 사라져요(올린 사람에게도 안 보여요). 알림은 가지 않고, 여기 '숨김'에서 언제든 복원할 수 있어요.</p>`,
        onConfirm: async (close) => { close(); await setHidden(ids, true); } });
    };
    // 4.3.3.7 중보기도방에 보낼 문구 — 지금 보이는 목록 중 '공유함'이고 숨기지 않은 것만, 주간마다 묶어서 (익명은 '익명')
    $("#shRoom").onclick = async () => {
      const rows = list.filter((p) => p.share && shown(p)).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      if (!rows.length) return toast("공유해도 되는 기도제목이 없어요");
      const weeks = [...new Set(rows.map((p) => p.week_of))].sort();
      const text = weeks.map((w) => `[${md(w)} 주간 ${BRAND.name} 기도제목]\n\n` + rows.filter((p) => p.week_of === w)
        .map((p) => `• ${p.anon ? "익명" : nameOf(p.member_id)}\n${p.body}`).join("\n\n")).join("\n\n\n");
      toast((await copyText(text)) ? `기도제목 ${rows.length}개를 복사했어요 · 중보기도방에 붙여 넣으세요` : "복사하지 못했어요", 3500);
    };
    $("#shShowN").onclick = () => setHidden([...SH_PICK].filter((id) => !shown(all.find((p) => String(p.id) === id) || { hidden_at: null })), false);
  }
  // 016: 공지에 붙이는 투표 (기본: 하나만 · 실명 · 사흘 뒤 밤 9시 마감)
  const newVote = () => ({ on: false, options: ["", ""], multi: false, anonymous: false, date: addDays(todayISO(), 3), hour: 21 });

  async function drawNotice() {
    const today = todayISO();
    const [subs, svs, sent] = await Promise.all([
      sb.from("push_subscriptions").select("member_id"),
      sb.from("services").select("service_date, ministry_id, label, ministries(name), assignments(member_id)").gte("service_date", today).lte("service_date", addDays(today, 56)).order("service_date"),
      sb.from("notifications").select("*").eq("kind", "notice").order("created_at", { ascending: false }).limit(10),
    ]);
    const people = S.members.filter((m) => m.is_active).sort(byPos);
    const subSet = new Set((subs.data || []).map((x) => x.member_id));
    const dates = [];
    (svs.data || []).forEach((s) => {
      let d = dates.find((x) => x.date === s.service_date);
      if (!d) dates.push(d = { date: s.service_date, names: [], ids: new Set() });
      d.names.push(s.ministry_id ? s.ministries?.name : `${WK.name}`);
      (s.assignments || []).forEach((a) => a.member_id && d.ids.add(a.member_id));
    });
    if (NV.target === "date" && !dates.some((d) => d.date === NV.date)) NV.date = dates[0]?.date || null;
    const reads = sent.data?.length ? (await sb.from("notification_inbox").select("notification_id, read_at").in("notification_id", sent.data.map((n) => n.id))).data || [] : [];
    const votedN = sent.data?.length ? new Set(((await sb.from("polls").select("notification_id").in("notification_id", sent.data.map((n) => n.id))).data || []).map((x) => x.notification_id)) : new Set();
    if (!NV.vote) NV.vote = newVote();
    const VT = NV.vote;
    const recipients = () => NV.target === "all" ? people : NV.target === "lead" ? people.filter((m) => m.role === "admin")
      : NV.target === "date" ? people.filter((m) => dates.find((d) => d.date === NV.date)?.ids.has(m.id)) : people.filter((m) => NV.pick.has(m.id));
    const noSub = people.filter((m) => !subSet.has(m.id));
    const T = [["all", "전체"], ["lead", "리더십"], ["date", "특정 날짜 섬김자"], ["pick", "직접 고르기"]];

    $("#nBody").innerHTML = `<div class="ncols">
      <section class="panel"><h2>공지 보내기</h2>
        <label class="field">제목 <span class="hint">알림 첫 줄에 보여요 · 60자</span><input type="text" id="nTitle" maxlength="60" value="${esc(NV.title)}" placeholder="예: 이번 주 ${ACT.j("meeting", "은")} 없어요"></label>
        <label class="field">내용 <span class="hint">500자</span><textarea id="nText" maxlength="500" style="min-height:96px" placeholder="예: ${ACT.j("practice", "은")} 그대로 11:00에 있어요">${esc(NV.body)}</textarea></label>
        <div class="field" role="group" aria-label="받는 사람">받는 사람
          <div class="chips2" id="nTarget">${T.map(([k, l]) => `<button type="button" data-t="${k}" aria-pressed="${NV.target === k}">${l}</button>`).join("")}</div>
          ${NV.target === "date" ? (dates.length ? `<div class="chips2" id="nDates">${dates.map((d) => `<button type="button" data-d="${d.date}" aria-pressed="${NV.date === d.date}">${mdw(d.date)} ${esc([...new Set(d.names)].join("·"))}</button>`).join("")}</div>`
            : `<span class="small muted x-n">앞으로 8주 안에 배치된 예배가 없어요.</span>`) : ""}
          ${NV.target === "pick" ? `<div class="pick-people" id="nPick">${people.map((m) => `<label><input type="checkbox" value="${m.id}" ${NV.pick.has(m.id) ? "checked" : ""}>${esc(m.name)} <small>${esc(POS_SHORT[m.main_position] || "")}</small></label>`).join("")}</div>` : ""}
          <span class="small x-n" id="nCount"></span></div>
        <section class="votebox ${VT.on ? "on" : ""}" id="vBox">
          <label class="checkrow" style="border:0;padding:0;background:none"><input type="checkbox" id="vOn" ${VT.on ? "checked" : ""}><span><b>투표 붙이기</b><small>받는 사람이 공지에서 바로 투표해요. 결과는 마감 뒤에 모두에게 공개돼요</small></span></label>
          ${VT.on ? `<div class="vopts" id="vOpts">${VT.options.map((o, i) => `<div class="vopt"><span class="vnum">${i + 1}</span><input type="text" class="input" data-vo="${i}" maxlength="40" value="${esc(o)}" placeholder="선택지 ${i + 1}" aria-label="선택지 ${i + 1}">
              ${VT.options.length > 2 ? `<button type="button" class="lu-x" data-vrm="${i}" aria-label="선택지 ${i + 1} 빼기">${XICON}</button>` : `<span></span>`}</div>`).join("")}
              ${VT.options.length < 10 ? `<button type="button" class="btn btn-ghost btn-sm x-ss" id="vAdd">+ 선택지 추가</button>` : ""}</div>
            <div class="row x2-4"><label class="pillchk"><input type="checkbox" id="vMulti" ${VT.multi ? "checked" : ""}> 여러 개 고르기</label>
              <label class="pillchk"><input type="checkbox" id="vAnon" ${VT.anonymous ? "checked" : ""}> 익명</label></div>
            <div class="row" style="gap:8px;font-size:13px;font-weight:600">마감
              <input type="date" class="input" id="vDate" value="${VT.date}" min="${todayISO()}" style="width:170px;min-height:42px">
              <select class="select" id="vHour" style="width:120px;min-height:42px">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === VT.hour ? "selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></div>
            <span class="small muted">마감 전까지는 각자 바꿀 수 있어요. ${VT.anonymous ? "익명이라 누가 무엇을 골랐는지는 리더십도 못 봐요 (참여 여부만 보여요)." : "결과에 누가 무엇을 골랐는지도 보여요."}</span>` : ""}
        </section>
        <div class="x-col x-g6"><span class="small muted x-b">휴대폰에 이렇게 보여요</span>
          <div class="phone-pv"><img src="assets/icon-192.png" alt=""><span><small>${esc(BRAND.name)} · 지금</small><b id="pvT"></b><span class="pb" id="pvB"></span></span></div></div>
        <button type="button" class="btn btn-primary btn-block" id="nSend">${VT.on ? "투표 공지 보내기" : "공지 보내기"}</button>
      </section>
      <div class="x-col x-g16">
        <section class="panel"><h2>알림 받는 사람 <small>${people.length - noSub.length} / ${people.length}명</small></h2>
          <div class="reach"><i style="width:${people.length ? Math.round((people.length - noSub.length) / people.length * 100) : 0}%"></i></div>
          ${noSub.length ? `<p class="small" style="margin:0;line-height:1.6"><b>아직 안 켠 ${noSub.length}명</b> · ${noSub.map((m) => esc(m.name)).join(", ")}</p>` : `<p class="small" style="margin:0;color:var(--ok);font-weight:600">모두 알림을 켰어요</p>`}
          <p class="small muted x-m0">알림을 안 켠 사람도 앱 안 알림함에는 공지가 남아요. 기기를 여러 개 켠 사람은 모두 받아요.</p>
          <button type="button" class="btn btn-ghost btn-sm x-ss" id="nGuide">안내 문구 복사</button></section>
        <section class="panel"><h2>보낸 공지 <small>최근 10개 · 전체는 보낸 기록 탭</small></h2>
          <div class="sentlist">${(sent.data || []).map((n) => `<div><span class="h">${votedN.has(n.id) ? `<span class="ktag vtag">투표</span>` : ""}<b>${esc(n.title)}</b><span class="small muted">${fmtDateTime(n.created_at)}</span></span>
            ${n.body ? `<span class="small">${esc(n.body)}</span>` : ""}
            <span class="small muted">${esc(n.target_label || "")} · 푸시 ${n.pushed}명 · 읽음 ${reads.filter((r) => r.notification_id === n.id && r.read_at).length}명</span></div>`).join("") || `<span class="small muted">아직 보낸 공지가 없어요.</span>`}</div></section>
      </div></div>`;

    const preview = () => {
      NV.title = $("#nTitle").value; NV.body = $("#nText").value;
      const vd = voteDeadline();
      const v = { "제목": NV.title.trim() || "제목", "내용": VT.on ? [NV.body.trim(), `투표 · ${vd ? dlHour(vd) : "마감 일시"} 마감`].filter(Boolean).join("\n") : NV.body.trim(), "이름": "이은혜" };
      const st = NV.noticeSetting || NDEF.notice;
      $("#pvT").textContent = VT.on ? nfill(st[0], v).replace(/^\[공지\]/, "[투표]") : nfill(st[0], v); $("#pvB").textContent = nfill(st[1], v);
      const r = recipients(), on = r.filter((m) => subSet.has(m.id)).length;
      $("#nCount").innerHTML = `<b>${T.find((x) => x[0] === NV.target)[1]} ${r.length}명</b> · 알림 켠 ${on}명에게 푸시, 나머지는 알림함에만 남아요`;
    };
    if (!NV.noticeSetting) { const { data } = await sb.from("notify_settings").select("title, body").eq("kind", "notice").maybeSingle(); NV.noticeSetting = data ? [data.title, data.body] : NDEF.notice; }
    preview();
    $("#nTitle").addEventListener("input", preview); $("#nText").addEventListener("input", preview);
    $$("#nTarget [data-t]").forEach((b) => b.addEventListener("click", () => { NV.target = b.dataset.t; drawNotice(); }));
    $$("#nDates [data-d]").forEach((b) => b.addEventListener("click", () => { NV.date = b.dataset.d; drawNotice(); }));
    $("#nPick")?.addEventListener("change", (e) => { if (e.target.checked) NV.pick.add(e.target.value); else NV.pick.delete(e.target.value); preview(); });
    // 투표
    const keepVote = () => { $$("[data-vo]").forEach((el) => (VT.options[+el.dataset.vo] = el.value)); };
    $("#vOn").addEventListener("change", (e) => { keepVote(); VT.on = e.target.checked; drawNotice().then(() => VT.on && $("[data-vo]")?.focus()); });
    $$("[data-vo]").forEach((el) => el.addEventListener("input", () => { VT.options[+el.dataset.vo] = el.value; }));
    $$("[data-vo]").forEach((el) => el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const nx = $(`[data-vo="${+el.dataset.vo + 1}"]`); if (nx) nx.focus(); else $("#vAdd")?.click(); } }));
    $("#vAdd")?.addEventListener("click", () => { keepVote(); VT.options.push(""); drawNotice().then(() => $(`[data-vo="${VT.options.length - 1}"]`)?.focus()); });
    $$("[data-vrm]").forEach((b) => b.addEventListener("click", () => { keepVote(); VT.options.splice(+b.dataset.vrm, 1); drawNotice(); }));
    $("#vMulti")?.addEventListener("change", (e) => { VT.multi = e.target.checked; });
    $("#vAnon")?.addEventListener("change", (e) => { keepVote(); VT.anonymous = e.target.checked; drawNotice(); });
    $("#vDate")?.addEventListener("change", (e) => { VT.date = e.target.value; preview(); });
    $("#vHour")?.addEventListener("change", (e) => { VT.hour = +e.target.value; preview(); });
    $("#nGuide").addEventListener("click", async () => {
      const msg = `[찬양팀] 앱으로 쓰고 알림 받기\n응답 요청 · 배치표 · 공지를 휴대폰 알림으로 받을 수 있어요.\n\n① 아래 링크를 사파리(아이폰) 또는 크롬(안드로이드)으로 열기\n   (카톡 안에서는 안 돼요: 오른쪽 아래/위 메뉴 → 다른 브라우저로 열기)\n② 공유 버튼 → '홈 화면에 추가'\n③ 홈 화면의 ○○ 아이콘으로 열고 '알림 켜기'\n\n${location.origin}/me.html#install`;
      toast((await copyText(msg)) ? "설치 안내 문구를 복사했어요" : "복사하지 못했어요");
    });
    $("#nSend").addEventListener("click", () => {
      keepVote();
      const title = NV.title.trim(), text = NV.body.trim(), r = recipients();
      if (!title) return toast(VT.on ? "제목(투표 질문)을 적어 주세요" : "제목을 적어 주세요");
      if (!r.length) return toast("받는 사람을 골라 주세요");
      const target = { type: NV.target, date: NV.date, ids: [...NV.pick] };
      let poll = null;
      if (VT.on) {
        const options = VT.options.map((x) => x.trim()).filter(Boolean), dl = voteDeadline();
        if (options.length < 2) return toast("선택지를 두 개 이상 적어 주세요");
        if (new Set(options).size !== options.length) return toast("같은 선택지가 두 번 있어요");
        if (!dl) return toast("마감 날짜를 골라 주세요");
        if (Date.parse(dl) < Date.now() + 10 * 60e3) return toast("마감은 지금부터 10분 뒤 이후로 골라 주세요");
        poll = { options, multi: VT.multi, anonymous: VT.anonymous, deadline: dl };
      }
      modal({ title: poll ? "투표 공지 보내기" : "공지 보내기", body: `<p class="x-m0"><b>${r.length}명</b>에게 보낼까요? 알림 켠 ${r.filter((m) => subSet.has(m.id)).length}명은 푸시로 바로 받아요.</p>
          <div class="phone-pv"><img src="assets/icon-192.png" alt=""><span><small>${esc(BRAND.name)} · 지금</small><b>${esc($("#pvT").textContent)}</b><span class="pb">${esc($("#pvB").textContent)}</span></span></div>
          ${poll ? `<div class="note-box small x-col x-g4"><b>투표 · ${poll.multi ? "여러 개 고르기" : "하나만 고르기"}${poll.anonymous ? " · 익명" : ""}</b>
            <span>${poll.options.map((o, i) => `${i + 1}. ${esc(o)}`).join("<br>")}</span>
            <span class="muted">${dlHour(poll.deadline)} 마감 · 결과는 마감 뒤 공개 · 보낸 뒤에는 선택지를 바꿀 수 없어요</span></div>` : ""}`,
        confirmLabel: "보내기",
        onConfirm: async (close) => {
          const res = await api("/api/notify", { kind: "notice", title, body: text, target, ...(poll ? { poll } : {}) });
          close(); NV.title = ""; NV.body = ""; NV.vote = newVote();
          toast(`${poll ? "투표 공지를" : "공지를"} 보냈어요 · 푸시 ${res.pushed}명 / 알림함 ${res.recipients}명${res.noPushReady ? " (푸시 키 설정 필요)" : ""}`, 4000);
          if (poll) { NV.tab = "votes"; return renderNotify(); }
          drawNotice();
        } });
    });
  }

  // 투표 마감: 고른 날짜 + 시각 (한국 시간) → ISO
  const voteDeadline = () => { const V2 = NV.vote; return V2?.date ? new Date(`${V2.date}T${String(V2.hour).padStart(2, "0")}:00:00+09:00`).toISOString() : null; };
  const dlHour = (iso) => { const d = new Date(iso); const k = new Date(d.getTime() + 9 * 3600e3); const h = k.getUTCHours(), mi = k.getUTCMinutes();
    return `${mdw(k.toISOString().slice(0, 10))} ${hourLabel(h)}${mi ? " " + mi + "분" : ""}`; };
  const XICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

  // ---------------------------------------------------------------- 투표 (016)
  //  리더십은 진행 중에도 결과를 봐요. 팀원에게는 마감 뒤에 공개
  async function drawVotes() {
    const { data, error } = await sb.rpc("poll_views", { p_ids: null });
    if (error) { $("#nBody").innerHTML = `<div class="empty">투표를 불러오지 못했어요. migration_015를 실행했는지 확인해 주세요.</div>`; return console.error(error); }
    const list = data || [];
    const open = list.filter((p) => !p.ended), done = list.filter((p) => p.ended);
    const card = (p) => {
      const max = Math.max(1, ...p.options.map((o) => o.count || 0));
      const pend = (p.pending || []).map((id) => S.members.find((m) => m.id === id)).filter(Boolean);
      return `<section class="panel vcard ${p.ended ? "ended" : ""}" data-vid="${p.id}">
        <div class="vhead"><span class="chip ${p.ended ? "chip-gray" : "chip-ok"}">${p.ended ? "마감" : "진행 중"}</span>
          <b>${esc(p.question)}</b>
          <span class="small muted">${p.multi ? "여러 개" : "하나만"}${p.anonymous ? " · 익명" : ""} · ${p.ended ? (p.closed_at && Date.parse(p.closed_at) < Date.parse(p.deadline) ? dlHour(p.closed_at) + " 일찍 마감" : dlHour(p.deadline) + " 마감") : dlHour(p.deadline) + " 마감 · " + dday(new Date(Date.parse(p.deadline) + 9 * 3600e3).toISOString().slice(0, 10))}</span></div>
        <div class="vstat"><b>${p.voters}</b><span>/ ${p.targets}명 참여</span>
          <span class="reach x-f1"><i style="width:${p.targets ? Math.round(100 * p.voters / p.targets) : 0}%"></i></span></div>
        <div class="vres">${p.options.map((o) => `<div class="vrow"><span class="vl">${esc(o.label)}</span>
            <span class="vbar"><i style="width:${o.count ? Math.max(4, Math.round(100 * o.count / max)) : 0}%"></i></span><b>${o.count ?? 0}</b>
            ${!p.anonymous && o.names?.length ? `<span class="vn small muted">${o.names.map(esc).join(", ")}</span>` : ""}</div>`).join("")}</div>
        ${!p.ended ? `<p class="small muted x-m0">팀원에게는 마감 뒤에 결과가 보여요.${p.anonymous ? " 익명 투표라 리더십도 누가 무엇을 골랐는지는 못 봐요." : ""}</p>` : ""}
        ${pend.length ? `<div class="small" style="line-height:1.6"><b>${p.ended ? "참여 안 한" : "아직 안 한"} ${pend.length}명</b> · ${pend.map((m) => esc(m.name)).join(", ")}</div>` : p.targets ? `<span class="small x2-48">모두 참여했어요</span>` : ""}
        ${!p.ended ? `<div class="row x-je">
          ${pend.length ? `<button type="button" class="btn btn-soft btn-sm" data-vnudge="${p.id}">독촉 보내기</button>` : ""}
          <button type="button" class="btn btn-ghost btn-sm" data-vclose="${p.id}">지금 마감하기</button></div>` : ""}
      </section>`;
    };
    $("#nBody").innerHTML = `<p class="lead x-m0">공지 보내기에서 '투표 붙이기'로 만들어요. 최근 60일 · 진행 중 ${open.length}개${done.length ? ` · 마감 ${done.length}개` : ""}</p>
      ${list.length ? `<div class="vgrid">${open.map(card).join("")}${done.map(card).join("")}</div>` : `<div class="empty">아직 만든 투표가 없어요.<br><button type="button" class="btn btn-soft btn-sm x2-54" id="vNew">투표 공지 만들기</button></div>`}`;
    $("#vNew")?.addEventListener("click", () => { NV.tab = "send"; NV.vote = { ...newVote(), on: true }; renderNotify(); });
    $$("[data-vclose]").forEach((b) => b.addEventListener("click", () => {
      const p = list.find((x) => x.id === +b.dataset.vclose);
      modal({ title: "투표 지금 마감하기", body: `<p class="x-m0">'${esc(p.question)}' 투표를 지금 마감할까요? ${p.voters}/${p.targets}명 참여했어요. 마감하면 팀원에게 결과가 공개되고, 다시 열 수 없어요.</p>`,
        confirmLabel: "마감", danger: true,
        onConfirm: async (close) => { const { error: e } = await sb.rpc("close_poll", { p_poll: p.id }); if (e) throw new Error(e.message); close(); toast("투표를 마감했어요. 결과가 공개됐어요"); drawVotes(); } });
    }));
    $$("[data-vnudge]").forEach((b) => b.addEventListener("click", () => {
      const p = list.find((x) => x.id === +b.dataset.vnudge);
      const pend = (p.pending || []).map((id) => S.members.find((m) => m.id === id)).filter(Boolean);
      const what = `'${p.question}' 투표`;
      openSend({ title: "투표 독촉 보내기", ctx: `votenudge:${p.id}`, label: `${what} 독촉`, url: `/me.html#alerts/${p.notification_id}`,
        groups: [{ id: "vote", label: "아직 안 한 사람", people: pend }],
        push: () => ({ title: `${what}에 아직 참여하지 않았어요`, body: `${dlHour(p.deadline)} 마감이에요. 한 번만 눌러 주세요!` }),
        text: (sel, names) => `[찬양팀] ${namesNim(names)}\n${what}에 아직 참여하지 않았어요. ${dlHour(p.deadline)} 마감이에요!\n\n${location.origin}/me.html#alerts/${p.notification_id}`,
        after: () => drawVotes() });
    }));
  }
  async function commImpact(key, off) {
    const pray = key === "comm.pray", other = pray ? "comm.pledge" : "comm.pray", otherOn = PRODUCTS.on(other);
    const name = COMM_TEXT[key].name;
    if (!off) return [{ title: `${name}을 다시 쓸까요?`, lines: [
      pray ? "팀원 '나눔' 탭에 기도제목이, 홈에 '이번 주 기도제목'이 다시 보여요" : "정식 팀원의 '나눔' › 내 다짐과 홈 '내 다짐' 카드가 다시 보여요",
      pray ? "나눔 관리 › 기도와 기도 알림 3가지가 다시 켜져요 (알림마다 켜고 끈 설정은 그대로)" : "나눔 관리 › 다짐과 멤버 화면의 '다짐 · 면담'이 다시 보여요",
      "숨겨 두었던 것은 그대로 다시 보여요"] }];
    const L = [];
    if (pray) {
      const [wk, all] = await Promise.all([
        headCount(sb.from("prayers").select("id", { count: "exact", head: true }).eq("week_of", lastSaturday(todayISO())).is("hidden_at", null)),
        headCount(sb.from("prayers").select("id", { count: "exact", head: true })),
      ]);
      if (all) L.push(`지금까지 올라온 기도제목 <b>${all}개</b>${wk ? `(이번 주 ${wk}개)` : ""}가 숨겨져요`);
      L.push(otherOn ? "팀원 '나눔' 탭에는 <b>내 다짐만</b> 남아요. 수습 · 예배MC · 교역자는 나눔 탭이 빠져요" : "팀원 '나눔' 탭이 빠져요");
      L.push("팀원 홈의 '이번 주 기도제목'이 빠져요");
      L.push(`알림 ${["prayer_new", "prayer_remind", "prayer_urgent"].map((k) => `'${NOTIFY_NAME[k]}'`).join(" · ")}이 안 가요`);
      L.push(otherOn ? "나눔 관리에는 다짐만 남아요" : "관리 화면의 '나눔 관리' 메뉴가 빠져요");
    } else {
      const [cur, talks] = await Promise.all([
        headCount(sb.from("pledges").select("id", { count: "exact", head: true }).is("ended_at", null)),
        headCount(sb.from("pledge_talks").select("id", { count: "exact", head: true })),
      ]);
      if (cur || talks) L.push([cur ? `지금 다짐 <b>${cur}개</b>` : "", talks ? `면담 기록 <b>${talks}개</b>` : ""].filter(Boolean).join(" · ") + "가 숨겨져요");
      L.push(otherOn ? "팀원 '나눔' 탭에는 <b>기도제목만</b> 남아요" : "팀원 '나눔' 탭이 빠져요");
      L.push("팀원 홈의 '내 다짐' 카드가 빠져요");
      L.push(otherOn ? "나눔 관리에는 기도만 남고, 멤버 화면의 '다짐 · 면담'이 빠져요" : "관리 화면의 '나눔 관리' 메뉴와 멤버 화면의 '다짐 · 면담'이 빠져요");
    }
    L.push("지우지 않아서 다시 켜면 그대로 보여요");
    return [{ title: `${name}을 끌까요?`, lines: L }];
  }

  // 다른 파일이 쓰는 것
  // ================================================================ 바탕에 등록 (소통)
  //  4.2.13 스위치 글 (틀은 바탕 AD.sw)
  const COMM_TEXT = {
    "comm.pray": { id: "prayOnCard", name: "기도제목", desc: "팀원이 나눔 탭에 기도제목을 올리고 함께 기도해요. 알림 '기도제목 올라옴' · '주중 함께 기도' · '급한 기도'가 같이 가요." },
    "comm.pledge": { id: "plgOnCard", name: "다짐", desc: "정식 팀원이 나눔 › 내 다짐에 내가 먼저 지킬 섬김의 모습을 적고, 리더십은 멤버 화면에 면담 기록을 남겨요. 알림은 없어요." },
  };
  AD.menu("comm", "sharing", "나눔 관리", { at: 20, sub: () => (PRODUCTS.on("comm.pray") && PRODUCTS.on("comm.pledge") ? "기도제목 · 나눔" : PRODUCTS.on("comm.pray") ? "기도제목" : "다짐 · 면담") });   // 4.2.13
  AD.page("sharing", renderSharing);
  AD.keep("SH", SH, ["tab", "range", "state", "by"]);
  AD.notifyTab("send", "공지 보내기", () => drawNotice(), { at: 10, product: "comm" });   // 4.2.2 공지 · 투표는 소통
  AD.notifyTab("votes", "투표", () => drawVotes(), { at: 20, product: "comm" });
  AD.setCat({ key: "comm", name: "소통", at: 60, product: "comm" });
  AD.sw("comm.pray", { cat: "comm", at: 10, ...COMM_TEXT["comm.pray"], impact: (off) => commImpact("comm.pray", off) });
  AD.sw("comm.pledge", { cat: "comm", at: 20, ...COMM_TEXT["comm.pledge"], list: "다짐 · 면담 기록", impact: (off) => commImpact("comm.pledge", off) });
  // 4.2.10 멤버 상세 맨 아래 '다짐 · 면담' (정식 팀원만)
  AD.memberPanel({ on: (m) => PRODUCTS.on("comm.pledge") && m.status === "active", html: () => `<div id="plBox"></div>`, draw: (m) => drawPledgeBox(m) });
  // 4.6.2 업무 도우미 · 둘러보기 (글은 help/tasks.json)
  AD.task({ id: "task.notice", product: "comm" });
  AD.tour("notify", [
    { sel: "#content .page-head", text: "공지 · 알림이에요. 팀원에게 앱 알림(푸시)으로 보내요." },
    { sel: "#content [role=tablist], #content .segbar, #content .tabs", text: "공지 · 투표 · 알림 기록을 여기서 바꿔요." },
    { sel: "#content textarea, #content .input", text: "내용을 쓰고 받을 사람을 골라 보내요. 투표를 붙일 수도 있어요." },
  ]);
})();
