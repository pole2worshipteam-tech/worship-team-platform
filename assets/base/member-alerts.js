// =====================================================================
//  4.3.1 바탕 · 팀원 화면 — 알림 종 · 알림함(ME.alertAttach로 공지 투표 등이 붙음) · 이 기기 알림 · 앱 설치 안내 · 내 정보
// =====================================================================
(function () {
  const ME = (window.ME = window.ME || {});
  const { OBS, go, hit, isObs, showView } = ME;


  // ---------- 013: 알림 (벨 · 알림함 · 이 기기 알림) ----------
  async function refreshBell() {
    const b = $("#bell"); if (!b || !ME.me) return;
    const { count } = await sb.from("notification_inbox").select("notification_id", { count: "exact", head: true }).eq("member_id", ME.me.id).is("read_at", null);
    b.innerHTML = `${ICON.bell}${count ? `<span class="n">${count > 99 ? "99+" : count}</span>` : ""}`;
    b.setAttribute("aria-label", count ? `알림 ${count}개 안 읽음` : "알림");
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refreshBell(); });

  // 이 기기 알림 켜기/끄기 카드 (알림함 · 내 정보 · 설치 안내 3단계에서 같이 씀)
  const DEV_TEXT = {
    on: ["켜짐", "이 휴대폰으로 알림이 와요"],
    off: ["꺼짐", "알림함에는 계속 쌓여요. 켜면 휴대폰으로 바로 와요"],
    denied: ["차단됨", "휴대폰 설정 › 알림에서 이 앱(또는 브라우저)의 알림을 허용해 주세요"],
    install: ["홈 화면 앱에서 켤 수 있어요", "아이폰은 홈 화면에 추가한 앱에서만 알림을 받아요"],
    inapp: ["카카오톡 안에서는 켤 수 없어요", "사파리나 크롬으로 열어 주세요"],
    unsupported: ["이 브라우저는 알림을 못 받아요", "휴대폰의 사파리(아이폰) 또는 크롬(안드로이드)으로 열어 주세요"],
  };
  async function renderDevCard(el, { compact = false } = {}) {
    if (!el) return;
    const st = await PWA.state();
    const [t, sub] = DEV_TEXT[st] || DEV_TEXT.unsupported;
    const can = st === "on" || st === "off";
    el.innerHTML = `<div class="devrow"><span><b class="x-14">이 기기 알림 · ${t}</b><span class="muted small">${sub}</span></span>
        ${can ? `<button type="button" class="switch" role="switch" aria-checked="${st === "on"}" aria-label="이 기기 알림" data-dev></button>`
          : st === "denied" ? "" : `<a class="btn btn-soft btn-sm" href="#install">방법 보기</a>`}</div>
      ${!compact && can ? `<p class="muted small x2-65">알림은 기기마다 켜요. 응답 요청 · 배치표 · 연습 · 공지가 와요.</p>` : ""}`;
    el.querySelector("[data-dev]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try {
        if (st === "on") { await PWA.disable(); toast("이 기기 알림을 껐어요"); }
        else { await PWA.enable(); toast("이 기기로 알림이 와요"); }
      } catch (err) { toast(err.message, 4500); }
      renderDevCard(el, { compact });
    });
  }

  ME.alertFilter = "all";
  ME.keep("alertFilter");
  const ATTACH = [];
  ME.alertAttach = (o) => { ATTACH.push(o); };
  async function renderAlerts() {
    const v = $("#view-alerts");
    const dp = ME.deep?.v === "alerts" ? ME.deep : null;
    if (dp) { ME.deep = null; ME.alertFilter = "all"; }
    const { data } = await sb.from("notification_inbox").select("notification_id, title, body, read_at, notifications(kind, url, created_at)")
      .eq("member_id", ME.me.id).order("notification_id", { ascending: false }).limit(80);
    const all = (data || []).filter((x) => x.notifications);
    const list = all.filter((x) => ME.alertFilter === "all" || x.notifications.kind === "notice");
    // 4.3.1 알림에 붙는 것(공지 투표 등)은 제품 코드가 ME.alertAttach로: { load: async (알림들) => Map(알림 번호 → 값), tag: (값) => 꼬리표, card: (값) => 알림 아래 칸 }
    const att = await Promise.all(ATTACH.map(async (o) => [o, await o.load(all)]));
    const attOf = (id) => att.find(([, m]) => m.has(id));
    const unread = all.filter((x) => !x.read_at).length;
    v.innerHTML = `<div class="x2-64"><h1 class="x2-1">알림</h1>
        ${unread ? `<button type="button" class="btn btn-ghost btn-sm" id="readAll">모두 읽음</button>` : ""}</div>
      <section class="card" id="alertDev" style="padding:14px 16px"></section>
      <div class="chips2"><button type="button" data-f="all" aria-pressed="${ME.alertFilter === "all"}">전체</button><button type="button" data-f="notice" aria-pressed="${ME.alertFilter === "notice"}">공지만</button></div>
      <div class="alist">${list.map((x) => {
        const n = x.notifications;
        return `<a class="aitem ${x.read_at ? "" : "unread"}" href="${esc(n.url || "#alerts")}" data-id="${x.notification_id}">
          <span class="top">${attOf(x.notification_id) ? attOf(x.notification_id)[0].tag(attOf(x.notification_id)[1].get(x.notification_id)) : `<span class="ktag ${n.kind}">${NOTIFY_KIND[n.kind] || "알림"}</span>`}<b>${esc(x.title)}</b>${x.read_at ? "" : `<span class="dot" aria-label="안 읽음"></span>`}</span>
          ${x.body ? `<span class="bd">${esc(x.body)}</span>` : ""}<span class="when">${fmtDateTime(n.created_at)}</span></a>${attOf(x.notification_id) ? attOf(x.notification_id)[0].card(attOf(x.notification_id)[1].get(x.notification_id)) : ""}`;
      }).join("") || `<div class="empty">${ME.alertFilter === "notice" ? "받은 공지가 없어요." : "아직 받은 알림이 없어요."}</div>`}</div>`;
    renderDevCard($("#alertDev"), { compact: true });
    $$("[data-f]", v).forEach((b) => b.addEventListener("click", () => { ME.alertFilter = b.dataset.f; renderAlerts(); }));
    $("#readAll")?.addEventListener("click", async () => { await sb.rpc("mark_notifications_read", { p_ids: null }); renderAlerts(); refreshBell(); });
    $$(".aitem", v).forEach((a) => a.addEventListener("click", async (e) => {
      const id = +a.dataset.id, href = a.getAttribute("href");
      e.preventDefault();
      await sb.rpc("mark_notifications_read", { p_ids: [id] });
      refreshBell();
      const m = href.match(/^(?:\/me\.html)?#([a-z]+)(?:\/(.+))?$/);
      if (m && m[1] === "alerts") return renderAlerts();
      const al = m && ME.ALIAS[m[1]];   // 바로 가기 주소(연습 확정 등)는 그 바탕 화면에서 처리
      if (m) { if (m[2]) ME.deep = { v: m[1], arg: decodeURIComponent(m[2]) }; return al ? (location.hash === "#" + al.base ? showView() : go(al.base)) : go(m[1]); }
      location.href = href;
    }));
    if (dp) {   // 공지 알림: 그 공지를 읽음으로 하고 강조 (투표가 붙어 있으면 투표 칸)
      const el = v.querySelector(`.aitem[data-id="${+dp.arg}"]`);
      if (el) { const vb = attOf(+dp.arg) ? el.nextElementSibling : null; if (vb) { el.scrollIntoView({ block: "start" }); hit(vb, "center"); } else hit(el); if (el.classList.contains("unread")) { await sb.rpc("mark_notifications_read", { p_ids: [+dp.arg] }); el.classList.remove("unread"); el.querySelector(".dot")?.remove(); refreshBell(); } }
    }
  }

  // ---------- 013: 앱 설치 안내 ----------
  let installOS = null, deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredPrompt = e; if (location.hash === "#install") renderInstall(); });
  async function renderInstall() {
    const v = $("#view-install");
    if (!installOS) installOS = PWA.platform() === "ios" ? "ios" : "android";
    const ios = installOS === "ios", inApp = PWA.inApp(), standalone = PWA.isStandalone();
    const st = await PWA.state();
    const url = `${location.origin}/me.html`;
    const steps = [
      { done: !inApp, title: ios ? "사파리로 열기" : "크롬으로 열기",
        text: inApp ? "지금 카카오톡 안에서 열려 있어요. 카톡 안에서는 앱 설치와 알림이 안 돼요." : `${ios ? "사파리" : "크롬"}에서 열려 있어요.`,
        lines: ios ? ["오른쪽 아래 공유(또는 ···) 버튼 누르기", "'Safari로 열기' 고르기"] : ["오른쪽 위 점 세 개(⋮) 누르기", "'다른 브라우저로 열기' → Chrome"],
        btn: inApp ? `<button type="button" class="btn btn-primary btn-block" id="iOpen">${ios ? "사파리로 열기" : "크롬으로 열기"}</button>
          <button type="button" class="btn btn-ghost btn-block" id="iCopy">링크 복사</button>` : "" },
      { done: standalone, title: "홈 화면에 추가",
        text: standalone ? "홈 화면 앱으로 열려 있어요." : ios ? "사파리 아래쪽 공유 버튼을 눌러 주세요." : "크롬 오른쪽 위 점 세 개(⋮)를 눌러 주세요.",
        lines: ios ? ["공유 버튼 → '홈 화면에 추가' → 추가", `홈 화면의 ${BRAND.short} 아이콘으로 다시 열기`] : ["'홈 화면에 추가' 또는 '앱 설치'", `홈 화면의 ${BRAND.short} 아이콘으로 다시 열기`],
        btn: !standalone && deferredPrompt ? `<button type="button" class="btn btn-primary btn-block" id="iInstall">앱 설치</button>` : "" },
      { done: st === "on", title: "알림 켜기",
        text: st === "on" ? "이 기기로 알림이 와요." : "버튼을 누르면 '알림 허용' 창이 떠요. '허용'을 눌러 주세요.",
        lines: ios ? ["아이폰은 홈 화면 아이콘으로 열었을 때만 켤 수 있어요 (iOS 16.4 이상)"] : [],
        btn: st === "off" ? `<button type="button" class="btn btn-primary btn-block" id="iPush">알림 켜기</button>`
          : st === "denied" ? `<p class="notice warn x-m0">알림이 차단돼 있어요. 휴대폰 설정 › 알림에서 허용해 주세요.</p>` : "" },
    ];
    const cur = steps.findIndex((x) => !x.done);
    v.innerHTML = `<div class="x-col x-g4"><h1 class="x2-1">홈 화면에 추가하고 알림 받기</h1>
        <span class="muted x-13">응답 요청 · 배치표 · 공지를 알림으로 받아요. 1분이면 끝나요.</span></div>
      <div class="segbar x-ss" role="group" aria-label="휴대폰 종류"><button type="button" data-os="ios" aria-pressed="${ios}">아이폰</button><button type="button" data-os="android" aria-pressed="${!ios}">안드로이드</button></div>
      ${steps.map((x, i) => `<section class="istep ${x.done ? "done" : i === cur ? "now" : ""}">
        <div class="hd"><span class="num">${x.done ? "✓" : i + 1}</span><b style="font-size:16px;flex:1">${x.title}</b><span class="small" style="font-weight:600;color:${x.done ? "var(--ok)" : "var(--violet)"}">${x.done ? "완료" : i === cur ? "지금" : ""}</span></div>
        ${i === cur || (!x.done && cur === -1) ? `<span style="font-size:13px;color:var(--ink-2);line-height:1.6">${x.text}</span>
          ${x.lines.length ? `<ol>${x.lines.map((l) => `<li>${l}</li>`).join("")}</ol>` : ""}${x.btn}` : ""}</section>`).join("")}
      ${cur === -1 ? `<div class="notice ok">다 됐어요. 끄고 싶으면 내 정보 › 이 기기 알림에서 끌 수 있어요.</div>` : ""}
      ${PWA.platform() === "desktop" ? `<p class="muted small x-m0">PC에서 보고 있어요. 휴대폰으로 ${esc(url)} 를 열어 주세요.</p>` : ""}`;
    $$("[data-os]", v).forEach((b) => b.addEventListener("click", () => { installOS = b.dataset.os; renderInstall(); }));
    $("#iCopy")?.addEventListener("click", async () => toast((await copyText(url)) ? "링크를 복사했어요. 브라우저 주소창에 붙여 넣어 주세요" : "복사하지 못했어요", 3500));
    $("#iOpen")?.addEventListener("click", () => {
      // 카카오톡: 아이폰은 외부 브라우저 열기, 안드로이드는 크롬 인텐트
      if (ios) location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url + "#install")}`;
      else location.href = `intent://${location.host}/me.html#Intent;scheme=https;package=com.android.chrome;end`;
    });
    $("#iInstall")?.addEventListener("click", async () => { deferredPrompt.prompt(); await deferredPrompt.userChoice.catch(() => {}); deferredPrompt = null; renderInstall(); });
    $("#iPush")?.addEventListener("click", async (e) => {
      e.currentTarget.disabled = true;
      try { await PWA.enable(); toast("이 기기로 알림이 와요"); } catch (err) { toast(err.message, 4500); }
      renderInstall();
    });
  }

  // 홈 위 '앱으로 쓰기' 안내 (알림이 꺼져 있으면, 닫으면 2주 동안 안 보임)
  async function appBanner() {
    let hide = 0; try { hide = +localStorage.getItem(BRAND.key("appBanner")) || 0; } catch {}
    if (Date.now() < hide) return;
    const st = await PWA.state();
    if (st === "on" || st === "unsupported" || st === "denied" || PWA.platform() === "desktop") return;
    const title = st === "off" && PWA.isStandalone() ? "알림을 켜 주세요" : "앱으로 쓰고 알림 받기";
    $("#view-home").insertAdjacentHTML("afterbegin", `<div class="app-banner" id="appBanner"><img src="assets/icon-192.png" alt="">
      <span><b>${title}</b><span class="muted small">응답 요청 · 배치표 · 공지를 휴대폰 알림으로 받아요</span></span>
      <a class="btn btn-primary btn-sm" href="#install">${st === "off" && PWA.isStandalone() ? "켜기" : "방법 보기"}</a>
      <button type="button" class="x" id="appBannerX" aria-label="닫기">${XSVG}</button></div>`);
    $("#appBannerX").addEventListener("click", () => { try { localStorage.setItem(BRAND.key("appBanner"), String(Date.now() + 14 * 864e5)); } catch {} $("#appBanner").remove(); });
  }
  const XSVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

  // ---------- 내 정보 ----------
  function renderInfo() {
    window.NEWS?.mount($("#newsList"), ME.me);
    $("#posInfo").innerHTML = `${isObs() ? "" : `<dt>주 포지션</dt><dd>${esc(positionName(ME.me.main_position))}</dd>`}
      ${ME.extras.length ? `<dt>추가 포지션</dt><dd>${ME.extras.map((e) => esc(positionName(e.position_code))).join(", ")}</dd>` : ""}
      <dt>구분</dt><dd>${ME.me.status === "trainee" ? "수습" : OBS[ME.me.status] || "정식 팀원"}</dd>
      <dt>기수</dt><dd>${ME.me.cohort ? ME.me.cohort + "기" : "—"}</dd>
      <dt>생년월일</dt><dd>${ME.me.birth_date ? birthLabel(ME.me.birth_date) : "—"}</dd>
      ${PRODUCTS.on("people.gift") ? `<dt>생일선물 정산</dt><dd>${ME.me.gift_join === true ? "참여" : ME.me.gift_join === false ? "미참여" : "미정"}</dd>` : ""}`;
    $("#posInfo").insertAdjacentHTML("afterend", `<p class="muted small x2-65">기수·생년월일${PRODUCTS.on("people.gift") ? "·생일선물 정산" : ""}은 리더십만 볼 수 있어요. 바꿀 게 있으면 리더십에게 말씀해 주세요.</p>`);
    if (!ME.app) { $("#appCard").classList.add("hidden"); return; }
    $("#appInfo").innerHTML = `<dt>이름</dt><dd>${esc(ME.app.name)}</dd><dt>연락처</dt><dd>${esc(ME.app.phone)}</dd>
      <dt>이메일</dt><dd>${esc(ME.app.email)}</dd><dt>순모임</dt><dd>${esc(ME.app.small_group) || "—"}</dd>
      <dt>지원 포지션</dt><dd>${esc(positionName(ME.app.applied_position))}</dd>
      <dt>지원 동기</dt><dd>${esc(ME.app.motivation) || "—"}</dd><dt>이루고 싶은 것</dt><dd>${esc(ME.app.goal) || "—"}</dd>`;
    $("#pledgeTitle").textContent = ME.app.pledge_title;
    $("#pledge").textContent = ME.app.pledge_content;
    $("#pledgedAt").textContent = `${fmtDate(ME.app.pledged_at, { year: "numeric", month: "long", day: "numeric" })}에 서약했어요.`;
  }

  // 다른 파일이 쓰는 것
  Object.assign(ME, { refreshBell, renderDevCard, renderAlerts, renderInstall, appBanner, renderInfo });
})();
