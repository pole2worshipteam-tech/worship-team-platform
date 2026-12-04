// 4.5.1.1 앱 빌더 — 프리셋 · 제품 · 이름 · 브랜드를 고르면 오른쪽 실제 앱(데모 모드)이 바로 따라 바뀌어요
//   방식(ROADMAP 4.5): 빌더가 받는 것은 config.js 몫(프리셋 · 제품 · 이름 · 브랜드)만. 요일 · 포지션 · 제품 안 스위치는 미리보기 속 실제 설정 화면에서
//   DB는 이 창이 하나 들고(window.__DEMO_DB) iframe이 같이 써요 — 다시 불러와도 고친 내용이 남아요
//   고른 값은 이 브라우저(localStorage)에 남아요. 4.5.1.2에서 config.js + 설정 파일로 내보내요
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const P = window.PRODUCTS, ALL = P.LIST.map((p) => p.key);
  const KEY = "wt-builder";

  // 프리셋 — 운영 목적 기준 (ROADMAP 4.5.1 표). features = 고를 때 제품 안 스위치 처음 값(나머지는 켬)
  const PRESETS = [
    { key: "worship", name: "찬양 운영", desc: "콘티 · 악보 · 곡 관리 중심", products: ["worship"], features: { "worship.backup": false, "worship.video": false } },
    { key: "ops", name: "팀 운영", desc: "출석 · 모임 · 섬김 배치 중심", products: ["ops"], features: {},
      note: "출석 · 투표만 필요하면 미리보기 설정 › 팀 운영에서 '섬김(배치)'을 꺼요" },
    { key: "all", name: "통합 운영", desc: "찬양 · 팀 운영 · 사람 · 소통 전체", products: ALL.slice(), features: { "people.gift": false, "people.nurture": false } },
    { key: "custom", name: "직접 구성", desc: "필요한 제품을 직접 골라요", products: null, features: null },
  ];
  const DEF = { applied: false, preset: "all", products: ALL.slice(), teamName: "", name: "", short: "", color: "#18181B", view: "admin", device: null, hash: { admin: "dashboard", member: "home", trainee: "home" } };
  const load = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEF }; } };
  const S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

  // 미리보기가 읽을 설정 (boot.js가 부모 창의 __DEMO_CONFIG를 APP_CONFIG에 덮어써요)
  function demoConfig() {
    const brand = { color: S.color || "#18181B" };
    if (S.name.trim()) brand.name = S.name.trim();
    if (S.short.trim()) brand.short = S.short.trim();
    return { PRODUCTS: S.products.slice(), TEAM_NAME: S.teamName.trim() || undefined, BRAND: brand };
  }
  window.__DEMO_CONFIG = demoConfig();

  // ---------------------------------------------------------------- DB (한 번)
  const memUser = { u: null, current() { return this.u; }, set(u) { this.u = u; }, out() { return false; } };
  // 4.5.2 다른 팀 설정 파일로 시작: 고른 파일을 sessionStorage에 두고 DB를 비운 뒤 다시 열면, 첫 관리자 → 가져오기 → 테스트 데이터 순서로 채워요
  const PEND = "wt-builder-import";
  let pending = null; try { pending = JSON.parse(sessionStorage.getItem(PEND) || "null"); } catch {}
  const demo = window.DEMO.createDemo({ autoLogin: false, userStore: memUser, settingsFile: pending || undefined });
  window.__DEMO_DB = demo.share();
  window.__BUILDER = { S, demo, applyPreset, setProducts, reloadFrame, features: () => feat };   // 시험용 (setView · setDevice는 아래에서 더해요)   // 시험용

  let feat = {};
  async function readFeatures() {
    const { data } = await demo.service.from("team_settings").select("features").eq("id", 1).maybeSingle();
    feat = data?.features || {};
    return feat;
  }
  async function writeFeatures(f) {
    if ("settings.simple" in feat && !("settings.simple" in f)) f = { ...f, "settings.simple": feat["settings.simple"] };   // 4.5.4 프리셋이 스위치를 바꿔 써도 '고급 접힘' 처음 값은 남김
    const { error } = await demo.service.from("team_settings").update({ features: f }).eq("id", 1);
    if (error) console.error("[빌더] 스위치 저장", error);
    feat = f;
  }
  const featOn = (k) => {
    const [p] = k.split(".");
    if (!S.products.includes(p) || feat[k] === false) return false;
    const DEP = { "ops.ministry": "ops.serve", "worship.code": "worship.backup" };
    return !DEP[k] || featOn(DEP[k]);
  };

  // ---------------------------------------------------------------- 고르기
  async function applyPreset(key) {
    const p = PRESETS.find((x) => x.key === key); if (!p) return;
    S.preset = key;
    if (p.products) S.products = p.products.slice();
    if (p.features) await writeFeatures({ ...p.features });   // 앞 프리셋의 스위치는 지워요(자동 섬김 끔 표시도 — 팀 운영이 켜지면 다시 켜져요)
    changed();
  }
  function setProducts(list) {
    S.products = ALL.filter((k) => list.includes(k));
    const same = PRESETS.find((p) => p.products && p.key !== "custom" && p.products.length === S.products.length && p.products.every((k) => S.products.includes(k)));
    S.preset = same ? same.key : "custom";
    changed();
  }
  function changed() { save(); window.__DEMO_CONFIG = demoConfig(); draw(); reloadSoon(); }

  // ---------------------------------------------------------------- 왼쪽
  function draw() {
    const pr = PRESETS.find((p) => p.key === S.preset) || PRESETS[3];
    const on = (k) => S.products.includes(k);
    $("#side").innerHTML = `
      <div><a class="linkbtn" href="../" id="toIntro">‹ 소개</a><p class="bd-brand"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8l8 20"/><path d="M35 8L25 34c-1.6 4-4.6 6-9 6h-3"/></svg>아보다 <span>Avodah</span></p><h1>앱 빌더</h1><p class="small muted x-m0">고르는 대로 오른쪽 실제 화면이 바뀌어요. 데이터는 이 브라우저 안에만 있는 테스트 데이터예요.</p></div>
      <section class="card bordered x-col x-g12" aria-labelledby="hPreset">
        <h2 id="hPreset">1. 어떻게 쓸지 고르기</h2>
        <div class="seg" role="group" aria-label="프리셋" id="presetSeg">${PRESETS.map((p) => `<button type="button" data-preset="${p.key}" aria-pressed="${p.key === S.preset}">${esc(p.name)}</button>`).join("")}</div>
        <p class="small x-m0"><b>${esc(pr.name)}</b> — ${esc(pr.desc)}</p>
        ${pr.note ? `<p class="bd-note">${esc(pr.note)}</p>` : ""}
        <p class="bd-note">고른 뒤에도 아래에서 제품을 더하거나 뺄 수 있어요.</p>
        <div class="x-row x-wrap" style="gap:8px;align-items:center"><button type="button" class="btn btn-sm btn-ghost" id="inSet">설정 파일 불러오기</button><input type="file" id="inFile" accept=".json,application/json" hidden></div>
        <p class="bd-note">다른 팀에서 받은 설정 파일이 있으면 그 설정으로 시작해요. 테스트 데이터는 새로 채워요.</p>
      </section>
      <section class="card bordered x-col" aria-labelledby="hProd">
        <h2 id="hProd">2. 제품</h2>
        <p class="bd-note">늘 있는 것: 로그인 · 멤버 명부 · 포지션 · 권한 · 알림 · 설정 · 홈</p>
        ${P.LIST.map((p) => `
          <div class="bd-prod" data-prod="${p.key}">
            <div class="row"><b class="x-14">${esc(p.name)}</b>
              <div class="seg" role="group" aria-label="${esc(p.name)}"><button type="button" data-p="${p.key}" data-v="on" aria-pressed="${on(p.key)}">켜기</button><button type="button" data-p="${p.key}" data-v="off" aria-pressed="${!on(p.key)}">끄기</button></div></div>
            <p class="bd-note">${esc(p.desc)}</p>
            ${on(p.key) ? featList(p.key) : ""}
          </div>`).join("")}
      </section>
      <section class="card bordered x-col x-g12" aria-labelledby="hName">
        <h2 id="hName">3. 이름 · 색</h2>
        <div class="bd-fields">
          <label class="field">팀 이름<span class="hint">안내 문구에 들어가요 (예: ○○교회 찬양팀)</span><input type="text" id="fTeam" value="${esc(S.teamName)}" placeholder="○○교회 찬양팀"></label>
          <label class="field">앱 이름<span class="hint">창 제목 · 알림 · 배치표 이미지</span><input type="text" id="fName" value="${esc(S.name)}" placeholder="○○ 찬양팀"></label>
          <label class="field">짧은 이름<span class="hint">로고 자리 · 파일 이름</span><input type="text" id="fShort" value="${esc(S.short)}" placeholder="○○"></label>
          <label class="field">브랜드 색<span class="bd-color"><input type="color" id="fColorPick" value="${esc(S.color)}" aria-label="브랜드 색 고르기"><input type="text" class="input" id="fColor" value="${esc(S.color)}" maxlength="7" aria-label="브랜드 색 값"></span></label>
        </div>
        <p class="bd-note">로고 파일은 설치할 때 넣어요(4.5.3).</p>
      </section>
      <section class="card bordered x-col x-g12" aria-labelledby="hNext">
        <h2 id="hNext">4. 다음 — 설정 화면에서 마무리</h2>
        <p class="small muted x-m0">예배 요일 · 시간 · 포지션 · 직책 · 제품 안 스위치는 오른쪽 실제 설정 화면에서 바꿔요. 바꾼 것은 위 목록에도 바로 보여요.</p>
        <div class="x-row x-wrap" style="gap:8px"><button type="button" class="btn btn-sm btn-ghost" data-go="settings/team">팀 설정 열기</button><button type="button" class="btn btn-sm btn-ghost" data-go="settings/member">포지션 · 직책 열기</button></div>
      </section>
      <section class="card bordered x-col x-g12" aria-labelledby="hOut">
        <h2 id="hOut">5. 결과 받기</h2>
        <p class="small muted x-m0"><b>설정 파일</b> = 미리보기에서 고친 설정이에요. 새 사이트에 첫 관리자로 로그인한 뒤 설정 › 데이터 › 설정 파일 › 가져오기로 넣어요. 제품 · 이름 · 색은 설치 따라가기가 Vercel 환경 변수(APP_CONFIG)로 넣어요.</p>
        <div class="x-row x-wrap" style="gap:8px"><button type="button" class="btn btn-sm btn-primary" id="outSet">설정 파일 받기</button><a class="btn btn-sm btn-primary" href="install.html" id="toInstall">설치 시작 ›</a><button type="button" class="btn btn-sm btn-ghost" id="outCfg">config.js 받기</button></div>
        <p class="bd-note">테스트 데이터(팀원 · 일정 · 기록)는 설정 파일에 들어가지 않아요. config.js는 환경 변수 대신 파일로 넣고 싶을 때만 써요(Supabase 주소 · 키를 직접 채워요).</p>
      </section>`;
    bind();
  }
  function featList(prod) {
    const fs = P.FEATURES.filter((f) => f.key.startsWith(prod + "."));
    if (!fs.length) return "";
    return `<ul class="bd-feat" aria-label="${esc(prod)} 안 기능">${fs.map((f) => { const o = featOn(f.key); return `<li class="${o ? "" : "off"}" data-feat="${f.key}"><span class="st">${o ? "켬" : "끔"}</span><span>${esc(f.name)}</span></li>`; }).join("")}</ul>
      <div><button type="button" class="btn btn-sm btn-ghost" data-go="settings/${prod}">이 제품 설정 열기</button></div>`;
  }
  function bind() {
    $("#presetSeg").onclick = (e) => { const b = e.target.closest("[data-preset]"); if (b) applyPreset(b.dataset.preset); };
    document.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.p, want = b.dataset.v === "on", list = S.products.filter((x) => x !== k).concat(want ? [k] : []);
      if (!list.length) return toast("제품을 하나는 골라 주세요");
      setProducts(list);
    }));
    document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { setView("admin", b.dataset.go); }));
    const txt = (id, k) => { $(id).oninput = (e) => { S[k] = e.target.value; save(); window.__DEMO_CONFIG = demoConfig(); reloadSoon(600); }; };
    txt("#fTeam", "teamName"); txt("#fName", "name"); txt("#fShort", "short");
    const setColor = (v, from) => {
      if (!/^#[0-9a-fA-F]{6}$/.test(v)) return;
      S.color = v.toUpperCase(); if (from !== "pick") $("#fColorPick").value = v; if (from !== "text") $("#fColor").value = S.color;
      save(); window.__DEMO_CONFIG = demoConfig(); reloadSoon(600);
    };
    $("#inSet").onclick = () => $("#inFile").click();
    $("#inFile").onchange = async (e) => {
      const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
      let obj; try { obj = await window.SETTINGS_FILE.read(f); } catch (err) { return toast(err.message); }
      const sum = window.SETTINGS_FILE.summary(obj).map(([n, c]) => `${n} ${c}`).join(" · ");
      if (!confirm(`이 설정 파일로 다시 시작할까요?\n${sum}\n\n미리보기의 테스트 데이터와 지금 고친 설정은 새로 채워져요. (이름 · 색은 그대로예요)`)) return;
      try { sessionStorage.setItem(PEND, JSON.stringify(obj)); } catch { return toast("파일이 너무 커서 불러오지 못했어요"); }
      const prods = Array.isArray(obj.products) ? obj.products.filter((k) => ALL.includes(k)) : [];
      if (prods.length) { S.products = prods; const m = PRESETS.find((p) => p.products && p.products.length === prods.length && p.products.every((k) => prods.includes(k))); S.preset = m ? m.key : "custom"; }
      S.applied = true; save();   // 파일의 스위치 값을 프리셋이 덮지 않게
      $("#wait").hidden = false;
      try { const db = await demo.getDb(); await db.close(); } catch {}
      await window.DEMO.dropIdb();
      location.reload();
    };
    $("#outCfg").onclick = () => { window.SETTINGS_FILE.save(new Blob([configJs()], { type: "text/javascript" }), "config.js"); toast("config.js를 받았어요"); };
    $("#outSet").onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { window.SETTINGS_FILE.download(await window.SETTINGS_FILE.build(demo.service, { from: "builder", products: S.products.slice() }), "team-settings.json"); toast("설정 파일을 받았어요"); }
      catch (err) { toast(err.message || "만들지 못했어요"); } finally { b.disabled = false; }
    };
    $("#fColorPick").oninput = (e) => setColor(e.target.value, "pick");
    $("#fColor").oninput = (e) => setColor(e.target.value.trim(), "text");
  }
  // 4.5.1.3 config.js (공개판 config.example.js와 같은 칸 · 같은 설명)
  function configJs() {
    const J = (v) => JSON.stringify(v);
    const team = S.teamName.trim() || "○○교회 찬양팀", name = S.name.trim() || "○○ 찬양팀", short = S.short.trim() || "○○";
    return `// 설치 설정 — 앱 빌더에서 만들었어요 (${new Date().toLocaleDateString("sv-SE")})
// Supabase → Project Settings → API 에서 복사해 넣으세요. 이 두 값은 웹페이지에 공개되어도 괜찮은 값입니다. (service_role 키는 절대 여기에 넣지 마세요)
window.APP_CONFIG = {
  SUPABASE_URL: "https://xxxx.supabase.co",
  SUPABASE_ANON_KEY: "공개 anon 키",
  TEAM_NAME: ${J(team)},          // 긴 이름 — 안내 문구에 들어가요
  BRAND: {
    name: ${J(name)},                 // 앱 이름 — 창 제목 · 알림 · 배치표 이미지
    short: ${J(short)},                       // 짧은 이름 — 파일 이름 · 로고 대신 글자
    color: ${J(S.color || "#18181B")},                  // 브랜드 색
    logo: null,                        // 밝은 바탕용 로고 경로 (예: "assets/logo.png"). 없으면 짧은 이름 글자로
    logoWhite: null,                   // 어두운 바탕용 흰 로고 경로
    storagePrefix: "wt",               // 브라우저 저장 키 앞부분 — 설치 뒤에는 바꾸지 마세요
  },
  CONTACT_EMAIL: null,                 // 개인정보처리방침 문의 메일 (없으면 '찬양팀 리더십'만)
  // 켤 제품 — 서버 알림 · 예약 알림도 같이 맞추려면 Vercel 환경 변수 PRODUCTS=${S.products.join(",")}
  PRODUCTS: ${J(S.products)},
  DEMO: false,                         // 팀원이 쓰는 사이트는 데모 모드(?demo=1)를 막아요
};
`;
  }
  window.__BUILDER.configJs = configJs;
  function toast(m) { const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

  // ---------------------------------------------------------------- 오른쪽 미리보기
  const frame = $("#frame");
  const PAGE = { admin: "admin.html?demo=1&as=leader", member: "me.html?demo=1&as=member", trainee: "me.html?demo=1&as=trainee" };
  function curHash() { try { const h = frame.contentWindow.location.hash.slice(1); return h || null; } catch { return null; } }
  let n = 0;   // 같은 주소(해시만 다름)면 다시 불러오지 않아서 매번 번호를 붙여요
  function src(view) { return `../${PAGE[view]}&t=${++n}#${S.hash[view] || (view === "admin" ? "dashboard" : "home")}`; }
  let timer = null, loaded = false;
  function reloadSoon(ms = 300) { clearTimeout(timer); timer = setTimeout(reloadFrame, ms); }
  function reloadFrame() {
    if (!loaded) return;
    const h = curHash(); if (h) S.hash[S.view] = h; save();
    frame.src = src(S.view);
  }
  // 4.5.2.1 기기 — 대상자를 고르면 그 대상자가 주로 쓰는 기기로(리더십 PC · 팀원 · 수습생 휴대폰), 그다음 기기만 따로 바꿔요
  const DEV = { pc: { name: "PC" }, tablet: { name: "태블릿", w: 768, h: 1024 }, phone: { name: "휴대폰", w: 390, h: 844 } };
  const WHO = { admin: "리더(T)", member: "팀원 김하늘(T)", trainee: "수습생 노새벽(T)" };
  const devOf = (view) => (view === "admin" ? "pc" : "phone");
  // 4.5.5 소개 페이지 '빌더에서 이 화면 열기' — ?view=admin|member|trainee&dev=pc|tablet|phone&go=<화면 주소>로 그 상태에서 시작해요 (주소는 바로 지워요)
  try {
    const q = new URLSearchParams(location.search), v = q.get("view"), d = q.get("dev"), go = q.get("go");
    if (v && PAGE[v]) { S.view = v; S.device = DEV[d] ? d : devOf(v); if (go && /^[\w\/+-]{1,60}$/.test(go)) S.hash[v] = go; save(); }
    if (v || d || go) history.replaceState(null, "", location.pathname + location.hash);
  } catch {}
  if (!DEV[S.device]) S.device = devOf(S.view);
  const stage = $("#stage"), fit = $("#fit");
  function layout() {
    const d = DEV[S.device], st = getComputedStyle(stage);
    const aw = stage.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    const ah = stage.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom);
    stage.classList.toggle("dev", !!d.w);
    if (!d.w) { fit.style.width = "100%"; fit.style.height = "100%"; Object.assign(frame.style, { position: "static", width: "100%", height: "100%", transform: "" }); fit.dataset.scale = "1"; return; }
    const k = Math.min(1, aw / d.w), h = Math.max(320, Math.min(d.h, ah / k));
    fit.style.width = `${Math.floor(d.w * k)}px`; fit.style.height = `${Math.floor(h * k)}px`;
    Object.assign(frame.style, { position: "absolute", width: `${d.w}px`, height: `${Math.floor(h)}px`, transform: k < 1 ? `scale(${k})` : "" });
    fit.dataset.scale = String(Math.round(k * 100) / 100);
    note();
  }
  function note() {
    const d = DEV[S.device], k = +(fit.dataset.scale || 1);
    $("#barNote").textContent = `${WHO[S.view]}로 로그인한 화면 · ${d.name}${d.w ? ` ${d.w}px` : ""}${k < 1 ? ` · ${Math.round(k * 100)}%로 줄여 보여요` : ""}`;
  }
  function press() {
    document.querySelectorAll("#viewSeg [data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === S.view)));
    document.querySelectorAll("#devSeg [data-dev]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dev === S.device)));
  }
  function setView(view, hash) {
    const h = curHash(); if (h && loaded) S.hash[S.view] = h;
    const changedWho = view !== S.view;
    S.view = view; if (changedWho) S.device = devOf(view);
    if (hash) S.hash[view] = hash; save();
    press(); layout(); note();
    if (loaded) frame.src = src(view);
  }
  function setDevice(dev) {
    if (!DEV[dev] || dev === S.device) return;
    S.device = dev; save(); press(); layout(); note();
    reloadSoon();   // 화면 폭에 맞춰 처음부터 그리게(보던 화면은 그대로)
  }
  $("#devSeg").onclick = (e) => { const b = e.target.closest("[data-dev]"); if (b) setDevice(b.dataset.dev); };
  new ResizeObserver(() => layout()).observe(stage);
  $("#viewSeg").onclick = (e) => { const b = e.target.closest("[data-view]"); if (b) setView(b.dataset.view); };
  $("#reloadBtn").onclick = () => reloadFrame();
  $("#resetBtn").onclick = async () => {
    if (!confirm("테스트 데이터를 처음 상태로 되돌릴까요? 미리보기에서 고친 설정도 처음 값으로 돌아가요. (위에서 고른 프리셋 · 이름은 그대로예요)")) return;
    $("#wait").hidden = false;
    S.applied = false; save();   // 다시 열면 고른 프리셋의 스위치 처음 값을 다시 넣어요
    try { const db = await demo.getDb(); await db.close(); } catch {}
    await window.DEMO.dropIdb();
    location.reload();
  };
  // 미리보기에서 설정을 바꾸면 왼쪽 목록도 따라가요
  frame.addEventListener("load", () => { readFeatures().then(draw); });
  setInterval(() => { if (!document.hidden && loaded) readFeatures().then((f) => { if (JSON.stringify(f) !== JSON.stringify(lastFeat)) { lastFeat = f; draw(); } }); }, 3000);
  let lastFeat = null;

  Object.assign(window.__BUILDER, { setView, setDevice });
  draw(); press(); layout(); note();
  demo.ready.then(async () => {
    if (pending) { try { sessionStorage.removeItem(PEND); } catch {} setTimeout(() => toast("설정 파일로 시작했어요"), 300); }
    await readFeatures();
    // 처음 열 때(또는 처음 데이터로 되돌린 뒤) 고른 프리셋의 스위치 처음 값을 DB에 넣어요
    if (!S.applied) { const pr = PRESETS.find((p) => p.key === S.preset); if (pr?.features) await writeFeatures({ ...pr.features }); S.applied = true; save(); }
    lastFeat = feat; draw();
    clearTimeout(timer); loaded = true; frame.src = src(S.view);
    frame.addEventListener("load", () => { $("#wait").hidden = true; }, { once: true });
  }, (e) => { if (pending) try { sessionStorage.removeItem(PEND); } catch {}
    $("#wait").innerHTML = `<div><p class="x-h">미리보기를 열지 못했어요</p><p class="small muted">${esc(e.message || e)}</p></div>`; });
})();
