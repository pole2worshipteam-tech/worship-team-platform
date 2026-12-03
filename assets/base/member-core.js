// =====================================================================
//  4.3.1 바탕 · 팀원 화면 — 공용 상자 ME · 하단 탭 등록(ME.tab) · 화면 등록(ME.view) · 바로 가기 주소(ME.alias) · 뒤로가기 · 기억할 칸(ME.keep)
//  불러오는 순서: member-core → member-alerts → me.js(제품 코드) → member-start   (예전 me.html 안 스크립트)
// =====================================================================
(function () {
  const ME = /** @type {MEBox} */ (window.ME = window.ME || /** @type {any} */ ({}));

  // 4.3.1 팀원 화면 공용 상자 ME — 나(ME.me) · 로그인(ME.ctx) · 내 지원서(ME.app) · 추가 포지션(ME.extras) · 설정(ME.ST)은 member-start.js가 채워요
  ME.ctx = undefined; ME.me = undefined; ME.app = undefined; ME.extras = []; ME.ST = undefined;
  // 바탕 알림: ME.on("tabs", fn) 하단 탭을 그린 뒤 · ME.on("home", fn) 홈을 다시 볼 때
  const HOOKS = {};
  const on = (ev, fn) => { (HOOKS[ev] ||= []).push(fn); };
  const emit = (ev, ...a) => { for (const f of HOOKS[ev] || []) f(...a); };
  // 새로고침해도 기억할 칸: ME.keep("칸 이름", …) — ME[칸 이름]을 이 브라우저 탭 안에서 기억해요 (member-start.js)
  const KEEP = [];
  const keep = (...ks) => { KEEP.push(...ks); };
  // 4.3.2 홈에 제품이 붙이는 것: ME.homeCard({ at, slot: "top" | "mid" | "end", html: async (ctx) => 칸, after: (ctx) => 그린 뒤 }) · ME.homeTodo(async () => [할 일], at) · ME.traineeCard({ at, html: async () => 칸 })
  //  4.3.4 mid 칸 · after · ctx(한 번 그릴 때 같이 쓰는 값 — 팀 운영 두 칸이 데이터를 한 번만 읽어요) · 할 일 순서(at, 섬김 응답 10 → 투표 50) — 틀은 base/member-home.js
  const HOME_CARDS = [], HOME_TODOS = [], TRAINEE_CARDS = [];
  const byAt = (a, b) => a.at - b.at;
  const homeCard = (o) => { HOME_CARDS.push({ at: 50, ...o }); };
  const homeTodo = (f, at = 50) => { HOME_TODOS.push({ f, at }); };
  const traineeCard = (o) => { TRAINEE_CARDS.push({ at: 50, ...o }); };
  const homeCards = async (slot, ctx = {}) => (await Promise.all(HOME_CARDS.filter((c) => c.slot === slot).sort(byAt).map((c) => Promise.resolve().then(() => c.html(ctx)).catch(() => "")))).join("");
  const homeAfter = (ctx = {}) => HOME_CARDS.forEach((c) => { try { c.after?.(ctx); } catch (e) { console.error(e); } });
  const moreTodos = async () => (await Promise.all(HOME_TODOS.slice().sort(byAt).map((t) => t.f().catch(() => [])))).flat();
  const traineeCards = async () => { let h = ""; for (const c of TRAINEE_CARDS.slice().sort(byAt)) h += await c.html(); return h; };
  const fmtISO = (ts) => new Date(ts).toLocaleDateString("sv-SE", { timeZone: BRAND.tz });   // 시각 → 그 날짜(팀 시간대)
  // 021: 예배MC · 교역자 — 리더십 권한으로 보기만 (섬김 응답 없음)
  const OBS = { mc: "예배MC", pastor: "교역자" };
  const isObs = () => !!OBS[ME.me?.status];

  // ---------- 탭 ----------
  //  4.3.1 하단 탭은 등록해요: ME.tab(id, 이름, 아이콘, { at, show: () => 보일지, to: () => 누르면 갈 화면 })
  //   v34.1: 홈 · 찬양 · 섬김(배치표 | 섬김 응답) · 나눔 — '내 정보'는 위쪽 프로필 단추로 (#info 그대로). 4.2.2 꺼진 제품 탭은 빼요 (홈은 바탕)
  const TABS = [];
  const tab = (id, label, icon, o = {}) => { TABS.push({ id, label, icon, at: 50, ...o }); };
  tab("home", "홈", "home", { at: 10 });
  function renderTabbar() {
    const tabs = TABS.slice().sort((a, b) => a.at - b.at).filter((t) => PRODUCTS.member(t.id) && (!t.show || t.show()));
    $("#tabbar").innerHTML = tabs.map((t) =>
      `<button type="button" data-tab="${t.id}">${ICON[t.icon]}${t.label}</button>`).join("");
    window.UI?.ind($("#tabbar"));   // v34.1: 선택 표시(알약)가 움직여요
    $("#tabbar").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const t = TABS.find((x) => x.id === b.dataset.tab);
      go(t?.to ? t.to() : b.dataset.tab);
    });
    emit("tabs");
  }
  const tabOf = (v) => VIEW[v]?.tab || v;

  // ---------- 014: 뒤로가기 ----------
  //  메인 화면끼리 옮겨 다닐 때는 기록을 쌓지 않음: 기록은 늘 [홈] 또는 [홈, 지금 화면] 두 칸
  //  → 어느 화면에서든 뒤로가기 = 홈, 홈에서 뒤로가기 = 앱 종료
  //  4.3.1 화면은 등록해요: ME.view(이름, { tab: 불 켤 탭, allow: () => 내가 볼 수 있는지, skel: (화면) => 처음 뼈대를 보일지, sync: (지금 화면) => 늘(위쪽 탭 줄 등), show: () => 그 화면을 그리기 })
  //   바탕 화면(홈 · 내 정보 · 알림 · 설치 안내)은 바탕에서, 제품 화면은 제품 코드가. 꺼진 제품 화면(PRODUCTS.member)은 홈으로
  const VIEWS = [], VIEW = {};
  const view = (name, o = {}) => { VIEWS.push(name); VIEW[name] = { name, ...o }; };
  const curView = () => { const h = location.hash.slice(1); return VIEWS.includes(h) ? h : "home"; };
  // ---------- 015: 알림으로 바로 가기 (#respond/min:… · #lineup/2026-11-01 · #practice/… · #alerts/12 · #pray/3)
  //  주소 뒤쪽(항목)은 한 번만 쓰고, 기록에는 화면 이름만 남김 → 뒤로가기 규칙(014)은 그대로
  ME.deep = null;
  //  화면이 아닌 바로 가기 주소: ME.alias(이름, { base: 기록에 남길 화면, resolve: () => 처리 }) — 예: 연습 확정 알림 #practice/…
  const ALIAS = {};
  const alias = (name, o) => { ALIAS[name] = o; };
  const isDeep = (v) => VIEWS.includes(v) || !!ALIAS[v];
  function takeDeep() {
    const [v, ...rest] = location.hash.slice(1).split("/");
    if (!rest.length || !isDeep(v)) return null;
    return { v, arg: decodeURIComponent(rest.join("/")) };
  }
  const deepBase = (d) => ALIAS[d.v]?.base || d.v;
  const hit = (el, block = "center") => { if (!el) return; el.scrollIntoView({ block }); el.classList.remove("deep-hit"); void el.offsetWidth; el.classList.add("deep-hit"); };
  const deepNote = (v, text) => v.insertAdjacentHTML("afterbegin", `<div class="notice ok deep-note">${text}</div>`);
  function go(v) {
    if (!VIEWS.includes(v)) v = "home";
    const cur = curView();
    if (v === cur) return showView();
    if (v === "home") {
      if (history.state?.lv === 1) return history.back();   // hashchange → showView
      history.replaceState({ lv: 0 }, "", "#home"); return showView();
    }
    if (cur === "home") history.pushState({ lv: 1 }, "", "#" + v);
    else history.replaceState({ lv: 1 }, "", "#" + v);
    showView();
  }
  // 처음 열 때(알림을 눌러 바로 응답 화면으로 온 경우 등) 홈을 아래에 깔아 둠 — 4.3.1 화면을 다 등록한 뒤(member-start.js)
  function bootNav() {
    ME.deep = takeDeep();
    if (!(history.state && "lv" in history.state)) {
      const first = ME.deep ? deepBase(ME.deep) : curView();
      history.replaceState({ lv: 0 }, "", "#home");
      if (first !== "home") history.pushState({ lv: 1 }, "", "#" + first);
    } else if (ME.deep) history.replaceState({ lv: deepBase(ME.deep) === "home" ? 0 : 1 }, "", "#" + deepBase(ME.deep));
  }
  // 화면 안 링크(#respond, #install, 종 …)도 같은 규칙으로
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const [v, ...rest] = a.getAttribute("href").slice(1).split("/");
    if (rest.length && isDeep(v)) ME.deep = { v, arg: decodeURIComponent(rest.join("/")) };
    go(v);
  });
  function showView() {
    if (!ME.me) return;   // 아직 불러오는 중이면 init이 끝난 뒤 다시 호출됨
    const allowed = VIEWS.filter((k) => PRODUCTS.member(k) && (!VIEW[k].allow || VIEW[k].allow()));   // 4.2.2 꺼진 제품 화면 · 수습 · 예배MC · 4.2.13 나눔 스위치
    const h = location.hash.slice(1);
    const v = allowed.includes(h) ? h : "home";
    const al = ME.deep && ALIAS[ME.deep.v]; if (al?.resolve) return void al.resolve();
    VIEWS.forEach((k) => $(`#view-${k}`).classList.toggle("hidden", v !== k));
    $$("#tabbar button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tabOf(v)));
    for (const k of VIEWS) {
      const x = VIEW[k];
      // v34.1: 처음 여는 화면은 뼈대부터 (불러오는 동안)
      if (k === v && x.skel) { const vw = $(`#view-${v}`); if (x.skel(vw) && window.UI) vw.innerHTML = UI.skel(2, 3); }
      x.sync?.(v);
      if (k === v) x.show?.();
    }
    window.scrollTo(0, 0);
    stickTabs();
  }
  // 바탕 화면 (홈 · 내 정보 · 알림 · 설치 안내 — 그리는 코드는 member-alerts.js · 홈 카드는 아직 me.js)
  view("home", { sync: (v) => { if (v === "home" && ME.deep?.v === "home") ME.deep = null; }, show: () => emit("home") });
  view("info", { sync: (v) => $("#meBtn")?.classList.toggle("on", v === "info"), show: () => ME.renderDevCard($("#devCard")) });
  view("alerts", { skel: (vw) => !vw.innerHTML.trim(), sync: (v) => $("#bell").classList.toggle("on", v === "alerts"), show: () => ME.renderAlerts() });
  view("install", { show: () => ME.renderInstall() });
  // 031: 위쪽 탭 줄 — 아래 여백 · 스크롤해서 붙으면 옅은 그림자 · 기록의 두 번째 탭 줄은 그 바로 아래에
  function stickTabs() {
    const nav = $$(".m-subnav").find((n) => !n.classList.contains("hidden"));
    const h = nav ? (parseFloat(getComputedStyle(nav).top) || 51) + nav.offsetHeight : $(".topbar")?.offsetHeight || 51;
    document.documentElement.style.setProperty("--stick-top", h + "px");
    document.body.classList.toggle("m-scrolled", window.scrollY > 2);
  }
  window.addEventListener("scroll", () => document.body.classList.toggle("m-scrolled", window.scrollY > 2), { passive: true });
  window.addEventListener("resize", stickTabs);
  window.addEventListener("hashchange", () => {
    const d = takeDeep();   // 앱이 열려 있을 때 알림을 누른 경우
    if (d) { ME.deep = d; history.replaceState({ lv: deepBase(d) === "home" ? 0 : 1 }, "", "#" + deepBase(d)); }
    showView();
  });

  // 다른 파일이 쓰는 것
  // 4.3.4.1 ME.live(화면들, 표들) — base/live.js
  const live = (views, tables) => window.LIVE?.watch(views, tables);
  Object.assign(ME, { live, on, emit, keep, KEEP, homeCard, homeTodo, traineeCard, homeCards, homeAfter, moreTodos, traineeCards, fmtISO, tab, view, alias, ALIAS, bootNav, OBS, isObs, renderTabbar, VIEWS, hit, deepNote, go, showView });
})();
