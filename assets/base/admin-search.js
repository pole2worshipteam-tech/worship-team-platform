// 4.6.1 관리 화면 검색창 — 화면 · 설정 · 업무(도움말 데이터 help/*.json) + 멤버 · 곡 이름을 한 번에 찾고 누르면 그 자리로
//  열기: 메뉴 칸 머리 · 휴대폰 위쪽 줄의 돋보기 · 키보드 '/' 또는 Ctrl/⌘ + K · 닫기: Esc · 바깥 누르기
//  꺼진 제품의 도움말 항목은 안 보여요(PRODUCTS.on). 곡은 찬양이 켜져 있을 때만. 서버 · SQL 없음
//  설정 카드로 갈 때는 '#settings/<분류>+'(고급을 펼친 채) → 그 카드를 찾아 가운데로 · 잠깐 강조(.deep-hit)
(function () {
  const AD = /** @type {ADBox} */ (window.AD);
  const { S, nav } = AD;
  const HELP_FILES = ["tasks", "base", "worship", "ops", "people", "comm"];
  const KIND = { task: "업무", screen: "화면", setting: "설정", category: "설정" };
  /** @type {any[] | null} */ let HELP = null;
  /** @type {any[] | null} */ let SONGS = null;
  let box = /** @type {HTMLElement | null} */ (null), sel = 0, list = /** @type {any[]} */ ([]), lastFocus = /** @type {Element | null} */ (null);

  async function loadHelp() {
    if (HELP) return HELP;
    const all = await Promise.all(HELP_FILES.map((f) => fetch(`help/${f}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    const out = [], seen = new Set();
    all.forEach((f) => (f?.items || []).forEach((/** @type {any} */ x) => {
      if (seen.has(x.id) || !/^admin\.html/.test(x.where || "")) return; seen.add(x.id);   // 관리 화면 것만 (팀원 화면 · 지원서는 빼요)
      out.push({ ...x, product: x.product || f.product, task: f === all[0] });
    }));
    return (HELP = out);
  }
  async function loadSongs() {
    if (SONGS || !PRODUCTS.on("worship")) return SONGS || [];
    const { data } = await sb.from("songs").select("id, title").order("title");
    return (SONGS = data || []);
  }
  const helpOn = (/** @type {any} */ x) => !x.product || x.product === "base" || PRODUCTS.on(x.product);

  // 점수: 제목 > 찾는 말(keys) > 이럴 때 · 설명. 초성도 돼요(KO.match)
  function score(/** @type {any} */ x, /** @type {string} */ q) {
    if (KO.match(x.title, q)) return KO.norm(x.title).startsWith(KO.norm(q)) ? 6 : 5;
    if ((x.keys || []).some((/** @type {string} */ k) => KO.match(k, q))) return 4;
    if (KO.match(x.when || "", q)) return 2;
    if (KO.match(x.body || "", q)) return 1;
    return 0;
  }
  async function search(/** @type {string} */ q) {
    const help = (await loadHelp()).filter(helpOn);
    if (!KO.has(q)) {
      const tourRow = AD.tourSteps?.(AD.tourPage()).length ? [{ t: "tour", x: { title: "이 화면 둘러보기", when: "말풍선으로 이 화면을 한 단계씩 짚어 봐요" } }] : [];
      return { help: [...tourRow, ...help.filter((x) => x.task).slice(0, 6).map((x) => ({ t: "help", x }))], people: [], songs: [] };
    }
    const h = help.map((x) => ({ x, s: score(x, q) })).filter((r) => r.s > 0).map((r) => ({ ...r, s: r.s + (r.x.task ? 0.5 : 0) })).sort((a, b) => b.s - a.s).slice(0, 7).map(({ x }) => ({ t: "help", x }));
    const people = (S.members || []).filter((m) => KO.match(m.name, q)).sort((a, b) => (+!a.is_active) - (+!b.is_active) || a.name.localeCompare(b.name, "ko")).slice(0, 5).map((m) => ({ t: "member", x: m }));
    const songs = (await loadSongs()).filter((s) => KO.match(s.title, q)).slice(0, 5).map((s) => ({ t: "song", x: s }));
    return { help: h, people, songs };
  }

  function rowHTML(/** @type {any} */ r, /** @type {number} */ i) {
    const x = r.x;
    const [title, sub, tag] = r.t === "tour" ? [x.title, x.when, "안내"] : r.t === "help" ? [x.title, x.when || "", KIND[x.kind] || ""]
      : r.t === "member" ? [x.name, [positionName(x.main_position), x.is_active ? "" : "휴면"].filter(Boolean).join(" · "), "멤버"]
      : [x.title, "곡 상세", "곡"];
    return `<button type="button" class="sr-it${i === sel ? " on" : ""}" role="option" aria-selected="${i === sel}" data-i="${i}" id="srIt${i}">
      <span class="sr-tag">${esc(tag)}</span><span class="sr-tx"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></button>`;
  }
  let seq = 0;
  async function draw() {
    if (!box) return;
    const q = /** @type {HTMLInputElement} */ ($("#srQ")).value, my = ++seq;
    const r = await search(q); if (my !== seq || !box) return;
    list = [...r.help, ...r.people, ...r.songs]; sel = Math.min(sel, Math.max(0, list.length - 1));
    let i = 0;
    const grp = (/** @type {string} */ name, /** @type {any[]} */ rows) => rows.length ? `<p class="sr-gh">${name}</p>${rows.map((x) => rowHTML(x, i++)).join("")}` : "";
    $("#srList").innerHTML = list.length
      ? grp(KO.has(q) ? "화면 · 설정 · 업무" : "자주 하는 일", r.help) + grp("멤버", r.people) + grp("곡", r.songs)
      : `<p class="sr-empty">'${esc(q)}'와 맞는 것이 없어요. 다른 말로 찾아 보세요.</p>`;
    $("#srQ").setAttribute("aria-activedescendant", list.length ? `srIt${sel}` : "");
  }
  function move(/** @type {number} */ d) {
    if (!list.length) return;
    sel = (sel + d + list.length) % list.length;
    document.querySelectorAll(".sr-it").forEach((b) => { const on = +(/** @type {HTMLElement} */ (b).dataset.i ?? -1) === sel; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); if (on) b.scrollIntoView({ block: "nearest" }); });
    $("#srQ").setAttribute("aria-activedescendant", `srIt${sel}`);
  }

  // 그 자리로: 도움말 = 화면 주소 (설정 카드는 펼친 채로 가서 카드 강조) · 멤버 = 상세 · 곡 = 곡 상세
  function hit(/** @type {string} */ id) {
    let n = 0;
    const t = setInterval(() => {
      const el = document.getElementById(id);
      if (el || ++n > 30) { clearInterval(t); if (el) { el.scrollIntoView({ block: "center" }); el.classList.remove("deep-hit"); void el.offsetWidth; el.classList.add("deep-hit"); } }
    }, 100);
  }
  function go(/** @type {any} */ r) {
    close();
    if (r.t === "member") return nav(`member/${r.x.id}`);
    if (r.t === "song") return window.CONTI?.songDetail(r.x.id);
    if (r.t === "tour") return void setTimeout(() => AD.tourStart?.(), 50);
    const x = r.x; let h = (x.where.split("#")[1] || "dashboard");
    const isCard = /^(card|sw)\./.test(x.id);
    if (isCard && /^settings\/[\w-]+$/.test(h)) h += "+";
    nav(h);
    if (/^card\./.test(x.id)) hit(x.id.slice(5));
  }

  function open() {
    if (box) return;
    lastFocus = document.activeElement; sel = 0;
    const root = document.createElement("div");
    root.className = "sr-back"; root.id = "srBack";
    root.innerHTML = `<div class="sr-box" role="dialog" aria-modal="true" aria-label="검색">
      <div class="sr-head"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input class="input" id="srQ" type="text" enterkeyhint="search" placeholder="화면 · 설정 · 멤버 · 곡 찾기" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="srList" aria-autocomplete="list">
        <button type="button" class="btn btn-sm btn-ghost" id="srClose">닫기</button></div>
      <div class="sr-list" id="srList" role="listbox" aria-label="검색 결과"></div>
      <p class="sr-foot">↑ ↓ 고르기 · Enter 열기 · Esc 닫기 · 초성으로도 찾아요 (ㅋㅌ → 콘티)</p></div>`;
    document.body.appendChild(root); box = root;
    const q = /** @type {HTMLInputElement} */ ($("#srQ"));
    q.oninput = () => { sel = 0; draw(); };
    q.onkeydown = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") { e.preventDefault(); if (list[sel]) go(list[sel]); }
    };
    root.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      if (t === root || t.closest("#srClose")) return close();
      const b = /** @type {HTMLElement | null} */ (t.closest(".sr-it")); if (b) go(list[+(b.dataset.i ?? 0)]);
    });
    q.focus(); draw();
  }
  function close() {
    if (!box) return;
    box.remove(); box = null; list = [];
    if (lastFocus instanceof HTMLElement) lastFocus.focus();
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && box) { e.preventDefault(); e.stopPropagation(); return close(); }
    const t = /** @type {HTMLElement} */ (e.target), typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable;
    if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return box ? close() : open(); }
    if (e.key === "/" && !typing && !box && !$("#modalRoot")?.innerHTML) { e.preventDefault(); open(); }
  }, true);
  document.addEventListener("click", (e) => { if (/** @type {HTMLElement} */ (e.target).closest("[data-search-open]")) open(); });

  Object.assign(AD, { searchOpen: open, searchClose: close });
})();
