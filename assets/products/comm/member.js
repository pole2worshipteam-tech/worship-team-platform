// =====================================================================
//  소통 · 팀원 화면 (4.3.2 assets/products/comm/) — 나눔 탭(기도제목 · 내 다짐) · 공지 투표 · 홈의 다짐 · 기도제목 · 투표 칸
//  me.js 다음에 불러와요. 맨 아래 '바탕에 등록' 묶음이 탭 · 화면 · 알림함 투표 · 홈 칸을 바탕에 알려요
// =====================================================================
(function () {
  const ME = (window.ME = window.ME || {});
  const { deepNote, fmtISO, go, hit, isObs, showView } = ME;


  // ---------- 016: 투표 (공지에 붙은 투표) ----------
  const dlHour = (iso) => { const k = new Date(Date.parse(iso) + 9 * 3600e3), h = k.getUTCHours(), mi = k.getUTCMinutes();
    return `${mdw(k.toISOString().slice(0, 10))} ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${mi ? " " + mi + "분" : ""}`; };
  const voteState = {};   // id → poll_view
  async function voteBanners() {
    if (!PRODUCTS.on("comm")) return "";   // 4.2.2 투표는 소통
    const { data, error } = await sb.rpc("poll_views", { p_ids: null });
    if (error) return "";
    (data || []).forEach((p) => (voteState[p.id] = p));
    const todo = (data || []).filter((p) => !p.ended && p.eligible && !p.my.length).sort((a, b) => a.deadline.localeCompare(b.deadline));
    return `<div class="x2-6" id="voteBanners">${todo.map((p) => `<a class="notice-link vote-link" href="#alerts/${p.notification_id}">
        <span class="x2-60"><span class="small" style="font-weight:600;color:var(--violet)">투표에 참여해 주세요</span><b>${esc(p.question)}</b><span class="muted small">${dlHour(p.deadline)} 마감${p.voters == null ? "" : ` · ${p.voters}/${p.targets}명 참여`}</span></span>
        <span class="chip chip-solid x2-62">투표</span></a>`).join("")}</div>`;
  }
  // 홈으로 돌아오면 투표 배너를 다시 (다른 화면에서 투표했을 수 있음)
  async function refreshVoteBanners() { const el = $("#voteBanners"); if (el) el.outerHTML = await voteBanners(); }
  function voteCard(p) {
    const mine = new Set(p.my);
    // 023: 결과를 리더십만 보는 투표 (토요 연습 시간 변경)
    if (p.ended && !p.show_results) {
      const my = p.options.filter((o) => mine.has(o.id)).map((o) => esc(o.label)).join(", ");
      return `<section class="vote ended" data-poll="${p.id}"><div class="vhd"><span class="ktag vtag">투표 마감</span><b>${esc(p.question)}</b></div>
        <span class="small muted">${p.closed_at && Date.parse(p.closed_at) < Date.parse(p.deadline) ? "리더가 마감했어요" : dlHour(p.deadline) + " 마감"} · 결과는 리더십이 보고 정해서 알려 드려요</span>
        <span class="small ${my ? "vsaved" : "muted"}">${my ? `내 답: ${my}` : "이 투표에는 참여하지 않았어요."}</span></section>`;
    }
    if (p.ended) {
      const max = Math.max(1, ...p.options.map((o) => o.count || 0));
      return `<section class="vote ended" data-poll="${p.id}"><div class="vhd"><span class="ktag vtag">투표 결과</span><b>${esc(p.question)}</b></div>
        <span class="small muted">${p.closed_at && Date.parse(p.closed_at) < Date.parse(p.deadline) ? "리더가 일찍 마감했어요" : dlHour(p.deadline) + " 마감"} · ${p.voters}/${p.targets}명 참여${p.anonymous ? " · 익명" : ""}</span>
        <div class="vres">${p.options.map((o) => `<div class="vrow ${mine.has(o.id) ? "mine" : ""} ${o.count === max && o.count ? "top" : ""}"><span class="vl">${esc(o.label)}${mine.has(o.id) ? ` <span class="chip chip-violet">내 선택</span>` : ""}</span>
          <span class="vbar"><i style="width:${o.count ? Math.max(4, Math.round(100 * o.count / max)) : 0}%"></i></span><b>${o.count ?? 0}</b>
          ${!p.anonymous && o.names?.length ? `<span class="vn small muted">${o.names.map(esc).join(", ")}</span>` : ""}</div>`).join("")}</div>
        ${!p.my.length ? `<span class="small muted">이 투표에는 참여하지 않았어요.</span>` : ""}</section>`;
    }
    return `<section class="vote" data-poll="${p.id}"><div class="vhd"><span class="ktag vtag">투표</span><b>${esc(p.question)}</b></div>
      <span class="small muted">${p.multi ? "여러 개 고를 수 있어요" : "하나만 골라요"}${p.anonymous ? " · 익명" : ""} · ${dlHour(p.deadline)} 마감${p.voters == null ? "" : ` · ${p.voters}/${p.targets}명 참여`}</span>
      <div class="vchoices" role="group" aria-label="${esc(p.question)}">${p.options.map((o) => `<button type="button" class="vchoice ${p.multi ? "multi" : ""}" data-opt="${o.id}" aria-pressed="${mine.has(o.id)}"><i aria-hidden="true"></i><span>${esc(o.label)}</span></button>`).join("")}</div>
      <span class="small ${p.my.length ? "vsaved" : "muted"}">${p.my.length ? "투표했어요 · 마감 전까지 바꿀 수 있어요" : "누르면 바로 저장돼요"} · ${p.hidden ? "결과는 리더십만 봐요" : "결과는 마감 뒤에 공개돼요"}</span></section>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".vote .vchoice"); if (!b || b.disabled) return;
    const box = b.closest(".vote"), id = +box.dataset.poll, p = voteState[id]; if (!p) return;
    const opt = +b.dataset.opt, cur = new Set(p.my);
    let next;
    if (p.multi) { cur.has(opt) ? cur.delete(opt) : cur.add(opt); next = [...cur]; }
    else next = cur.has(opt) && cur.size === 1 ? [] : [opt];
    box.querySelectorAll(".vchoice").forEach((x) => (x.disabled = true));
    const { data, error } = await sb.rpc("vote", { p_poll: id, p_options: next });
    if (error) {
      toast(error.message || "저장하지 못했어요", 3500);
      const r = await sb.rpc("poll_view", { p_poll: id }); if (r.data) { voteState[id] = r.data; box.outerHTML = voteCard(r.data); }
      return;
    }
    voteState[id] = data; box.outerHTML = voteCard(data);
    toast(next.length ? "투표했어요" : "투표를 취소했어요");
  });


  // ---------- 015: 기도 (이번 주 기도제목 · 기도했습니다 · 지난 기도제목) ----------
  //  기도 주간 = 토요일(팀모임)부터 다음 금요일까지. 누구나 올리고, 소그룹 나눔 리더는 여러 명을 한 번에 올려요
  let roster = null, prayForm = null, prayEditing = null, prayOpen = new Set();
  const prayWeek = (iso = todayISO()) => lastSaturday(iso);
  async function loadRoster() {
    if (!roster) { const { data } = await sb.rpc("team_roster"); roster = data || []; }
    return roster;
  }
  const nameOf = (id) => roster?.find((m) => m.id === id)?.name || "";
  async function meApi(path, payload) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "보내지 못했어요");
    return j;
  }
  async function homePrayLink() {   // 홈에 '이번 주 기도제목' 바로가기
    if (!PRODUCTS.on("comm.pray")) return "";   // 4.2.2 나눔은 소통 · 4.2.13 기도제목 스위치
    const { count } = await sb.from("prayers").select("id", { count: "exact", head: true }).eq("week_of", prayWeek()).is("hidden_at", null);
    if (!count) return "";
    return `<a class="notice-link" href="#pray"><span class="x2-2"><b>이번 주 기도제목 ${count}개</b><span class="muted small">함께 기도해요</span></span>
      <span class="chip chip-violet x2-62">기도</span></a>`;
  }
  // v36: 익명 — 팀원에게는 '익명'만 (DB가 이름을 비워서 줘요) · 내 것이면 나에게만 누구 것인지
  const pwho = (p) => p.anon ? `익명${p.mine && p.member_id ? ` <small class="pc-me">${p.member_id === ME.me.id ? "내 기도제목" : esc(nameOf(p.member_id) || "팀원")} · 나에게만 보여요</small>` : ""}` : esc(nameOf(p.member_id) || "팀원");
  // 4.3.3.7 중보기도방 공유 — 올린 사람 · 그 기도제목의 주인에게만 보여요 (리더십은 나눔 관리에서)
  const pshareHTML = (p) => `<div class="pc-meta pc-share"><span>${p.share ? "중보기도방에 공유해도 돼요" : "중보기도방에 공유하지 않아요"}</span>
      <button type="button" class="linkbtn" data-pshare="${p.id}" data-v="${p.share ? "0" : "1"}">${p.share ? "공유 안 하기" : "공유하기"}</button></div>`;
  const pcardHTML = (p, editable) => prayEditing === p.id
    ? `<article class="pcard ${p.anon ? "anon" : ""}" data-pid="${p.id}"><div class="pc-hd"><b>${pwho(p)}</b></div>
        <textarea class="input" data-pedit maxlength="500">${esc(p.body)}</textarea>
        <div class="row x-je"><button type="button" class="btn btn-ghost btn-sm" data-pcancel>취소</button><button type="button" class="btn btn-primary btn-sm" data-psave="${p.id}">저장</button></div></article>`
    : `<article class="pcard ${p.urgent ? "urgent" : ""} ${p.anon ? "anon" : ""}" data-pid="${p.id}"><div class="pc-hd"><b>${pwho(p)}</b>${p.urgent ? `<span class="chip chip-warn">급한 기도</span>` : ""}</div>
        <p class="pc-body">${esc(p.body)}</p>
        ${p.mine ? pshareHTML(p) : ""}
        <div class="pc-meta"><span>${p.author_id && p.member_id && p.author_id !== p.member_id ? (p.author_id === ME.me.id ? "내가 올림 · " : esc(nameOf(p.author_id) || "팀원") + " 올림 · ") : ""}${mdw(fmtISO(p.created_at))}</span>
          ${editable ? `<span class="row x2-52"><button type="button" class="linkbtn" data-pe="${p.id}">수정</button><button type="button" class="linkbtn" data-pd="${p.id}">지우기</button></span>` : ""}</div></article>`;

  // ---------- 4.2.10 내 다짐 — 본인과 리더십만 봐요 (migration_050). 정식 팀원만 써요(수습 · 예배MC · 교역자 빼고)
  //  새 다짐 = pledge_new() (지금 다짐은 '지난 다짐'으로) · 고치기 = 지금 다짐 내용만 · 알림 없음
  ME.praySeg = (() => { try { return sessionStorage.getItem(BRAND.key("pray")) || "pray"; } catch { return "pray"; } })();
  let pledgeForm = null;   // { mode: "new" | "edit", body }
  const canPledge = () => PRODUCTS.on("comm.pledge") && ME.me?.status === "active" && !isObs();   // 4.2.13 다짐 스위치
  // 4.2.13 나눔 탭 = 기도제목이 켜져 있거나, 다짐만 켜져 있으면 다짐을 쓰는 정식 팀원에게만
  const prayTabOn = () => PRODUCTS.on("comm.pray") || canPledge();
  const plDate = (t) => md(String(t).slice(0, 10));
  const plLock = (t = "나와 리더십만 봐요") => `<span class="pl-lock">${UI.ICON.lock}${t}</span>`;
  async function loadPledges() {
    const { data, error } = await sb.from("pledges").select("id, body, created_at, updated_at, ended_at").eq("member_id", ME.me.id).order("created_at", { ascending: false });
    return error ? null : data || [];
  }
  $("#prayNav").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pv]"); if (!b || b.dataset.pv === ME.praySeg) return;
    ME.praySeg = b.dataset.pv; pledgeForm = null; try { sessionStorage.setItem(BRAND.key("pray"), ME.praySeg); } catch {}
    showView(); window.scrollTo(0, 0);
  });
  async function renderPledge() {
    const v = $("#view-pray"); v.dataset.seg = "pledge";
    const list = await loadPledges();
    if (ME.praySeg !== "pledge" || location.hash.slice(1).split("/")[0] !== "pray") return;
    if (!list) { v.innerHTML = `<div class="empty">다짐을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</div>`; return; }
    const cur = list.find((p) => !p.ended_at), past = list.filter((p) => p.ended_at);
    if (pledgeForm?.mode === "edit" && !cur) pledgeForm = null;
    const form = !pledgeForm ? "" : `<section class="card pform" id="plForm">
        <div class="x2-2"><b class="x2-12">${pledgeForm.mode === "edit" ? "다짐 고치기" : cur ? "새 다짐 쓰기" : "다짐 쓰기"}</b>
          <span class="muted small">내가 먼저 지킬 섬김의 모습과 그 행동을 적어 주세요.</span></div>
        <textarea class="input" id="plBody" maxlength="500" rows="4" placeholder="예: 콘티가 올라오면 이틀 안에 곡을 다 듣기">${esc(pledgeForm.body)}</textarea>
        <div class="row x-sb">${plLock()}<span class="muted small" id="plCount">${pledgeForm.body.length} / 500</span></div>
        ${pledgeForm.mode === "new" && cur ? `<p class="muted small x-m0">새 다짐을 저장하면 지금 다짐은 '지난 다짐'으로 옮겨져요.</p>` : ""}
        <div class="row x-je"><button type="button" class="btn btn-ghost" id="plCancel">취소</button><button type="button" class="btn btn-primary" id="plSave">저장</button></div></section>`;
    const curCard = !cur ? (pledgeForm ? "" : `<section class="card x-col x-g10"><b class="x2-12">아직 다짐이 없어요</b>
        <span class="muted small">내가 먼저 지킬 섬김의 모습과 그 행동을 적어 두면, 리더십과 면담할 때 함께 봐요.</span>
        <button type="button" class="btn btn-primary x-ss" data-pl="new">다짐 쓰기</button>${plLock()}</section>`)
      : pledgeForm?.mode === "edit" ? "" : `<section class="card x-col x-g10" id="plCur"><div class="row x-sb"><b class="x2-12">지금 다짐</b><span class="muted small">${plDate(cur.created_at)} 씀${cur.updated_at && String(cur.updated_at).slice(0, 10) !== String(cur.created_at).slice(0, 10) ? ` · ${plDate(cur.updated_at)} 고침` : ""}</span></div>
        <p class="pl-body x-m0">${esc(cur.body)}</p>
        ${pledgeForm ? "" : `<div class="row"><button type="button" class="btn btn-ghost btn-sm" data-pl="edit">고치기</button><button type="button" class="btn btn-ghost btn-sm" data-pl="new">새 다짐 쓰기</button></div>`}
        ${plLock("나와 리더십만 봐요 · 면담 때 함께 봐요")}</section>`;
    const pastCard = !past.length ? "" : `<section class="card x-col x-g6"><div class="row x-sb"><b class="x2-12">지난 다짐</b><span class="muted small">${past.length}개</span></div>
        <div class="pl-hist">${past.map((p) => `<div><span class="muted small">${plDate(p.created_at)} ~ ${plDate(p.ended_at)}</span><span class="pl-body">${esc(p.body)}</span></div>`).join("")}</div></section>`;
    v.innerHTML = `<div class="x2-2"><h1 class="x2-1">내 다짐</h1><span class="muted small">내가 먼저 지킬 섬김의 모습 · 나와 리더십만 봐요</span></div>
      ${pledgeForm?.mode === "edit" ? form : ""}${curCard}${pledgeForm?.mode === "new" ? form : ""}${pastCard}`;
    $$("[data-pl]", v).forEach((b) => b.addEventListener("click", () => {
      pledgeForm = { mode: b.dataset.pl, body: b.dataset.pl === "edit" ? cur.body : "" };
      renderPledge().then(() => { const t = $("#plBody"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } });
    }));
    $("#plBody")?.addEventListener("input", (e) => { pledgeForm.body = e.target.value; $("#plCount").textContent = `${e.target.value.length} / 500`; });
    $("#plCancel")?.addEventListener("click", () => { pledgeForm = null; renderPledge(); });
    $("#plSave")?.addEventListener("click", async (e) => {
      const body = $("#plBody").value.trim();
      if (!body) return toast("다짐을 적어 주세요");
      if (pledgeForm.mode === "edit" && body === cur.body) { pledgeForm = null; return renderPledge(); }
      e.currentTarget.disabled = true;
      const { error } = pledgeForm.mode === "edit"
        ? await sb.from("pledges").update({ body }).eq("id", cur.id)
        : await sb.rpc("pledge_new", { p_body: body });
      if (error) { e.currentTarget.disabled = false; return toast("저장하지 못했어요. 다시 시도해 주세요", 3500); }
      toast(pledgeForm.mode === "edit" ? "다짐을 고쳤어요" : cur ? "새 다짐을 저장했어요 · 지난 다짐은 아래에 남아요" : "다짐을 저장했어요", 3500);
      pledgeForm = null; renderPledge();
    });
  }
  // 홈 '내 다짐' 카드 — 다짐이 있을 때만 (없으면 나눔 › 내 다짐에서 써요)
  async function pledgeCardHTML() {
    if (!canPledge()) return "";
    const { data } = await sb.from("pledges").select("body, created_at").eq("member_id", ME.me.id).is("ended_at", null).maybeSingle();
    if (!data) return "";
    return `<section class="u-card" id="pledgeCard"><div class="u-ch"><h2 class="u-ct">내 다짐</h2><span class="u-cd">${plDate(data.created_at)} 씀</span>
        <span class="u-ca"><button type="button" class="linkbtn" data-pl-home="edit">고치기</button></span></div>
      <div class="u-cb x-col x-g8"><p class="pl-body pl-hl x-m0">${esc(data.body)}</p>${plLock()}</div></section>`;
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-pl-home]")) return;
    ME.praySeg = "pledge"; pledgeForm = null; try { sessionStorage.setItem(BRAND.key("pray"), ME.praySeg); } catch {}
    loadPledges().then((l) => { const c = (l || []).find((p) => !p.ended_at); if (c) pledgeForm = { mode: "edit", body: c.body }; go("pray"); });
  });

  async function renderPray() {
    const v = $("#view-pray"); v.dataset.seg = "pray";
    const dp = ME.deep?.v === "pray" ? ME.deep : null; if (dp) ME.deep = null;
    const week = prayWeek(), from = addDays(week, -56);
    const [ps, st] = await Promise.all([
      sb.rpc("prayer_rows", { p_from: from }),   // v36: 익명은 누구 것인지 비워서 와요
      sb.rpc("prayer_status", { p_from: from }), loadRoster(),
    ]);
    const all = ps.data || [], S2 = st.data || { weeks: [] };
    const totalOf = (w) => S2.weeks?.find((x) => x.week_of === w)?.total || 0;
    const cur = all.filter((p) => p.week_of === week);
    const past = [...new Set(all.filter((p) => p.week_of < week).map((p) => p.week_of))].sort().reverse();
    const can = (p) => p.author_id === ME.me.id || ME.me.role === "admin";
    const next = S2.next_at && new Date(S2.next_at) > new Date() ? new Date(S2.next_at) : null;
    const people = new Set(cur.map((p) => p.member_id || `anon:${p.id}`)).size;
    v.innerHTML = `<div class="x2-2"><h1 class="x2-1">이번 주 기도제목</h1>
        <span class="muted small">${fmtDate(week, { month: "long", day: "numeric", weekday: "short" })} ${ACT.n("meeting")} 주간${cur.length ? ` · ${people}명 · ${cur.length}개` : ""}</span></div>
      ${prayForm ? prayFormHTML() : `<button type="button" class="btn btn-primary" id="pNew">+ 기도제목 올리기</button>`}
      <div class="plist2">${cur.map((p) => pcardHTML(p, can(p))).join("") || `<div class="empty">아직 이번 주 기도제목이 없어요.<br>${ACT.n("meeting")} 나눔 뒤 나눔 리더가 올려 줘요. 급한 기도제목은 누구나 올려도 돼요.</div>`}</div>
      ${cur.length ? `<section class="praybar"><span><small>이번 주 함께 기도한 횟수</small><b id="pTotal">${totalOf(week)}</b>번</span>
        <button type="button" class="btn ${next ? "btn-ghost" : "btn-primary"}" id="pPray" ${next ? "disabled" : ""}>${next ? `고마워요 · ${next.getHours()}:${String(next.getMinutes()).padStart(2, "0")}부터 다시` : "🙏 기도했습니다"}</button></section>` : ""}
      ${past.length ? `<h2 style="font-size:16px;font-weight:600;margin-top:6px">지난 기도제목</h2>
        ${past.map((w) => { const list = all.filter((p) => p.week_of === w); return `<details class="pweek" data-week="${w}" ${prayOpen.has(w) ? "open" : ""}><summary><b>${md(w)} 주간</b><span class="muted small">기도제목 ${list.length}개 · 함께 기도 ${totalOf(w)}번</span></summary>
          <div class="plist2">${list.map((p) => pcardHTML(p, can(p))).join("")}</div></details>`; }).join("")}` : ""}`;
    bindPray(v);
    if (dp) {
      const el = v.querySelector(`.pcard[data-pid="${+dp.arg}"]`);
      if (el) { el.closest("details")?.setAttribute("open", ""); hit(el); }
      else if (dp.arg) deepNote(v, "그 기도제목은 지워졌어요.");
    }
  }

  function prayFormHTML() {
    const opts = (sel) => `<option value="">이름 고르기</option>${roster.map((m) => `<option value="${m.id}" ${m.id === sel ? "selected" : ""}>${esc(m.name)}${m.status === "trainee" ? " (수습)" : ""}</option>`).join("")}`;
    return `<section class="card pform" id="pForm">
      <div class="x2-2"><b class="x2-12">기도제목 올리기</b>
        <span class="muted small">나눔 리더는 '한 명 더'로 여러 명을 한 번에 올릴 수 있어요.</span></div>
      ${prayForm.rows.map((r, i) => `<div class="prow2" data-i="${i}">
        <div class="row" style="flex-wrap:nowrap"><select class="select" data-who aria-label="누구의 기도제목">${opts(r.who)}</select>
          ${prayForm.rows.length > 1 ? `<button type="button" class="linkbtn" data-rm="${i}" aria-label="이 줄 빼기">빼기</button>` : ""}</div>
        <textarea class="input" data-body maxlength="500" placeholder="기도제목을 적어 주세요">${esc(r.body)}</textarea>
        <label class="pf-anon"><input type="checkbox" data-anon ${r.anon ? "checked" : ""}><span><b>익명으로 올리기</b><small>팀원에게는 이름 없이 보여요 · 리더십은 누구 것인지 볼 수 있어요</small></span></label>
        <div class="row x-g6"><span class="small muted">중보기도방 공유</span><div class="seg" data-share role="group" aria-label="중보기도방에 공유해도 되는지"><button type="button" data-v="1" aria-pressed="${r.share !== false}">공유해도 돼요</button><button type="button" data-v="0" aria-pressed="${r.share === false}">공유 안 해요</button></div></div></div>`).join("")}
      <button type="button" class="btn btn-ghost btn-sm x-ss" id="pAdd">+ 한 명 더</button>
      <label class="checkrow"><input type="checkbox" id="pUrgent" ${prayForm.urgent ? "checked" : ""}><span><b>급한 기도</b><small>올리면 바로 팀원 전체에게 알림이 가요</small></span></label>
      <div class="row x-je"><button type="button" class="btn btn-ghost" id="pCancel">취소</button><button type="button" class="btn btn-primary" id="pSubmit">올리기</button></div>
    </section>`;
  }

  function bindPray(v) {
    const keep = () => {   // 폼 입력값 보존
      if (!prayForm) return;
      $$(".prow2", v).forEach((row) => { const r = prayForm.rows[+row.dataset.i]; r.who = row.querySelector("[data-who]").value; r.body = row.querySelector("[data-body]").value; r.anon = !!row.querySelector("[data-anon]")?.checked; r.share = row.querySelector("[data-share] [aria-pressed=true]")?.dataset.v !== "0"; });
      prayForm.urgent = !!$("#pUrgent")?.checked;
    };
    $("#pNew")?.addEventListener("click", () => { prayForm = { rows: [{ who: ME.me.id, body: "", anon: false, share: true }], urgent: false }; renderPray().then(() => $("#pForm [data-body]")?.focus()); });
    $("#pCancel")?.addEventListener("click", () => { prayForm = null; renderPray(); });
    $("#pAdd")?.addEventListener("click", () => { keep(); prayForm.rows.push({ who: "", body: "", anon: false, share: true }); renderPray().then(() => { const b = $$("#pForm [data-body]"); b[b.length - 1]?.closest(".prow2").querySelector("[data-who]").focus(); }); });
    $$("[data-rm]", v).forEach((b) => b.addEventListener("click", () => { keep(); prayForm.rows.splice(+b.dataset.rm, 1); renderPray(); }));
    $("#pSubmit")?.addEventListener("click", async (e) => {
      keep();
      const rows = prayForm.rows.map((r) => ({ who: r.who, body: r.body.trim(), anon: !!r.anon, share: r.share !== false })).filter((r) => r.who || r.body);
      if (!rows.length) return toast("기도제목을 적어 주세요");
      if (rows.some((r) => !r.who)) return toast("이름을 골라 주세요");
      if (rows.some((r) => !r.body)) return toast("기도제목을 적어 주세요");
      e.currentTarget.disabled = true;
      const { data, error } = await sb.from("prayers").insert(rows.map((r) => ({ member_id: r.who, body: r.body, urgent: prayForm.urgent, author_id: ME.me.id, anon: r.anon, share: r.share }))).select("id");
      if (error) { e.currentTarget.disabled = false; return toast("올리지 못했어요. 다시 시도해 주세요", 3500); }
      const urgent = prayForm.urgent;
      prayForm = null;
      let msg = `기도제목 ${rows.length}개를 올렸어요`;
      if (urgent) {
        try { const r = await meApi("/api/notify", { kind: "prayer_urgent", prayer_ids: (data || []).map((x) => x.id) }); if (!r.skipped) msg += ` · ${r.recipients}명에게 알렸어요`; }
        catch (err) { msg += ` · ${err.message}`; }
      }
      toast(msg, 4000); renderPray();
    });
    $$("[data-share]", v).forEach((box) => box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
    $$("[data-pshare]", v).forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      const on = b.dataset.v === "1";
      const { error } = await sb.rpc("prayer_share", { p_id: +b.dataset.pshare, p_share: on });
      if (error) { b.disabled = false; return toast("바꾸지 못했어요. 다시 시도해 주세요"); }
      toast(on ? "중보기도방에 공유해도 된다고 표시했어요" : "중보기도방에 공유하지 않아요"); renderPray();
    }));
    $$("[data-pe]", v).forEach((b) => b.addEventListener("click", () => { prayEditing = +b.dataset.pe; renderPray().then(() => $("[data-pedit]")?.focus()); }));
    $$("[data-pcancel]", v).forEach((b) => b.addEventListener("click", () => { prayEditing = null; renderPray(); }));
    $$("[data-psave]", v).forEach((b) => b.addEventListener("click", async () => {
      const body = b.closest(".pcard").querySelector("[data-pedit]").value.trim();
      if (!body) return toast("기도제목을 적어 주세요");
      const { error } = await sb.from("prayers").update({ body }).eq("id", +b.dataset.psave);
      if (error) return toast("저장하지 못했어요");
      prayEditing = null; toast("고쳤어요"); renderPray();
    }));
    $$("[data-pd]", v).forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("이 기도제목을 지울까요?")) return;
      const { error } = await sb.from("prayers").delete().eq("id", +b.dataset.pd);
      toast(error ? "지우지 못했어요" : "지웠어요"); renderPray();
    }));
    $$("details.pweek", v).forEach((d) => d.addEventListener("toggle", () => { d.open ? prayOpen.add(d.dataset.week) : prayOpen.delete(d.dataset.week); }));
    $("#pPray")?.addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const { data, error } = await sb.rpc("pray");
      if (error) { b.disabled = false; return toast("누르지 못했어요. 다시 시도해 주세요"); }
      $("#pTotal").textContent = data.total;
      const n = new Date(data.next_at);
      b.className = "btn btn-ghost"; b.textContent = `고마워요 · ${n.getHours()}:${String(n.getMinutes()).padStart(2, "0")}부터 다시`;
      if (data.ok) { toast("함께 기도해 주셔서 고마워요"); b.closest(".praybar").classList.add("deep-hit"); }
    });
  }


  // ================================================================ 바탕에 등록 (소통)
  // 나눔 = 기도제목 | 내 다짐 (4.2.10 정식 팀원만 · #pray/pledge)
  ME.tab("pray", "나눔", "pray", { at: 40, show: () => prayTabOn() });
  ME.view("pray", { allow: () => prayTabOn(), skel: (vw) => !vw.innerHTML.trim() || vw.dataset.seg !== ME.praySeg,
    sync: (v) => {
      if (v === "pray" && ME.deep?.v === "pray" && ME.deep.arg === "pledge") { ME.deep = null; ME.praySeg = "pledge"; }
      if (!canPledge()) ME.praySeg = "pray";
      if (!PRODUCTS.on("comm.pray") && canPledge()) ME.praySeg = "pledge";   // 4.2.13 기도제목을 끄면 나눔 = 내 다짐만
      $("#prayNav").classList.toggle("hidden", v !== "pray" || !canPledge() || !PRODUCTS.on("comm.pray"));
      $$("#prayNav [data-pv]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pv === ME.praySeg)));
    },
    show: () => { if (ME.praySeg === "pledge") renderPledge(); else renderPray(); } });
  ME.alertAttach({   // 공지에 붙은 투표 — 알림함에서 그 공지 아래에 투표 칸
    load: async (all) => {
      const votes = new Map();
      if (!PRODUCTS.on("comm")) return votes;
      const nids = all.filter((x) => x.notifications.kind === "notice").map((x) => x.notification_id);
      if (nids.length) {
        const { data: ps } = await sb.from("polls").select("id, notification_id").in("notification_id", nids);
        if (ps?.length) {
          const { data: vs } = await sb.rpc("poll_views", { p_ids: ps.map((x) => x.id) });
          (vs || []).forEach((p) => { voteState[p.id] = p; votes.set(p.notification_id, p); });
        }
      }
      return votes;
    },
    tag: () => `<span class="ktag vtag">투표</span>`, card: (p) => voteCard(p) });
  // 홈: 내 다짐(위) · 이번 주 기도제목(아래) · 할 일의 투표 · 수습생 홈의 투표 · 기도제목 바로가기
  ME.homeCard({ slot: "top", at: 10, html: () => pledgeCardHTML() });   // 4.2.10
  ME.homeCard({ slot: "end", at: 10, html: async () => {
    if (!PRODUCTS.on("comm.pray")) return "";
    const pray = await sb.from("prayers").select("id", { count: "exact", head: true }).eq("week_of", prayWeek()).is("hidden_at", null);
    const prayN = pray.count || 0;
    return `<a class="u-itm u-boxed" href="#pray"><span class="u-im u-v">${UI.ICON.heart}</span><span class="u-ic"><span class="u-it">이번 주 기도제목</span><span class="u-id">${prayN ? `${prayN}개 · 함께 기도해요` : "아직 올라온 기도제목이 없어요"}</span></span>${UI.ICON.right}</a>`;
  } });
  ME.homeTodo(async () => {   // 4.2.2 투표는 소통
    const votes = PRODUCTS.on("comm") ? await sb.rpc("poll_views", { p_ids: null }).then((r) => r.data || [], () => []) : [];
    votes.forEach((p) => (voteState[p.id] = p));
    return votes.filter((p) => !p.ended && p.eligible && !p.my.length).sort((a, b) => a.deadline.localeCompare(b.deadline))
      .map((p) => ({ kind: "vote", title: p.question, sub: `${dlHour(p.deadline)} 마감${p.voters == null ? "" : ` · ${p.voters}/${p.targets}명`}`, href: `#alerts/${p.notification_id}`, btn: "투표하기" }));
  });
  ME.traineeCard({ at: 10, html: () => voteBanners() });
  ME.traineeCard({ at: 20, html: () => homePrayLink() });
  ME.on("home", () => refreshVoteBanners());
})();
