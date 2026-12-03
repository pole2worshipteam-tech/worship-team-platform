// =====================================================================
//  4.3.1 바탕 · 팀원 화면 시작 — 로그인 · 하단 탭 · 홈(ME.drawHome) · 처음 주소 읽기(bootNav) · 보던 탭 기억
// =====================================================================
(function () {
  const ME = (window.ME = window.ME || {});
  const { KEEP, OBS, appBanner, bootNav, isObs, refreshBell, renderInfo, renderTabbar, showView } = ME;


  (async function init() {
    ME.ctx = await requireMember();
    if (!ME.ctx) return;
    ME.me = ME.ctx.me;
    await loadPositions();
    ME.ST = await loadSettings();
    $("#whoName").textContent = `${ME.me.name}님`;
    $("#infoName").textContent = `${ME.me.name}님`;
    $("#whoBadge").innerHTML = ME.me.status === "trainee" ? `<span class="chip chip-violet">수습</span>`
      : isObs() ? `<span class="chip chip-violet">${OBS[ME.me.status]}</span>${ME.me.role === "admin" ? `<a href="admin.html" class="switch-btn">관리자 화면</a>` : ""}`
      : ME.me.role === "admin" ? `<a href="admin.html" class="switch-btn">관리자 화면</a>` : "";

    const [a, x] = await Promise.all([
      sb.from("applications").select("*").eq("user_id", ME.me.id).maybeSingle(),
      sb.from("member_extra_positions").select("position_code").eq("member_id", ME.me.id),
    ]);
    ME.app = a.data; ME.extras = x.data || [];

    PWA.register();
    renderTabbar();
    renderInfo();
    refreshBell();
    await ME.drawHome?.();   // 4.3.1 홈 카드는 아직 me.js (제품을 옮길 때 나눠요)
    await appBanner();
    showView();
    window.NEWS?.check(ME.me);   // v37.1: 새 버전이면 '새로 바뀐 것' 한 번
    // 4.3.4.1 다른 사람이 고친 데이터 알림 — 새로 불러오기 = 지금 화면만 다시 그려요 (이름은 팀원 명단에서)
    let roster = null;
    window.LIVE?.start({ me: () => ME.me?.id, view: () => { const v = location.hash.slice(1).split("/")[0] || "home"; return document.querySelector(`#view-${v}:not(.hidden)`) ? v : "home"; },   /* 열 수 없는 화면 주소는 홈 */ refresh: async () => showView(),
      name: async (id) => { if (!roster) { const { data } = await sb.rpc("team_roster"); roster = data || []; } return roster.find((m) => m.id === id)?.name || ""; } });
  })();
  bootNav();   // 처음 열 때 홈을 아래에 깔고 바로 가기 주소를 읽어요 (화면을 다 등록한 뒤)

  // ---------- 014: 새로고침해도 보던 탭 유지 (이 브라우저 탭 안에서만) ----------
  const UI_KEY = BRAND.key("me.ui");
  try {
    const u = JSON.parse(sessionStorage.getItem(UI_KEY) || "{}");
    for (const k of KEEP) if (u[k]) ME[k] = u[k];
  } catch {}
  const saveUI = () => { try { sessionStorage.setItem(UI_KEY, JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, ME[k]])))); } catch {} };
  window.addEventListener("pagehide", saveUI);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveUI(); });
})();
