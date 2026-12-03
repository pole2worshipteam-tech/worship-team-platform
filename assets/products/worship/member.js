// =====================================================================
//  찬양 — 팀원 화면 (4.3.5 assets/me.js에서 옮김 · 4.3.1에 me.html 안에서 꺼냄 — 바탕은 assets/base/member-*.js)
//  찬양 탭 (콘티 | 백업찬양 | 기록) — 화면 그리기는 같은 폴더의 conti.js · backup.js · history.js
//  옮긴 것: 홈 틀 4.3.4 base/member-home.js · 팀 운영(모임 · 섬김 응답 · 배치표 · 홈 카드) 4.3.4 products/ops/member.js · 사람 4.3.3 · 소통 4.3.2
// =====================================================================

(function () {
  const ME = /** @type {MEBox} */ (window.ME = window.ME || /** @type {any} */ ({}));
  const { go } = ME;

  // ---------- 022: 찬양 탭 = 콘티 | 기록 (#worship/{예배 id} → 그 예배 콘티)
  let wsSeg = (() => { try { return sessionStorage.getItem(BRAND.key("worship")) || "conti"; } catch { return "conti"; } })();
  function showWorship() {
    let focus = null;
    const bkOn = PRODUCTS.on("worship.backup");   // 4.2.16 백업찬양 스위치 — 끄면 '백업찬양' 칸이 빠지고 콘티로
    if (ME.deep?.v === "worship") { focus = ME.deep.arg; ME.deep = null; wsSeg = "conti"; }
    // 027: 백업찬양 알림 (#worship/backup) → 백업찬양 칸
    if (focus === "backup") { focus = null; wsSeg = bkOn ? "backup" : "conti"; try { sessionStorage.setItem(BRAND.key("worship"), wsSeg); } catch {} }
    if (!bkOn && wsSeg === "backup") wsSeg = "conti";
    $("#worshipNav [data-ws=backup]")?.classList.toggle("hidden", !bkOn);
    $$("#worshipNav [data-ws]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ws === wsSeg)));
    $("#wsConti").classList.toggle("hidden", wsSeg !== "conti");
    $("#wsBackup").classList.toggle("hidden", wsSeg !== "backup");
    $("#wsHist").classList.toggle("hidden", wsSeg !== "history");
    $("#wsLive").innerHTML = "";
    if (wsSeg === "history") { if (!$("#wsHist").dataset.on) { $("#wsHist").dataset.on = "1"; HISTORY.mount($("#wsHist")); } return; }
    if (wsSeg === "backup") return BACKUP.mount($("#wsBackup"), { me: ME.me });
    CONTI.mountWeek($("#wsConti"), { me: ME.me, focus });
    // 023: 백업찬양이 진행 중이면 콘티 칸 위에도 띠 (4.2.16 꺼져 있으면 liveBanner가 빈 글)
    BACKUP.liveBanner().then((h) => { if (wsSeg === "conti") $("#wsLive").innerHTML = h; });
  }
  // 023: 악보 보기의 '백업찬양 ›' → 백업찬양 칸 (진행 중이면 진행 화면)
  CONTI.onBackup = async () => {
    if (!PRODUCTS.on("worship.backup")) return;   // 4.2.16
    wsSeg = "backup"; try { sessionStorage.setItem(BRAND.key("worship"), wsSeg); } catch {}
    if (location.hash !== "#worship") go("worship"); else showWorship();
    if ((await sb.rpc("backup_state_live")).data?.active) BACKUP.openLive();
  };
  document.addEventListener("click", (e) => { if (e.target.closest("[data-bk-join]")) BACKUP.join(); });
  $("#worshipNav").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ws]"); if (!b || b.dataset.ws === wsSeg) return;
    wsSeg = b.dataset.ws; try { sessionStorage.setItem(BRAND.key("worship"), wsSeg); } catch {}
    showWorship(); window.scrollTo(0, 0);
  });


  // 4.3.4 다른 화면(팀 운영 홈 카드 '콘티 보기')에서 찬양 › 콘티로 — 예배 id가 있으면 그 예배
  ME.openConti = (sid) => { if (sid) ME.deep = { v: "worship", arg: sid }; wsSeg = "conti"; go("worship"); };

  // ================================================================ 4.3.1 바탕에 등록 (탭 · 화면)
  // ---- 찬양
  ME.tab("worship", "찬양", "music", { at: 20 });
  ME.live(["worship"], CONTI.LIVE_TABLES.concat(["assignments"]));   // 4.3.5.2 찬양 탭(콘티 칸) — 악보 보기는 conti.js가 따로 바로 확인
  ME.view("worship", { sync: (v) => $("#worshipNav").classList.toggle("hidden", v !== "worship"), show: () => showWorship() });
})();
