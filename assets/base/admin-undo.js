// =====================================================================
//  4.6.4 바탕 · 관리 화면 — 저장 · 삭제 직후 '되돌리기' 알림
//  · 따로 부르지 않아요: 화면이 저장 · 삭제 뒤 알림(toast)을 띄우면, 그 사이 내가 남긴 변경 기록(audit_log)을 보고
//    모두 되돌릴 수 있으면 알림에 '되돌리기'를 붙여요(6초). 기록되는 표에서 한 일만 — 기록 안 되는 표(콘티 등)는 그대로
//  · 기준: 내가 남긴 마지막 기록 번호(audit_mine_last) — 화면을 열 때 · 주소가 바뀔 때 · 알림마다 앞으로 옮겨요(예전 것이 섞이지 않게)
//    서버도 2분 안 것만 줘요(audit_mine_since). 되돌리기 = undo_audit(최근 것부터 한 번에 · 하나라도 안 되면 하나도 안 함)
//  · 되돌린 뒤에는 그 화면을 다시 읽어 그려요. 변경 기록 화면에서 되돌린 것은 AD.undoMute()로 알림을 붙이지 않아요
// =====================================================================
(function () {
  const AD = /** @type {ADBox} */ (window.AD);
  const U = { base: /** @type {number|null} */ (null), mute: false, seq: 0 };
  const SHOW_MS = 6000;

  async function mark() {
    try { const { data, error } = await sb.rpc("audit_mine_last"); if (!error && typeof data === "number") U.base = Math.max(U.base || 0, data); } catch {}
  }

  const plain = window.toast;
  /** @param {string} msg @param {number} [ms] */
  window.toast = (msg, ms) => { plain(msg, ms); check(String(msg ?? "")); };

  /** @param {string} msg */
  async function check(msg) {
    if (U.base == null) return;
    const my = ++U.seq, base = U.base;
    let rows = null;
    try { const r = await sb.rpc("audit_mine_since", { p_after: base }); if (!r.error) rows = r.data; } catch {}
    if (!rows?.length) return;
    U.base = Math.max(U.base || 0, ...rows.map((/** @type {any} */ x) => +x.id));
    if (U.mute) { U.mute = false; return; }
    if (my !== U.seq || !rows.every((/** @type {any} */ x) => x.ok)) return;   // 그 사이 다른 알림이 떴거나 되돌릴 수 없는 것이 섞이면 붙이지 않음
    const el = [...document.querySelectorAll(".toast")].pop();
    if (!el || el.textContent !== msg) return;
    show(el, msg, rows.map((/** @type {any} */ x) => +x.id));
  }

  /** @param {Element} el @param {string} msg @param {number[]} ids */
  function show(el, msg, ids) {
    // 같은 자리 알림을 되돌리기 줄로 바꿔 6초 더
    const t = document.createElement("div");
    t.className = "toast toast-undo"; t.setAttribute("role", "status");
    t.innerHTML = `<span>${esc(msg)}</span><button type="button" class="linkbtn" data-undo>되돌리기</button>`;
    el.replaceWith(t);
    const timer = setTimeout(() => t.remove(), SHOW_MS);
    /** @type {HTMLButtonElement} */ (t.querySelector("[data-undo]")).addEventListener("click", async (e) => {
      const b = /** @type {HTMLButtonElement} */ (e.currentTarget); b.disabled = true; clearTimeout(timer);
      const { data, error } = await sb.rpc("undo_audit", { p_ids: ids });
      t.remove();
      if (error) { plain("되돌리지 못했어요: " + error.message, 5000); return; }
      if (typeof data?.last === "number") U.base = Math.max(U.base || 0, data.last);
      plain("되돌렸어요");
      try { await AD.loadAll?.(); } catch {}
      AD.route?.();
    });
  }

  // 변경 기록 화면에서 되돌린 뒤 띄우는 알림에는 붙이지 않음 (되돌린 것을 또 되돌리지 않게)
  const undoMute = () => { U.mute = true; };
  window.addEventListener("hashchange", () => { mark(); });
  AD.on("start", mark);

  Object.assign(AD, { undoMute, undoMark: mark });
})();
