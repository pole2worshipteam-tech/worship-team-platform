// =====================================================================
//  4.3.1 바탕 · 관리 화면 시작 — 보던 탭 기억(AD.keep으로 등록한 칸) · 로그인 · 처음 그리기 · emit("start")
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { S, UI_FIELDS, emit, loadAll, lv, route } = AD;


  // ---------------------------------------------------------------- 새로고침해도 보던 탭 유지 (014)
  //  기억할 칸은 AD.keep으로 등록해요(admin-core.js). 이 브라우저 탭 안에서만(sessionStorage)
  //   4.3.1부터 이름으로 저장해서 예전(순서로 저장한) 값은 한 번 무시돼요
  const UI_KEY = BRAND.key("admin.ui2");
  function restoreUI() {
    try {
      const u = JSON.parse(sessionStorage.getItem(UI_KEY) || "{}");
      Object.entries(UI_FIELDS).forEach(([n, [o, ks]]) => ks.forEach((k) => { if (u[n] && u[n][k] != null) o[k] = u[n][k]; }));
    } catch {}
  }
  const saveUI = () => { try { sessionStorage.setItem(UI_KEY, JSON.stringify(Object.fromEntries(Object.entries(UI_FIELDS).map(([n, [o, ks]]) => [n, Object.fromEntries(ks.map((k) => [k, o[k] ?? null]))])))); } catch {} };
  window.addEventListener("pagehide", saveUI);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveUI(); });

  // ---------------------------------------------------------------- 시작
  (async function init() {
    const ctx = await requireMember({ admin: true });
    if (!ctx) return;
    S.me = ctx.me;
    $("#whoName").textContent = `${S.me.name}님`;
    $$("#adAvt, #adAvtM").forEach((a) => { a.textContent = (S.me.name || "?").slice(0, 1); });
    await loadAll();
    window.__allPositions = await loadPositions();
    if (!(history.state && "lv" in history.state)) {   // 대시보드를 맨 아래에 깔아 둠
      const first = location.hash && location.hash !== "#" ? location.hash : "#dashboard";
      history.replaceState({ lv: 0 }, "", "#dashboard");
      if (first !== "#dashboard") history.pushState({ lv: first.includes("/") ? 2 : 1 }, "", first);
    } else if (history.state.modal) history.replaceState({ lv: lv() }, "");   // 창이 열린 채 새로고침한 경우
    restoreUI();
    route();
    window.NEWS?.check(S.me);   // v37.1: 새 버전이면 '새로 바뀐 것' 한 번
    emit("start");   // 4.3.1 제품 코드가 시작한 뒤 할 일 (새 지원서 실시간 알림 등)
    // 4.3.4.1 다른 사람이 고친 데이터 알림 — 새로 불러오기 = 표를 다시 읽고 지금 화면만 다시 그려요
    window.LIVE?.start({ me: () => S.me?.id, view: () => { const v = (location.hash.slice(1) || "dashboard").split("/")[0]; return PRODUCTS.admin(v) ? v : "dashboard"; },   // 꺼진 제품 주소는 대시보드
      refresh: async () => { await loadAll(); route(); }, name: async (id) => AD.memberName(id) || "" });
  })();
})();
