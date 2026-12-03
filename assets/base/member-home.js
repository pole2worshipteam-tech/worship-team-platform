// =====================================================================
//  바탕 · 팀원 홈 틀 (4.3.4 me.js에서 뗌) — 이번 주 머리 · 할 일 · 제품 칸 · 수습생 홈
//  member-alerts 다음, 제품 파일보다 먼저 불러와요
//  칸은 제품이 붙여요: ME.homeCard({ slot: "top" | "mid" | "end", at, html: async (ctx) => 칸, after: (ctx) => 그린 뒤 })
//   · top = 내 다짐(소통) · mid = 이번 주 섬김 · 다음 섬김(팀 운영) · end = 이번 주 기도제목(소통)
//   · 할 일 = ME.homeTodo(async () => [할 일], at) — 섬김 응답(팀 운영) 10 · 투표(소통) 50
//   · 수습생 홈 = ME.traineeHome(사람) + ME.traineeCard 칸들
// =====================================================================
(function () {
  const ME = /** @type {MEBox} */ (window.ME = window.ME || /** @type {any} */ ({}));
  const { homeAfter, homeCards, moreTodos, traineeCards } = ME;

  // v34.1: 홈 = 이번 주 머리 · 할 일 · 제품 칸 (PLAN-034 · 목업 '구조안 · 팀원 홈')
  async function renderMemberHome() {
    const today = todayISO();
    const v = $("#view-home");
    if (!v.innerHTML.trim()) v.innerHTML = UI.skel(3, 3);
    const sat = upcomingSaturday();
    const ctx = { today, sat };   // 제품 칸이 같이 쓰는 값 (한 번 그릴 때마다 새로)
    const [todos, top, mid, end] = await Promise.all([moreTodos(), homeCards("top", ctx), homeCards("mid", ctx), homeCards("end", ctx)]);
    // 이번 주 = 다가오는 토요일 다음 날(주일)까지
    const weekEnd = addDays(sat, 1);
    const sunLeft = Math.round((Date.parse(weekEnd) - Date.parse(today)) / 864e5);
    const head = `<div class="u-hd"><h1>이번 주</h1><p>${fmtDate(today, { month: "long", day: "numeric", weekday: "short" })}${sunLeft > 0 ? ` · ${WK.name}까지 ${sunLeft}일` : sunLeft === 0 ? ` · 오늘 ${WK.name}` : ""}</p></div>`;
    const todoCard = `<section class="u-card" id="todoCard">${todoInner(todos)}</section>`;
    v.innerHTML = `<div class="u-stag x-col x-g14">${head}${top}${todos.length ? todoCard : ""}${mid}${end}</div>`;
    homeAfter(ctx);
  }

  // 할 일 (제품이 등록한 것 — 섬김 응답 · 연습 시간 = 팀 운영, 투표 = 소통)
  function todoInner(todos) {
    return `<div class="u-ch"><h2 class="u-ct">할 일</h2><span class="u-cd">마감 전에 해 주세요</span><span class="u-ca"><span class="u-badge">${todos.length}</span></span></div>
      <div class="u-ig">${todos.map((t) => `<div class="u-itm"><span class="u-im">${t.kind === "vote" ? UI.ICON.vote : UI.ICON.todo}</span><span class="u-ic"><span class="u-it">${esc(t.title)}</span><span class="u-id">${t.sub}</span></span>
        <a class="u-b u-s u-sm" href="${t.href}" ${t.key ? `onclick="ME.respondKey='${t.key}'"` : ""}>${t.btn}</a></div>`).join("")}</div>`;
  }
  async function refreshTodos() {
    const el = $("#todoCard"); if (!el && !$("#view-home .u-hd")) return;   // 멤버 홈이 아니면 (수습생 홈) 안 붙여요
    const todos = await moreTodos();
    if (el) { if (todos.length) el.innerHTML = todoInner(todos); else el.remove(); }
    else if (todos.length) $("#view-home .u-hd")?.insertAdjacentHTML("afterend", `<section class="u-card" id="todoCard">${todoInner(todos)}</section>`);
  }

  // ================================================================ 바탕에 등록 (홈)
  ME.drawHome = async () => {
    if (ME.me.status === "trainee" && ME.traineeHome) {
      await ME.traineeHome();   // 4.3.3 수습생 홈은 사람 제품 (products/people/member.js)
      $("#view-home").insertAdjacentHTML("beforeend", await traineeCards());   // 4.3.2 투표 · 기도제목(소통) · 팀모임(팀 운영) 순서로 등록한 칸
    } else await renderMemberHome();
  };
  ME.on("home", () => refreshTodos());
})();
