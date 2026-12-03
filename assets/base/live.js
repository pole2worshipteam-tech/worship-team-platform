// =====================================================================
//  바탕 · 다른 사람이 고친 데이터 알림 (4.3.4.1 · migration_057) — 관리 · 팀원 화면이 같이 써요 (window.LIVE)
//  화면을 열어 둔 사이 다른 사람이 그 화면의 표를 고치면 위에 '○○님이 고쳤어요 · 새로 불러오기'
//   · 누르면 그 화면만 다시 그려요(페이지 새로고침 아님) · 내가 고친 것은 안 떠요 · 입력 중인 칸은 누를 때까지 그대로
//   · DB의 live_changes(표마다 한 줄: 표 · 고친 사람 · 때)를 Supabase Realtime으로 받아요 — 데이터 내용은 오지 않아요
//  등록: 제품이 AD.live(화면들, 표들) · ME.live(화면들, 표들) — 바탕은 어느 화면이 어느 표를 보는지 몰라요
//  시작: admin-start · member-start가 LIVE.start({ me, view, refresh, name })
// =====================================================================
(function () {
  const REG = [];   // { views: string[], tables: string[] }
  const watch = (views, tables) => { REG.push({ views: [].concat(views), tables: [].concat(tables) }); };
  //  4.3.5.2 listen(표들, fn) — 화면과 상관없이 그 표가 바뀌면 fn() (막대는 안 띄움 · 내가 고친 것은 안 부름). 끊는 함수를 돌려줘요
  //   악보 보기(전체 화면이라 막대가 가려짐)가 자기 알림('악보가 바뀌었어요')을 바로 확인할 때 써요
  const EARS = new Set();
  const listen = (tables, fn) => { const e = { tables: [].concat(tables), fn }; EARS.add(e); return () => EARS.delete(e); };
  let O = null, ch = null, who = new Map(), shown = null, lastApi = 0;
  // 서버(서비스 키)로 고친 것은 고친 사람이 비어 와요 — 이 화면이 방금 서버를 불렀으면 내가 한 것으로 봐요
  const f0 = window.fetch;
  window.fetch = function (u, ...a) { try { if (String(/** @type {any} */ (u)?.url || u).includes("/api/")) lastApi = Date.now(); } catch {} return f0.call(this, u, ...a); };
  const watched = (view, tbl) => REG.some((r) => r.views.includes(view) && r.tables.includes(tbl));
  function hide() { document.getElementById("liveBar")?.remove(); who = new Map(); shown = null; }
  async function bar() {
    const names = [...who.values()];
    const known = names.filter(Boolean);
    const lead = known.length ? `${known[0]}님${known.length > 1 ? ` 외 ${known.length - 1}명` : ""}이` : "다른 곳에서";
    let el = document.getElementById("liveBar");
    if (!el) {
      el = document.createElement("div"); el.id = "liveBar"; el.className = "live-bar"; el.setAttribute("role", "status");
      document.body.appendChild(el);
      el.addEventListener("click", async (e) => {
        const b = /** @type {HTMLElement} */ (e.target).closest("[data-live]"); if (!b) return;
        const act = b.dataset.live; hide();
        if (act === "go") await O.refresh();
      });
    }
    el.innerHTML = `<span>${esc(lead)} 이 화면의 내용을 고쳤어요</span>
      <button type="button" class="btn btn-primary btn-sm" data-live="go">새로 불러오기</button><button type="button" class="btn btn-ghost btn-sm" data-live="x">닫기</button>`;
  }
  async function onChange(row) {
    if (!row?.tbl || !O) return;
    const me = O.me(), view = O.view();
    if (row.actor && row.actor === me) return;
    if (!row.actor && Date.now() - lastApi < 8000) return;
    EARS.forEach((e) => { if (e.tables.includes(row.tbl)) { try { e.fn(row); } catch {} } });
    if (!watched(view, row.tbl)) return;
    if (shown !== view) { who = new Map(); shown = view; }
    who.set(row.actor || "", row.actor ? await O.name(row.actor).catch(() => "") : "");
    if (O.view() === view) bar();
  }
  function start(o) {
    if (ch || !window.sb || !REG.length) return;   // 등록이 없으면 연결하지 않아요(listen만으로는 안 열어요 — 찬양이 화면 등록도 같이 해요)
    O = o;
    window.addEventListener("hashchange", () => { if (shown && O.view() !== shown) hide(); });
    try {
      ch = sb.channel("live-changes")
        .on("postgres_changes", { event: "*", schema: "public", table: "live_changes" }, (p) => onChange(p.new))
        .subscribe();
    } catch { ch = null; }
  }
  window.LIVE = { watch, listen, start, hide, _onChange: onChange, _reg: REG };
})();
