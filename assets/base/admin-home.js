// =====================================================================
//  4.3.1 바탕 · 대시보드 틀 — 제품 코드가 AD.dash로 데이터 · 할 일 · '이번 주 예배' 칸 · 상자를 등록해요
// =====================================================================
(function () {
  const AD = (window.AD = window.AD || {});
  const { S, setNavSub } = AD;

  // ================================================================ 대시보드 (2×2)
  //  4.3.1 바탕은 틀만 그려요: 머리 · '이번 주 예배' 상자 · 상자 칸(할 일 · 팀 구성은 바탕). 나머지는 제품 코드가 등록해요
  //   AD.dash({ at, product, on, load: async (d) => d에 데이터 넣기(함께 돌아요), todo: (d, item) => { todos: [], done: [] },
  //             step: (d, stp) => '이번 주 예배' 칸 html, box: (d) => 상자 html, team: (d) => 팀 구성 상자 아래쪽 html, trainee: (d, m) => 수습 줄 오른쪽 html, bind: (d, root) })
  //   d = { today, thisSat, lastSat, suns, sun, services(그 주 예배들), svc(이번 주 예배), POS }
  //   꺼진 제품(product · on)의 것은 통째로 빠져요 (켜진 제품이 각자 카드를 냄)
  const DASH = [];
  const dash = (o) => { DASH.push({ at: 50, ...o }); };
  const live = () => DASH.filter((x) => (!x.product || PRODUCTS.on(x.product)) && (!x.on || x.on())).sort((a, b) => a.at - b.at);
  const item = (tone, text, sub, href, attrs = "") => `<a href="${href}" ${attrs}><i class="ic ${tone}"></i><span>${text}</span><small>${sub || ""}</small><span class="go">›</span></a>`;
  const stp = (label, [b, sm, tone, href, attrs]) => `<a class="stp ${tone}" href="${href}" ${attrs}><span>${label}</span><b>${esc(b)}</b><small>${esc(sm)}</small></a>`;
  async function renderDashboard() {
    const today = todayISO(), L = live();
    const thisSat = upcomingSaturday(today), lastSat = lastSaturday(today);
    const suns = [...new Set([addDays(lastSat, 1), addDays(thisSat, 1), addDays(thisSat, 8)])].filter((s) => s >= today);
    const d = { today, thisSat, lastSat, suns, sun: addDays(thisSat, 1), POS: window.__allPositions || [] };
    // 그 주 예배(정기 예배) — 배치 · 콘티 · 출석이 같이 봐요
    const [sv] = await Promise.all([
      sb.from("services").select("*, assignments(*)").is("ministry_id", null).in("service_date", [...new Set([...suns, addDays(lastSat, 1)])]),
      ...L.filter((x) => x.load).map((x) => x.load(d)),
    ]);
    d.services = sv.data || [];
    d.svc = d.services.find((x) => x.service_date === d.sun);
    for (const x of L) if (x.load2) await x.load2(d);   // 예배를 읽은 뒤에 읽는 것 (콘티 · 양육 등급)

    // ---------- 할 일: 남은 것만, 완료는 숨김 ----------
    const todos = [], done = [];
    for (const x of L) if (x.todo) { const r = x.todo(d, item) || {}; todos.push(...(r.todos || [])); done.push(...(r.done || [])); }
    const todoN = todos.join("").split('class="ic').length - 1;

    // ---------- v34.3 이번 주 예배 (배치표 · 콘티 · 연습 · 출석) + 메뉴 상태 한 줄 ----------
    const steps = L.filter((x) => x.step).map((x) => x.step(d, stp)).join("");
    const week = !steps ? "" : `<section class="box wk-box" aria-label="이번 주 예배"><h2>이번 주 예배 · ${fmtDate(d.sun, { month: "long", day: "numeric" })} ${WK.name} ${PRODUCTS.on("worship") ? `<a href="#conti">콘티 ›</a>` : ""}</h2>
        <div class="steps">${steps}</div></section>`;
    setNavSub("dashboard", todoN ? `이번 주 할 일 ${todoN}` : "남은 일 없음");

    // ---------- 팀 구성 ----------
    const act = S.members.filter((m) => m.is_active && m.status === "active");
    const trainees = S.members.filter((m) => m.is_active && m.status === "trainee");
    const dormant = S.members.filter((m) => !m.is_active).length;
    const POS = d.POS;
    const boxes = L.filter((x) => x.box).map((x) => [x.at, x.box(d)]);
    const todoBox = `
        <section class="box" aria-label="이번 주 할 일"><h2>이번 주 할 일</h2>
          <div class="head-num"><b style="color:${todoN ? "var(--warn)" : "var(--ok)"}">${todoN}</b><span class="muted">${todoN ? "건 남음" : "남은 일 없음"}${done.length ? ` · 완료 ${done.length}건 숨김` : ""}</span>
            ${done.length ? `<button type="button" class="btn btn-ghost btn-sm x-mla" id="showDone">완료 보기</button>` : ""}</div>
          <div class="todo2">${todos.join("") || `<span class="small muted">이번 주 할 일을 모두 마쳤어요</span>`}</div>
          <div class="done-line hidden" id="doneLine">${done.map((x) => `<span>${esc(x)}</span>`).join("")}</div>
        </section>`;
    const teamBox = `
        <section class="box" aria-label="팀 구성"><h2>팀 구성 <a href="#members">멤버</a></h2>
          <div class="head-num"><b>${act.length}</b><span class="muted">정식 · 수습 ${trainees.length} · 휴면 ${dormant}${S.guests.length ? ` · 객원 ${S.guests.length}` : ""}</span></div>
          <div class="mini-bars">${POS.map((p) => {
            const n = act.filter((m) => m.main_position === p.code).length;
            const multi = S.extras.filter((e) => e.position_code === p.code && act.some((m) => m.id === e.member_id)).length;
            return `<div title="${esc(p.name)} 주 포지션 ${n}명${multi ? ` · 멀티 ${multi}명` : ""}"><b>${n}${multi ? `<span class="small muted x-b">+${multi}</span>` : ""}</b>${POS_SHORT[p.code] || esc(p.name)}</div>`;
          }).join("")}</div>
          <span class="small muted">숫자 = 주 포지션 인원 · +는 멀티 포지션</span>
          ${L.filter((x) => x.team).map((x) => x.team(d)).join("")}
          ${trainees.length ? `<div class="plist">${trainees.map((m) => {
            return `<div><a class="x-plain" href="#member/${m.id}"><b>${esc(m.name)}</b> <span class="muted small">${esc(positionName(m.main_position))}</span></a>
              ${L.filter((x) => x.trainee).map((x) => x.trainee(d, m)).join("")}</div>`;
          }).join("")}</div>` : ""}
        </section>`;
    // 상자 순서: 할 일(10) · 제품 상자(at) · 팀 구성(40)
    const grid = [[10, todoBox], ...boxes, [40, teamBox]].sort((a, b) => a[0] - b[0]).map((x) => x[1]).join("");
    $("#content").innerHTML = `
      <div class="page-head"><h1 class="page-title">대시보드</h1><span class="small muted">${fmtDate(today, { month: "long", day: "numeric", weekday: "long" })}</span></div>
      ${week}
      <div class="grid22">${grid}
      </div>`;

    const c = $("#content");
    $("#showDone")?.addEventListener("click", (e) => { $("#doneLine").classList.toggle("hidden"); e.target.textContent = $("#doneLine").classList.contains("hidden") ? "완료 보기" : "완료 숨기기"; });
    for (const x of L) x.bind?.(d, c);
  }

  AD.dash = dash;
  AD.page("dashboard", renderDashboard);
})();
