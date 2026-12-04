// 4.6.2 리더십 업무 도우미 + 화면 둘러보기 (바탕 — 제품 파일보다 앞에 불러요)
//  AD.task({ id, product?, done?(ctx) })  — 업무 하나. 글(제목 · 이럴 때 · 주소)은 help/tasks.json(같은 id)에서. done = 처음 시작 체크리스트 완료 판단
//  AD.tour(page, [{ sel, text }])          — 그 화면 둘러보기 말풍선. sel이 안 보이면 그 단계는 건너뛰어요
//  대시보드 '업무 도우미' 상자: 처음 시작하기(새 설치 = features["settings.simple"]일 때만 · 다 하면 접힘) + 업무 바로가기(꺼진 제품 것은 안 보임)
//  둘러보기: 새 설치에서 그 화면을 처음 열 때 한 번 저절로 · 언제든 검색 창(빈 칸) '이 화면 둘러보기'로 다시
(function () {
  const AD = /** @type {ADBox} */ (window.AD);
  const { S } = AD;
  /** @type {{ id: string, product?: string, done?: (c: any) => boolean | Promise<boolean> }[]} */ const TASKS = [];
  /** @type {Record<string, { sel: string, text: string }[]>} */ const TOURS = {};
  const task = (/** @type {any} */ o) => { TASKS.push(o); };
  const tour = (/** @type {string} */ page, /** @type {{ sel: string, text: string }[]} */ steps) => { TOURS[page] = (TOURS[page] || []).concat(steps); };
  const isNew = () => !!(S.settings?.features || {})["settings.simple"];
  const KEY = (/** @type {string} */ k) => BRAND.key(`guide.${k}`);
  const mem = (/** @type {string} */ k) => { try { return JSON.parse(localStorage.getItem(KEY(k)) || "{}"); } catch { return {}; } };
  const memSet = (/** @type {string} */ k, /** @type {any} */ v) => { try { localStorage.setItem(KEY(k), JSON.stringify(v)); } catch {} };
  const on = (/** @type {string | undefined} */ p) => !p || p === "base" || PRODUCTS.on(p);

  /** @type {Record<string, any> | null} */ let HT = null;
  async function helpTasks() {
    if (HT) return HT;
    const f = await fetch("help/tasks.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    HT = {}; (f?.items || []).forEach((/** @type {any} */ x) => { /** @type {any} */ (HT)[x.id] = x; });
    return HT;
  }

  // ---------------------------------------------------------------- 대시보드 '업무 도우미'
  AD.dash({ at: 90,
    load: async (d) => {
      const H = await helpTasks(), seen = mem("seen");
      const list = TASKS.filter((t) => on(t.product) && H[t.id]).map((t) => (/** @type {any} */ ({ ...t, h: H[t.id], ok: false })));
      const first = isNew() ? list.filter((t) => t.h.first).sort((a, b) => a.h.first - b.h.first) : [];
      for (const t of first) t.ok = !!(t.done ? await Promise.resolve(t.done({ d, seen })).catch(() => false) : seen[t.id]);
      d.guide = { first, short: list.filter((t) => !t.h.first) };
    },
    box: (d) => {
      const g = d.guide; if (!g || (!g.first.length && !g.short.length)) return "";
      const left = g.first.filter((/** @type {any} */ t) => !t.ok).length;
      const link = (/** @type {any} */ t) => `#${t.h.where.split("#")[1] || "dashboard"}`;
      const check = !g.first.length || !left ? "" : `<div class="gd-first"><p class="gd-h">처음 시작하기 <span class="small muted">${g.first.length - left} / ${g.first.length}</span></p>
        ${g.first.map((/** @type {any} */ t) => `<a class="gd-step${t.ok ? " ok" : ""}" href="${link(t)}" data-guide-task="${t.id}"><i aria-hidden="true">${t.ok ? "✓" : ""}</i><span><b>${esc(t.h.title)}</b><small>${esc(t.h.body)}</small></span></a>`).join("")}</div>`;
      return `<section class="box gd-box" aria-label="업무 도우미"><h2>업무 도우미 <span class="small muted gd-sub">자주 하는 업무를 바로 시작해요</span></h2>${check}
        <div class="gd-list">${g.short.map((/** @type {any} */ t) => `<a class="gd-it" href="${link(t)}" data-guide-task="${t.id}"><b>${esc(t.h.title)}</b><small>${esc(t.h.when)}</small></a>`).join("")}</div></section>`;
    },
    bind: (d, root) => {
      root.querySelectorAll("[data-guide-task]").forEach((a) => a.addEventListener("click", () => { const s = mem("seen"); s[/** @type {HTMLElement} */ (a).dataset.guideTask || ""] = 1; memSet("seen", s); }));
    } });

  // 처음 시작 체크리스트 — 바탕 업무 (찬양 '첫 콘티'는 찬양 파일이 등록)
  task({ id: "task.first-settings" });   // 눌러서 설정 화면에 가 보면 완료
  task({ id: "task.add-members", done: () => (S.members || []).filter((m) => m.is_active).length >= 3 });
  task({ id: "task.invite", done: () => (S.members || []).some((m) => m.id !== S.me?.id && m.is_active && !m.must_change_password) });
  task({ id: "task.undo" });

  // ---------------------------------------------------------------- 둘러보기
  /** @type {HTMLElement | null} */ let tw = null;
  const visible = (/** @type {string} */ sel) => [...document.querySelectorAll(sel)].find((e) => { const r = /** @type {HTMLElement} */ (e).getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  const stepsFor = (/** @type {string} */ page) => (TOURS[page] || []).filter((s) => visible(s.sel));
  const pageNow = () => (location.hash.replace(/^#/, "").split(/[/?@]/)[0] || "dashboard");
  function tourEnd() { tw?.remove(); tw = null; window.removeEventListener("resize", place); }
  let cur = /** @type {{ sel: string, text: string }[]} */ ([]), at = 0;
  function place() {
    if (!tw) return;
    const s = cur[at], el = s && visible(s.sel); if (!el) return tourEnd();
    const r = el.getBoundingClientRect(), pad = 6;
    const hl = /** @type {HTMLElement} */ (tw.querySelector(".tr-hl")), bb = /** @type {HTMLElement} */ (tw.querySelector(".tr-bub"));
    Object.assign(hl.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const bw = Math.min(320, innerWidth - 24), below = r.bottom + 12 + 150 < innerHeight;
    Object.assign(bb.style, { width: `${bw}px`, left: `${Math.max(12, Math.min(innerWidth - bw - 12, r.left))}px`, top: below ? `${r.bottom + 12}px` : "", bottom: below ? "" : `${Math.max(12, innerHeight - r.top + 12)}px` });
  }
  function show() {
    if (!tw) return;
    const s = cur[at], el = visible(s.sel); if (!el) return tourEnd();
    el.scrollIntoView({ block: "center" });
    tw.querySelector(".tr-tx").textContent = s.text;
    tw.querySelector(".tr-n").textContent = `${at + 1} / ${cur.length}`;
    /** @type {HTMLElement} */ (tw.querySelector("#trNext")).textContent = at === cur.length - 1 ? "끝" : "다음";
    /** @type {HTMLButtonElement} */ (tw.querySelector("#trPrev")).disabled = at === 0;
    requestAnimationFrame(place);
  }
  function tourStart(page = pageNow()) {
    tourEnd(); cur = stepsFor(page); at = 0;
    if (!cur.length) return false;
    const seen = mem("tour"); seen[page] = 1; memSet("tour", seen);
    tw = document.createElement("div"); tw.className = "tr-wrap"; tw.id = "trWrap";
    tw.innerHTML = `<div class="tr-hl" aria-hidden="true"></div><div class="tr-bub" role="dialog" aria-label="화면 둘러보기" aria-live="polite">
      <p class="tr-tx"></p><div class="tr-row"><span class="tr-n small muted"></span>
      <button type="button" class="btn btn-sm btn-ghost" id="trSkip">닫기</button><button type="button" class="btn btn-sm btn-ghost" id="trPrev">이전</button><button type="button" class="btn btn-sm btn-primary" id="trNext">다음</button></div></div>`;
    document.body.appendChild(tw);
    tw.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      if (t.closest("#trSkip") || t === tw) return tourEnd();
      if (t.closest("#trPrev") && at > 0) { at--; show(); }
      if (t.closest("#trNext")) { if (at >= cur.length - 1) return tourEnd(); at++; show(); }
    });
    window.addEventListener("resize", place);
    show(); /** @type {HTMLElement} */ (tw.querySelector("#trNext")).focus();
    return true;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && tw) { e.preventDefault(); tourEnd(); } });
  window.addEventListener("hashchange", tourEnd);
  // 새 설치: 그 화면을 처음 열 때 한 번 (화면이 그려진 뒤)
  function autoTour() {
    if (!isNew() || /** @type {any} */ (window).__DEMO || tw || $("#srBack") || $("#modalRoot")?.innerHTML) return;   // 데모(빌더 미리보기 · 시험)는 저절로 안 띄워요 — 검색 창에서 다시 보기
    const page = pageNow(); if (mem("tour")[page] || !TOURS[page]) return;
    let n = 0; const t = setInterval(() => { if (stepsFor(page).length >= 2 || ++n > 20) { clearInterval(t); if (page === pageNow() && stepsFor(page).length >= 2) tourStart(page); } }, 150);
  }
  window.addEventListener("hashchange", () => setTimeout(autoTour, 400));
  AD.on("start", () => setTimeout(autoTour, 800));

  // 바탕 화면 둘러보기 (제품 화면은 제품 파일이 등록)
  tour("dashboard", [
    { sel: ".wk-box", text: "이번 주 예배 준비 상황이에요. 배치표 · 콘티 · 연습 · 출석이 한 줄로 보여요." },
    { sel: ".box[aria-label='이번 주 할 일']", text: "이번 주에 해야 할 일만 모여요. 누르면 그 화면으로 가요." },
    { sel: ".gd-box", text: "업무 도우미예요. 처음 할 일과 자주 하는 업무를 여기서 바로 시작해요." },
    { sel: "[data-search-open]", text: "어디 있는지 모르는 화면 · 설정 · 멤버 · 곡은 검색으로 찾아요. 키보드 / 를 눌러도 돼요." },
  ]);
  tour("members", [
    { sel: "#content .page-head", text: "팀원 목록이에요. 이름을 누르면 상세 · 정보 수정 · 휴면 · 탈퇴를 해요." },
    { sel: "#content .mtable, #content .mrow", text: "줄마다 포지션 · 상태가 보여요. 첫 로그인 전인 사람도 여기서 확인해요." },
    { sel: "#content .page-head .btn, #content .acts .btn", text: "새 팀원은 여기서 한 명씩 또는 엑셀로 한꺼번에 등록해요." },
  ]);
  tour("settings", [
    { sel: "#content .set-cats, #content .page-head", text: "설정은 분류별로 나뉘어 있어요. 분류를 누르면 그 안의 설정이 나와요." },
    { sel: "#content [data-setcat='team'], #content a[href='#settings/team']", text: "처음에는 팀 분류에서 팀 이름 · 예배 요일 · 기본 시간을 정해요." },
    { sel: "#content [data-setcat='data'], #content a[href='#settings/data']", text: "데이터 분류의 설치 점검에서 알림 · 예약 알림 · 백업이 잘 돌고 있는지 봐요." },
  ]);

  Object.assign(AD, { task, tour, tourStart, tourEnd, tourSteps: stepsFor, tourPage: pageNow });
})();
