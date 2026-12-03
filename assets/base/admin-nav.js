// =====================================================================
//  4.3.1 바탕 · 관리 화면 메뉴 틀 — 영역 · 메뉴 등록(AD.menu) · 주소 → 화면 등록(AD.page) · 뒤로가기 · 창(modal · impactConfirm)
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { S, loadAll } = AD;


  // ---------------------------------------------------------------- 리더십 메뉴 B안 (v34.3)
  //  계층: ① 영역(레일 · 휴대폰 하단 탭) ② 메뉴(메뉴 칸 · 휴대폰 위 세그먼트) ③ 화면 탭(밑줄) ④ 필터(둥근 칩)
  //  PC: 레일 + 메뉴 칸. 접으면 위에 '영역 › 메뉴' 위치 표시와 펼치기 단추, 레일에 마우스를 올리면 그 영역 메뉴가 옆에 떠요. 접힘은 이 기기에 기억(localStorage).
  //  휴대폰(≤760): 하단 영역 탭 + 위 세그먼트. 설정 · 내 계정은 위쪽 아이콘.
  //  메뉴마다 상태 한 줄(NAV.sub): 처음엔 S에서 셈한 기본값, 대시보드가 이번 주 데이터를 보면 바꿔 끼워요(setNavSub).
  const AD_ICON = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    serve: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    worship: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    comm: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  };
  const adSvg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${AD_ICON[k]}</svg>`;
  // 4.3.1 영역은 바탕이 정해 두고, 메뉴는 등록해요 — 바탕 메뉴(대시보드 · 멤버 · 알림 · 설정)는 여기서, 제품 메뉴는 제품 코드가 AD.menu로
  //  AD.menu(영역, 주소, 이름, { at: 영역 안 순서, sub: () => 상태 한 줄, todo: () => 할 일 수(메뉴 옆 숫자 · 영역 점) })
  const AREA_DEF = [
    { key: "home", label: "홈" }, { key: "serve", label: "섬김" }, { key: "worship", label: "찬양" },
    { key: "people", label: "사람" }, { key: "comm", label: "소통" }, { key: "settings", label: "설정", rail: false },
  ];
  const MENUS = [], MENU = {};
  function menu(area, key, label, o = {}) {
    const m = { area, key, label, at: o.at ?? 50, sub: o.sub || (() => ""), todo: o.todo || null };
    MENUS.push(m); MENU[key] = m;
  }
  menu("home", "dashboard", "대시보드", { sub: () => "이번 주 할 일" });
  menu("people", "members", "멤버", { at: 10, sub: () => {
    const act = S.members.filter((m) => m.is_active && m.status === "active").length, tr = S.members.filter((m) => m.is_active && m.status === "trainee").length;
    return `${act}명${tr ? ` · 수습 ${tr}` : ""}${S.guests?.length ? ` · 객원 ${S.guests.length}` : ""}`;
  } });
  menu("comm", "notify", "공지·알림", { at: 10, sub: () => (PRODUCTS.on("comm") ? "공지 · 투표 · 알림" : "알림 설정 · 보낸 기록") });
  menu("settings", "settings", "설정");
  const AREAS = [];
  const areasAll = () => AREA_DEF.map((a) => ({ ...a, menus: MENUS.filter((m) => m.area === a.key).sort((x, y) => x.at - y.at).map((m) => [m.key, m.label]) }));
  // 4.2.2 꺼진 제품의 메뉴를 빼요 (메뉴가 다 빠진 영역은 레일 · 하단 탭에서도). 소통을 끄면 '공지·알림'은 '알림'만
  //  4.2.8 섬김 스위치는 DB(team_settings.features)라서 설정을 읽은 뒤(loadAll) · 바꾼 뒤 다시 걸러요. 섬김을 끄면 영역 이름 '모임'
  function filterAreas() {
    const was = JSON.stringify(AREAS);
    AREAS.splice(0, AREAS.length, ...areasAll());
    AREAS.forEach((a) => { a.menus = a.menus.filter((m) => PRODUCTS.admin(m[0])); });
    for (let i = AREAS.length - 1; i >= 0; i--) if (!AREAS[i].menus.length) AREAS.splice(i, 1);
    if (!PRODUCTS.on("comm")) AREAS.forEach((a) => a.menus.forEach((m) => { if (m[0] === "notify") m[1] = "알림"; }));
    if (!PRODUCTS.on("ops.serve")) { const a = AREAS.find((x) => x.key === "serve"); if (a) a.label = "모임"; }
    if (was !== "[]" && was !== JSON.stringify(AREAS) && $("#adTab")) $("#adTab").innerHTML = "";   // 바뀌었으면 하단 영역 탭을 다음 adDraw에서 새로
  }
  filterAreas();
  const NAV_SHUT = BRAND.key("adShut"), NAV_LAST = BRAND.key("adLast");
  const NAV = { key: "dashboard", shut: false, sub: {}, last: {}, flyT: null, fly: null };
  try {
    const v = localStorage.getItem(NAV_SHUT);
    NAV.shut = v == null ? window.innerWidth < 1024 : v === "1";   // 처음엔 태블릿(1024 미만)에서 접어 둬요
    NAV.last = JSON.parse(localStorage.getItem(NAV_LAST) || "{}") || {};
  } catch {}
  const areaOf = (key) => AREAS.find((a) => a.menus.some((m) => m[0] === key)) || AREAS[0];
  const menuLabel = (key) => { for (const a of AREAS) { const m = a.menus.find((x) => x[0] === key); if (m) return m[1]; } return ""; };
  const hasTodo = (a) => a.menus.some((m) => MENU[m[0]]?.todo);
  const defaultSubs = () => Object.fromEntries(MENUS.map((m) => [m.key, m.sub()]));
  function setNavSub(key, text) { NAV.sub[key] = text; const el = $(`#adItems a[data-nav="${key}"] small`); if (el) el.textContent = text; }
  window.setNavSub = setNavSub;
  const itemHTML = (m, cls = "ad-pi") => `<a href="#${m[0]}" data-nav="${m[0]}" class="${cls}${NAV.key === m[0] ? " on" : ""}"><span>${m[1]}${MENU[m[0]]?.todo ? ` <span class="badge-count hidden" data-todo="${m[0]}"></span>` : ""}</span><small>${esc(NAV.sub[m[0]] || "")}</small></a>`;
  function adDraw() {
    const a = areaOf(NAV.key), subs = defaultSubs();
    Object.keys(subs).forEach((k) => { if (NAV.sub[k] == null || NAV.sub[k] === "") NAV.sub[k] = subs[k]; });
    const rails = AREAS.filter((x) => x.rail !== false);
    $("#adRailAreas").innerHTML = rails.map((x) => `<button type="button" class="ad-rb${x === a ? " on" : ""}" data-area="${x.key}" aria-label="${x.label}" ${x === a ? 'aria-current="true"' : ""}><i>${adSvg(x.key)}</i>${x.label}${hasTodo(x) ? `<em class="ad-dot hidden" data-todo-area="${x.key}" aria-hidden="true"></em>` : ""}</button>`).join("");
    $("#adRail [data-area=settings]").classList.toggle("on", a.key === "settings");
    $("#adAreaTitle").textContent = a.label; $("#adMtopTitle").textContent = a.label;
    $("#adItems").innerHTML = a.menus.map((m) => itemHTML(m)).join("");
    $("#adCrumbArea").textContent = a.label; $("#adCrumbPage").textContent = menuLabel(NAV.key);
    // 휴대폰: 하단 영역 탭(한 번만 그리고 .on만 바꿔요 · 선택 칸이 움직이도록) + 위 세그먼트
    if (!$("#adTab .ad-tabin")) {
      $("#adTab").innerHTML = `<div class="ad-tabin">${rails.map((x) => `<button type="button" class="ad-tb" data-area="${x.key}">${adSvg(x.key)}${x.label}${hasTodo(x) ? `<em class="ad-dot hidden" data-todo-area="${x.key}" aria-hidden="true"></em>` : ""}</button>`).join("")}</div>`;
      if (window.UI?.ind) UI.ind($("#adTab .ad-tabin"));
    }
    $$("#adTab .ad-tb").forEach((b) => b.classList.toggle("on", b.dataset.area === a.key));
    const seg = $("#adSeg"); seg.hidden = a.menus.length < 2;
    if (seg.dataset.segArea !== a.key) { seg.dataset.segArea = a.key; seg.innerHTML = a.menus.length < 2 ? "" : `<div class="segbar ad-segbar" role="tablist">${a.menus.map((m) => `<button type="button" role="tab" data-nav-m="${m[0]}">${m[1]}</button>`).join("")}</div>`; }
    $$("#adSeg [data-nav-m]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.navM === NAV.key)));
    adShut(NAV.shut, false);
    updateTodoCount();
  }
  function adShut(on, remember = true) {
    NAV.shut = !!on;
    $("#adPw").classList.toggle("shut", NAV.shut);
    $("#adStrip").hidden = !NAV.shut;
    document.body.classList.toggle("ad-shut", NAV.shut);
    if (remember) { try { localStorage.setItem(NAV_SHUT, NAV.shut ? "1" : "0"); } catch {} }
    if (!NAV.shut) adFly(null);
  }
  function adFly(areaKey, anchor) {
    clearTimeout(NAV.flyT); NAV.fly = areaKey;
    const f = $("#adFly");
    if (!areaKey) { f.hidden = true; f.innerHTML = ""; $("#adMe").setAttribute("aria-expanded", "false"); return; }
    if (areaKey === "me") {
      f.innerHTML = `<b>${esc(S.me?.name || "")}</b><a href="me.html" class="ad-fi">팀원 화면으로<small>내 섬김 · 찬양 · 나눔</small></a><button type="button" class="ad-fi" data-logout>로그아웃</button>`;
      $("#adMe").setAttribute("aria-expanded", "true");
    } else {
      const a = AREAS.find((x) => x.key === areaKey);
      f.innerHTML = `<b>${a.label}</b>${a.menus.map((m) => itemHTML(m, "ad-fi")).join("")}`;
    }
    if (areaKey === "me") { f.style.top = "auto"; f.style.bottom = "12px"; }   // 레일 맨 아래 단추: 아래에 맞춰요
    else { const top = anchor ? anchor.offsetTop : 0; f.style.bottom = "auto"; f.style.top = `${Math.max(8, Math.min(top, $("#adRail").clientHeight - 200))}px`; }
    f.hidden = false;
  }
  function adGoArea(key) {
    const a = AREAS.find((x) => x.key === key); if (!a) return;
    const cur = areaOf(NAV.key); if (cur.menus.length > 1) NAV.last[cur.key] = NAV.key;
    try { localStorage.setItem(NAV_LAST, JSON.stringify(NAV.last)); } catch {}
    const to = a.menus.some((m) => m[0] === NAV.last[key]) ? NAV.last[key] : a.menus[0][0];
    nav(to);
  }
  function navSync(key) {
    NAV.key = key; adDraw();
  }
  document.addEventListener("click", (e) => {
    const area = e.target.closest("[data-area]");
    // v35: 접힌 메뉴 + 마우스가 없는 기기(태블릿): 메뉴가 둘 이상인 영역은 처음 누르면 메뉴를 띄우고, 한 번 더 누르면 그 영역으로
    if (area && NAV.shut && area.closest("#adRail") && !matchMedia("(hover: hover)").matches) {
      const a = AREAS.find((x) => x.key === area.dataset.area);
      if (a && a.menus.length > 1 && NAV.fly !== a.key) return adFly(a.key, area);
    }
    if (area) { adFly(null); return adGoArea(area.dataset.area); }
    const sm = e.target.closest("[data-nav-m]"); if (sm) return nav(sm.dataset.navM);
    if (e.target.closest("#adShut")) return adShut(true);
    if (e.target.closest("#adOpen")) return adShut(false);
    if (e.target.closest("#adMe")) { return NAV.fly === "me" ? adFly(null) : adFly("me", $("#adMe")); }
    if (e.target.closest("#adMeM")) {
      return UI.sheet({ title: S.me?.name || "내 계정", html: `<div class="ad-mesheet"><a href="me.html" class="u-b u-o">팀원 화면으로</a><button type="button" class="u-b u-gh" data-logout>로그아웃</button></div>` });
    }
    if (e.target.closest("[data-logout]")) return logout();
    if (e.target.closest("#adFly a")) return adFly(null);
    if (!e.target.closest("#adFly, #adRail")) adFly(null);
  });
  // 접힌 상태: 레일에 마우스를 올리면 영역 메뉴가 옆에 떠요 (160ms 뒤 사라짐)
  document.addEventListener("mouseover", (e) => {
    if (!NAV.shut || !matchMedia("(hover: hover)").matches) return;
    const rb = e.target.closest("#adRail .ad-rb[data-area]"); if (!rb || rb.dataset.area === "settings") return;
    adFly(rb.dataset.area, rb);
  });
  document.addEventListener("mouseout", (e) => {
    if (!NAV.fly || NAV.fly === "me") return;
    const to = e.relatedTarget; if (to && to.closest && to.closest("#adRail")) return;
    clearTimeout(NAV.flyT); NAV.flyT = setTimeout(() => adFly(null), 160);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && NAV.fly) adFly(null); });

  // ---------------------------------------------------------------- 라우팅
  //  4.3.1 주소 → 화면은 등록해요: AD.page(주소, 그리는 함수, { nav: 불 켤 메뉴, id: 주소 뒤 id가 있어야 열림 · 함수에 (id, sub)를 줌, arg: (id, sub)를 그대로 줌, main: 메뉴 칸 단계(뒤로가기 = 대시보드) })
  const ROUTES = {};
  const page = (view, fn, o = {}) => { ROUTES[view] = { fn, ...o }; };
  let routed = null;
  function route() {
    routed = location.hash;
    const h = location.hash.slice(1) || "dashboard";
    let [view, id, sub] = h.split("/");
    if (!PRODUCTS.admin(view)) view = "dashboard";   // 4.2.2 꺼진 제품 주소 → 대시보드
    const r = ROUTES[view];
    navSync(r?.nav || (menuLabel(view) ? view : "dashboard"));
    // v34.3: 화면을 바꿀 때 뼈대 로딩을 먼저 보여요 (바로 그리는 화면은 곧바로 덮어써요)
    if (window.UI?.skel) $("#content").innerHTML = `${menuLabel(view) ? `<div class="page-head"><h1 class="page-title">${menuLabel(view)}</h1></div>` : ""}${UI.skel(2, 3)}`;
    if (r && r.id && id) return r.fn(id, sub);
    if (r && !r.id) return r.arg ? r.fn(id, sub) : r.fn();
    return ROUTES.dashboard.fn();
  }
  // ---------------------------------------------------------------- 뒤로가기 (014)
  //  기록: [대시보드] → 메뉴 한 칸 → 상세(멤버·사역·지원자) …
  //  메뉴끼리 옮길 때는 메뉴 칸을 바꿔 끼워서, 어느 메뉴에서든 뒤로가기 = 대시보드, 대시보드에서 뒤로가기 = 종료
  //  창(모달)이 열려 있으면 뒤로가기는 창만 닫음
  //  메뉴 칸 단계 = 등록한 메뉴 전부 + main을 준 주소(섬김 응답). 4.2.7 안내 문구 · 백업 · 변경 기록은 설정 안 상세
  const isMain = (h) => !!MENU[h] || !!ROUTES[h]?.main;
  const lv = () => history.state?.lv ?? 0;
  let curClose = null;
  let pendingNav = null, modalPushed = false, popWait = null, popDone = null;
  const closeModal = () => curClose?.();   // 4.3.1 열린 창 닫기 (제품 코드에서)
  const modalGone = () => popWait || Promise.resolve();   // 창을 닫은 뒤 뒤로가기 기록까지 걷어 낼 때까지
  const routeTop = () => { route(); window.scrollTo(0, 0); };
  function nav(hash) {
    hash = String(hash).replace(/^#/, "") || "dashboard";
    if (popWait) return void popWait.then(() => nav(hash));   // 창 닫기(뒤로) 처리 뒤에
    if ("#" + hash === location.hash) return routeTop();
    if (hash === "dashboard") {
      if (lv() > 0) return void history.go(-lv());
      history.replaceState({ lv: 0 }, "", "#dashboard"); return routeTop();
    }
    if (isMain(hash)) {
      if (lv() === 0) history.pushState({ lv: 1 }, "", "#" + hash);
      else if (lv() === 1) history.replaceState({ lv: 1 }, "", "#" + hash);
      else { pendingNav = hash; return void history.go(-(lv() - 1)); }   // 상세에서 다른 메뉴로: 메뉴 칸까지 돌아가서 바꿔 끼움
      return routeTop();
    }
    history.pushState({ lv: lv() + 1 }, "", "#" + hash);
    routeTop();
  }
  window.nav = nav;
  window.addEventListener("popstate", () => {
    if (popDone) { const f = popDone; popDone = null; popWait = null; return f(); }   // 우리가 닫은 창의 기록
    if (modalPushed && $("#modalRoot").innerHTML) { modalPushed = false; $("#modalRoot").innerHTML = ""; return; }   // 뒤로가기로 창 닫기
    if (pendingNav) { const h = pendingNav; pendingNav = null; history.replaceState({ lv: 1 }, "", "#" + h); }
    if (location.hash !== routed) routeTop();
  });
  window.addEventListener("hashchange", () => {   // 주소창에 직접 쓴 경우: 기록 단계를 붙여 둠
    if (!(history.state && "lv" in history.state)) history.replaceState({ lv: location.hash.includes("/") ? 2 : ["", "#", "#dashboard"].includes(location.hash) ? 0 : 1 }, "");
    if (location.hash !== routed) routeTop();
  });
  // 화면 안 링크(#…)도 같은 규칙으로
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    nav(a.getAttribute("href"));
  });
  // 이미 보고 있는 메뉴를 다시 누르면 새로 불러오기
  document.addEventListener("click", async (e) => {
    const a = e.target.closest("#adItems a, #adFly a[data-nav]");
    if (a && a.getAttribute("href") === location.hash) { e.preventDefault(); adFly(null); await loadAll(); route(); }
  });

  // 메뉴 옆 할 일 수 · 영역 점 (4.3.1: 메뉴를 등록할 때 todo를 준 메뉴만)
  function updateTodoCount() {
    const byArea = {};
    for (const m of MENUS.filter((x) => x.todo)) {
      const n = PRODUCTS.admin(m.key) ? m.todo() : 0;   // 4.2.2
      byArea[m.area] = (byArea[m.area] || 0) + n;
      const t = $(`[data-todo="${m.key}"]`); if (t) { t.textContent = n; t.classList.toggle("hidden", !n); }
      NAV.sub[m.key] = m.sub(); const el = $(`#adItems a[data-nav="${m.key}"] small`); if (el) el.textContent = NAV.sub[m.key];
    }
    $$("#adRail .ad-dot, #adTab .ad-dot").forEach((d) => d.classList.toggle("hidden", !byArea[d.dataset.todoArea]));
  }

  // ---------------------------------------------------------------- 모달
  function modal({ step, title, body, confirmLabel, onConfirm, onInput, cancelLabel = "취소", danger = false, wide = false }) {
    const root = $("#modalRoot");
    root.innerHTML = `<div class="modal-back"><div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="mTitle">
      ${step ? `<span class="step">${esc(step)}</span>` : ""}
      <h3 id="mTitle">${esc(title)}</h3>
      <div class="x-col x-g14" id="mBody">${body}</div>
      <div class="actions"><button type="button" class="btn btn-ghost" id="mCancel">${cancelLabel}</button>
        ${confirmLabel ? `<button type="button" class="btn ${danger ? "btn-bad" : "btn-primary"}" id="mOk">${esc(confirmLabel)}</button>` : ""}</div>
    </div></div>`;
    if (!modalPushed) { history.pushState({ ...(history.state || {}), modal: true }, ""); modalPushed = true; }
    const back = root.firstElementChild;
    const close = () => {
      // v34.1: 닫힐 때 모션 (그사이 새 창이 열리면 그 창은 그대로)
      if (window.UI && back) UI.leave(back, () => { if (root.firstElementChild === back) root.innerHTML = ""; }); else root.innerHTML = "";
      if (modalPushed) {   // 창이 쌓아 둔 기록을 걷어 냄 (뒤로가기 한 번 = 이전 화면)
        modalPushed = false;
        popWait = new Promise((ok) => (popDone = ok));
        history.back();
      }
    };
    curClose = close;
    $("#mCancel").onclick = close;
    $(".modal-back").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) close(); });
    document.onkeydown = (e) => { if (e.key === "Escape") close(); };
    if (onInput) { $("#mBody").addEventListener("input", onInput); $("#mBody").addEventListener("click", onInput); onInput(); }
    if (onConfirm) $("#mOk").onclick = async () => {
      $("#mOk").disabled = true;
      try { await onConfirm(close); } catch (err) { toast(err.message || "처리하지 못했습니다", 4000); }
      if ($("#mOk")) $("#mOk").disabled = false;
    };
    ($("#modalRoot input, #modalRoot select, #modalRoot textarea") || $("#mOk") || $("#mCancel"))?.focus();
    return { close };
  }

  // v42.1 바꾸기 전 영향 미리 보기 — 달라지는 게 없으면 바로 go(), 있으면 확인 창 [취소] [바꾸기]
  //  blocks = IMPACT.acts · IMPACT.occs 결과 ({ title, lines }) · v42.2 모듈 끄기에서도 써요
  function impactConfirm(blocks, go, { title = "바꾸기 전에 확인해 주세요", confirmLabel = "바꾸기", danger = false } = {}) {
    if (!blocks.length) return go();
    const one = blocks.length === 1;
    modal({ title: one ? blocks[0].title : title, confirmLabel, danger,
      body: IMPACT.html(one ? [{ title: "", lines: blocks[0].lines }] : blocks).replace('<b class="small"></b>', ""),
      onConfirm: async (close) => { close(); await go(); } });
  }

  // 다른 파일이 쓰는 것
  Object.assign(AD, { menu, page, route, filterAreas, setNavSub, adDraw, lv, nav, updateTodoCount, modal, impactConfirm, closeModal, modalGone });
})();
