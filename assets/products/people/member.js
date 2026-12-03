// =====================================================================
//  사람 · 팀원 화면 (4.3.3 assets/products/people/) — 수습생 홈 (주차 · 이번 주 일정 · 수습 과정)
//  me.js 다음, 소통보다 먼저 불러와요. 맨 아래 '바탕에 등록'에서 ME.traineeHome으로 알려요 (홈을 그릴 때 me.js가 불러요)
// =====================================================================
(function () {
  const ME = /** @type {MEBox} */ (window.ME = window.ME || /** @type {any} */ ({}));

  // ---------- 수습생 홈 ----------
  //  4.3.3.3 주 수 · 주차 제목 · 설명 · 이번 주 일정 = 공고의 수습 설정 (my_trainee_plan — 리더 안내 · 문구는 빼고 와요)
  function renderTraineeHome(pps, P) {
    const start = ME.app?.trainee_start, N = P.weeks;
    const st = traineeState(start, pps, N), w = st.week;
    const cur = P.items[Math.min(Math.max(w, 1), N) - 1];
    const bar = (lbl) => `<div class="weekbar" aria-label="${lbl}">${P.items.map((x) => `<span class="${x.week <= w ? "on" : ""}"></span>`).join("")}</div>`;
    const firstDay = P.week_start === "practice" ? ` ${ACT.n("practice")}부터` : "부터";
    let hero;
    if (!start || w === 0) {
      hero = `<p class="eyebrow">수습 · ${esc(positionName(ME.me.main_position))}</p>
        <span class="big">수습을 곧 시작해요</span>
        <span class="sub">${start ? fmtDate(st.resume, { weekday: "short" }) + `${firstDay} 함께해요.` : "시작일은 리더가 안내해 드려요."}</span>`;
    } else if (st.paused) {
      hero = `<div class="x2-28">
          <p class="eyebrow">수습 · ${esc(positionName(ME.me.main_position))}</p><b class="small">${w}주차까지 완료</b></div>
        <span class="big">${st.nextWeek}주차가 미뤄졌어요</span>
        <span class="sub">${fmtDate(st.resume, { month: "long", day: "numeric", weekday: "short" })}${firstDay} 다시 함께해요.</span>
        ${bar(`${N}주 중 ${w}주 완료`)}`;
    } else if (w > N) {
      hero = `<p class="eyebrow">수습 · ${esc(positionName(ME.me.main_position))}</p>
        <span class="big">${N}주 과정을 마쳤어요</span>
        <span class="sub">리더십과 함께 돌아본 뒤 정식 전환을 안내해 드려요.</span>`;
    } else {
      hero = `<div class="x2-28">
          <p class="eyebrow">수습 · ${esc(positionName(ME.me.main_position))}</p><b class="small">${w}주차 / ${N}주</b></div>
        <span class="big">${esc(cur.title)}</span>
        ${cur.desc ? `<span class="sub">${esc(cur.desc)}</span>` : ""}
        ${bar(`${N}주 중 ${w}주차`)}`;
    }

    let schedule = "";
    const rows = [];
    if (start && w >= 0 && w <= N) {
      const n = st.paused ? st.nextWeek : Math.max(w, 1), it = P.items[n - 1];
      const ws = traineeWeekSat(start, n, pps), satRow = traineeRowIn(ws), sun = addDays(satRow, 1);
      if (PRODUCTS.on("ops")) rows.push(row(md(ACT.date("practice", satRow)), ACT.dc("practice"), `${ACT.dc("practice")}요 팀 연습 · ${hm(ME.ST.sat_practice_start)}`, it.plan || it.desc));
      if (P.service_row) rows.push(row(md(sun), `${WK.name}`, P.service_row.title, P.service_row.sub));
      if (rows.length) schedule = `<section class="card x-col x-g12">
        <h2 class="card-title">${w === 0 ? "첫 주 일정" : st.paused ? `다시 시작하는 ${n}주차 일정` : "이번 주 일정"}</h2>
        ${rows.join("")}
      </section>`;
    }
    function row(d, day, t, s) {
      return `<div style="display:grid;grid-template-columns:54px minmax(0,1fr);gap:12px;align-items:start">
        <span class="small" style="font-weight:600;color:var(--violet);background:var(--tint);border-radius:8px;padding:6px 0;text-align:center">${d}<br>${day}</span>
        <span class="x2-2"><b>${esc(t)}</b>${s ? `<span class="muted small">${esc(s)}</span>` : ""}</span></div>`;
    }

    // 제목이 같은 주가 이어지면 한 줄로 (1~2주)
    const steps = [];
    for (const it of P.items) { const g = steps[steps.length - 1]; if (g && g.title === it.title) g.end = it.week; else steps.push({ n: it.week, end: it.week, title: it.title }); }
    const list = steps.map(({ n, end, title }) => {
      const state = w > end ? "done" : w >= n ? "now" : "todo";
      const mark = state === "done"
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--violet-mid)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="완료"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`
        : state === "now" ? `<span role="img" aria-label="진행 중" style="width:12px;height:12px;border-radius:999px;background:var(--violet);margin-left:3px"></span>`
        : `<span style="width:12px;height:12px;border-radius:999px;border:2px solid var(--violet-soft);margin-left:3px"></span>`;
      return `<li style="display:grid;grid-template-columns:22px 54px minmax(0,1fr);gap:8px;align-items:center;padding:8px 0;${state === "done" ? "color:var(--faint)" : ""}">
        ${mark}<span class="small" style="font-weight:${state === "now" ? 700 : 600};color:${state === "now" ? "var(--violet)" : "var(--muted-2)"}">${n === end ? `${n}주` : `${n}~${end}주`}</span>
        <span style="font-weight:${state === "now" ? 700 : 400}">${esc(title)}</span></li>`;
    }).join("");

    $("#view-home").innerHTML = `<section class="hero">${hero}</section>${schedule}
      <section class="card"><h2 class="card-title" style="margin-bottom:6px">수습 ${N}주 과정</h2>
        <ol style="list-style:none;margin:0;padding:0">${list}</ol></section>`;
  }


  // ================================================================ 4.3.3 바탕에 등록
  ME.traineeHome = async () => {
    const [{ data: pps }, { data: plan }] = await Promise.all([sb.rpc("my_trainee_postpones"), sb.rpc("my_trainee_plan")]);
    renderTraineeHome(pps || [], traineePlan(plan || { weeks: 5 }));   // 4.3.3.3 설정이 없으면(migration_054 전) 5주
  };
})();
