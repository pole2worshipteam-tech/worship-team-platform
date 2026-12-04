// 4.5.3 설치 따라가기 — 앱 빌더에서 고른 것(제품 · 이름 · 색)으로 우리 팀 사이트를 한 단계씩 만들어요
//   GitHub(Fork) → Supabase(프로젝트 · 주소 · anon 키) → SQL(install.sql) → 회원가입 막기 · 첫 관리자 → Vercel(환경 변수 · 배포) → 첫 로그인 · 설정 가져오기
//   + 선택: 예약 알림 · 백업 · 구글 연결
//   · 설치 설정은 Vercel 환경 변수 APP_CONFIG 하나로(/api/config) — Fork한 저장소의 파일을 고치지 않아서 'Sync fork' 업데이트가 충돌하지 않아요
//   · 알림 키(VAPID) · CRON_SECRET · 백업 암호는 이 브라우저 안에서 만들어요(npx 필요 없음). 이 브라우저(localStorage)에만 남고 '설치 끝' 칸에서 지워요
//   · service_role 키 · DB 비밀번호는 묻지 않아요 — Vercel · GitHub 화면에 직접 넣게 안내해요
//   · 확인: Supabase는 주소 + anon 키로(인증 설정 · 표가 있는지), 사이트는 /api/health(있음 / 없음만)
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const REPO = "pole2worshipteam-tech/worship-team-platform";
  const KEY = "wt-install";
  const DEF = { done: {}, gh: "", url: "", anon: "", site: "", email: "", name: "", vapid: null, cron: "", pass: "" };
  const load = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEF }; } };
  const S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const B = (() => { try { return JSON.parse(localStorage.getItem("wt-builder") || "null"); } catch { return null; } })();
  const ALL = window.PRODUCTS.LIST.map((p) => p.key);

  // ---------------------------------------------------------------- 값 만들기
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
  async function vapid() {   // web-push와 같은 모양: 공개 = P-256 점(65바이트) · 비밀 = d(32바이트), 둘 다 base64url
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pub = b64u(await crypto.subtle.exportKey("raw", k.publicKey));
    const priv = (await crypto.subtle.exportKey("jwk", k.privateKey)).d;
    return { pub, priv };
  }
  async function ensureSecrets() {
    let ch = false;
    if (!S.vapid || !S.vapid.pub) { S.vapid = await vapid(); ch = true; }
    if (!S.cron) { S.cron = rand(24); ch = true; }
    if (!S.pass) { S.pass = rand(24); ch = true; }
    if (ch) save();
  }
  const url = () => S.url.trim().replace(/\/+$/, "");
  const ref = () => (url().match(/^https:\/\/([a-z0-9]{10,40})\.supabase\.co$/) || [])[1] || "";
  const site = () => { let s = S.site.trim().replace(/\/+$/, ""); if (s && !/^https?:\/\//.test(s)) s = "https://" + s; return s; };
  const dash = (p) => (ref() ? `https://supabase.com/dashboard/project/${ref()}/${p}` : "https://supabase.com/dashboard/projects");
  const fork = () => (S.gh.trim() ? `https://github.com/${encodeURIComponent(S.gh.trim())}/worship-team-platform` : "");
  const sq = (s) => String(s).replace(/'/g, "''");

  function appConfig() {
    const b = B || {};
    const brand = { name: (b.name || "").trim() || "○○ 찬양팀", short: (b.short || "").trim() || "○○", color: b.color || "#18181B", logo: null, logoWhite: null, storagePrefix: "wt" };
    return { SUPABASE_URL: url() || "https://xxxx.supabase.co", SUPABASE_ANON_KEY: S.anon.trim() || "anon-키", TEAM_NAME: (b.teamName || "").trim() || "○○교회 찬양팀",
             BRAND: brand, CONTACT_EMAIL: S.email.trim() || null, PRODUCTS: Array.isArray(b.products) && b.products.length ? b.products.filter((k) => ALL.includes(k)) : ALL.slice(), DEMO: false };
  }
  const envRows = () => [
    ["APP_CONFIG", JSON.stringify(appConfig()), "설치 설정 — 위 값으로 만든 한 줄(JSON)"],
    ["SUPABASE_SERVICE_ROLE_KEY", "", "Supabase › Project Settings › API Keys의 service_role(secret) 키 — 직접 붙여 넣어요"],
    ["VAPID_PUBLIC_KEY", S.vapid?.pub || "", "휴대폰 알림 공개 키 (이 브라우저에서 만듦)"],
    ["VAPID_PRIVATE_KEY", S.vapid?.priv || "", "휴대폰 알림 비밀 키 (이 브라우저에서 만듦)"],
    ["VAPID_SUBJECT", S.email.trim() ? `mailto:${S.email.trim()}` : "mailto:team@example.com", "알림 보내는 쪽 연락처"],
    ["CRON_SECRET", S.cron, "예약 알림 비밀 값 (8번 SQL과 같아요)"],
  ];
  const adminSql = () => `-- 첫 관리자 (Authentication › Users에서 만든 계정을 이메일로 찾아 넣어요)
insert into public.members (id, name, email, role, main_position, is_owner, must_change_password)
select id, '${sq(S.name.trim() || "이름")}', email, 'admin', 'leader', true, false
  from auth.users where lower(email) = lower('${sq(S.email.trim() || "본인 이메일")}')
on conflict (id) do update set role = 'admin', is_owner = true, is_active = true;
-- 확인: select name, email, role from public.members;  → 한 줄이 나오면 돼요`;
  const cronSql = () => `-- 예약 알림 — 매시 정각에 사이트의 /api/cron을 불러요 (마감 임박 · 수습 기록 차례 등)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname in ('pole2-notify', 'team-notify');
select cron.schedule('team-notify', '0 * * * *', $$ select net.http_get(
  url := '${sq(site() || "https://여기에-사이트-주소")}/api/cron',
  headers := jsonb_build_object('x-cron-key', '${sq(S.cron)}'),
  timeout_milliseconds := 20000) $$);
-- 확인: select jobname, schedule, active from cron.job;`;

  // ---------------------------------------------------------------- 확인
  const RES = {};   // 단계별 마지막 확인 결과 [{ok, text}]
  async function sbGet(path) {
    const k = S.anon.trim(), h = { apikey: k };
    if (k.split(".").length === 3) h.Authorization = `Bearer ${k}`;   // 예전 anon 키(JWT)만 — 새 publishable 키(sb_publishable_)는 apikey만
    const r = await fetch(url() + path, { headers: h });
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, json: j };
  }
  async function checkSupabase() {
    if (!ref()) return [{ ok: false, text: "Project URL 모양이 아니에요 (https://abcd….supabase.co)" }];
    if (!S.anon.trim()) return [{ ok: false, text: "anon public 키를 넣어 주세요" }];
    if (/^sb_secret_/.test(S.anon.trim()) || jwtRole(S.anon.trim()) === "service_role") return [{ ok: false, text: "이건 service_role(비밀) 키예요. anon public 키를 넣어 주세요" }];
    try {
      const r = await sbGet("/auth/v1/settings");
      if (r.status === 200) return [{ ok: true, text: "Supabase에 연결됐어요" }];
      return [{ ok: false, text: `연결은 됐지만 키가 맞지 않아요 (${r.status})` }];
    } catch { return [{ ok: false, text: "주소에 연결하지 못했어요 — Project URL을 다시 확인해 주세요" }]; }
  }
  async function checkSql() {
    try {
      const r = await sbGet("/rest/v1/pledge_versions?select=id&limit=1");
      if (r.status === 200) return [{ ok: true, text: "install.sql이 들어갔어요 (표 · 처음 값 확인)" }];
      return [{ ok: false, text: r.status === 404 ? "아직 표가 없어요 — install.sql을 실행했는지 봐 주세요" : `확인하지 못했어요 (${r.status})` }];
    } catch { return [{ ok: false, text: "Supabase에 연결하지 못했어요 — 3번부터 봐 주세요" }]; }
  }
  async function checkSignup() {
    try {
      const r = await sbGet("/auth/v1/settings");
      if (r.status !== 200) return [{ ok: false, text: "Supabase에 연결하지 못했어요 — 3번부터 봐 주세요" }];
      return [r.json?.disable_signup ? { ok: true, text: "회원가입이 막혀 있어요" } : { ok: false, text: "아직 아무나 가입할 수 있어요 — Allow new users to sign up을 꺼 주세요" }];
    } catch { return [{ ok: false, text: "Supabase에 연결하지 못했어요" }]; }
  }
  async function health() {
    if (!site()) return null;
    const r = await fetch(site() + "/api/health", { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
  async function checkSite() {
    let h; try { h = await health(); } catch { return [{ ok: false, text: "사이트의 /api/health를 열지 못했어요 — 주소 · 배포가 끝났는지 봐 주세요" }]; }
    if (!h || h.app !== "worship-team-platform") return [{ ok: false, text: "이 앱 사이트가 아니에요 — Vercel 주소를 다시 확인해 주세요" }];
    const want = appConfig().PRODUCTS.join(",");
    return [
      { ok: h.config.app_config && !h.config.app_config_error, text: h.config.app_config_error ? `APP_CONFIG를 읽지 못했어요: ${h.config.app_config_error}` : h.config.app_config ? "APP_CONFIG 있음" : "APP_CONFIG가 없어요" },
      { ok: !h.config.app_config_secret, text: h.config.app_config_secret ? "APP_CONFIG에 service_role 키가 들어 있어요 — anon 키로 바꿔 주세요" : "APP_CONFIG에 비밀 키 없음" },
      { ok: h.server.service_key, text: h.server.service_key ? "SUPABASE_SERVICE_ROLE_KEY 있음" : "SUPABASE_SERVICE_ROLE_KEY가 없어요" },
      { ok: h.db === "ok", text: h.db === "ok" ? "서버에서 DB 연결됨" : h.db === "no_tables" ? "DB에 표가 없어요 — 4번 SQL" : h.db === "skip" ? "DB를 확인하지 못했어요(주소 · 키가 없어요)" : "서버에서 DB에 연결하지 못했어요 — service_role 키를 확인해 주세요" },
      { ok: h.server.vapid, text: h.server.vapid ? "알림 키(VAPID) 있음" : "알림 키(VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY)가 없어요 — 휴대폰 알림이 안 가요" },
      { ok: h.server.cron_secret, text: h.server.cron_secret ? "CRON_SECRET 있음" : "CRON_SECRET이 없어요 — 예약 알림(8번)을 쓰려면 넣어요" },
      { ok: h.products.join(",") === want, text: `서버 제품: ${h.products.join(" · ") || "없음"}${h.products.join(",") === want ? "" : ` (빌더에서 고른 것: ${want})`}` },
      { ok: h.admin === true, text: h.admin === true ? "첫 관리자 있음" : "아직 관리자가 없어요 — 5번 SQL" },
    ];
  }
  function jwtRole(t) { const m = String(t).split("."); if (m.length !== 3) return null; try { return JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch { return null; } }

  // ---------------------------------------------------------------- 단계
  const copyBtn = (id, label = "복사") => `<button type="button" class="btn btn-sm btn-ghost" data-copy="${id}">${label}</button>`;
  const go = (href, label) => `<a class="btn btn-sm btn-ghost" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)} ›</a>`;
  const pre = (id, text) => `<div class="in-pre"><pre id="${id}">${esc(text)}</pre></div>`;
  const field = (k, label, hint, ph, type = "text", wide = false) => `<label class="field${wide ? " wide" : ""}">${esc(label)}${hint ? `<span class="hint">${esc(hint)}</span>` : ""}<input type="${type}" data-k="${k}" value="${esc(S[k])}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false"></label>`;
  const chk = (id) => `<button type="button" class="btn btn-sm btn-ghost" data-check="${id}">확인</button>`;

  const STEPS = [
    { id: "ready", title: "준비", sub: "빌더에서 고른 것을 가져와요", html: () => {
        const c = appConfig(), P = window.PRODUCTS.LIST.filter((p) => c.PRODUCTS.includes(p.key)).map((p) => p.name);
        return `${B ? `<ul class="in-chk"><li class="ok">제품: ${esc(P.join(" · "))}</li><li class="ok">팀 이름: ${esc(c.TEAM_NAME)} · 앱 이름: ${esc(c.BRAND.name)} · 색 ${esc(c.BRAND.color)}</li></ul>`
          : `<div class="in-warn">이 브라우저에서 빌더를 연 기록이 없어요. 빌더에서 제품 · 이름 · 색을 먼저 고르면 그 값으로 채워져요 (지금은 예시 값).</div>`}
          <ol><li>빌더 '5. 결과 받기'에서 <b>설정 파일</b>을 받아 두세요 — 7번에서 새 사이트에 가져와요</li>
            <li>필요한 것: PC · 이메일 하나 · 무료 계정 3개(GitHub · Supabase · Vercel — 아래에서 하나씩 만들어요) · 30분쯤</li></ol>
          <div class="in-row"><a class="btn btn-sm btn-ghost" href="./">‹ 빌더</a></div>`; } },
    { id: "github", title: "GitHub — 코드 가져오기", sub: "우리 팀 저장소를 Fork로 만들어요. 나중에 'Sync fork' 단추로 업데이트를 받아요", html: () => `
        <ol><li><a href="https://github.com/signup" target="_blank" rel="noopener">github.com</a>에 계정이 없으면 만들어요 (팀이 같이 쓰는 계정을 추천)</li>
          <li>아래 <b>Fork</b>를 눌러 <b>Create fork</b> — 이름은 그대로 <code>worship-team-platform</code></li>
          <li>Fork는 공개 저장소예요. 비밀 값은 저장소에 넣지 않고 Vercel에만 넣어서 괜찮아요</li></ol>
        <div class="in-row">${go(`https://github.com/${REPO}/fork`, "Fork")}</div>
        <div class="in-fields">${field("gh", "GitHub 사용자 이름", "9번 백업 링크에 써요", "my-team")}</div>
        ${fork() ? `<p class="in-note">우리 팀 저장소: <a href="${esc(fork())}" target="_blank" rel="noopener">${esc(fork())}</a></p>` : ""}` },
    { id: "supabase", title: "Supabase — 데이터베이스 만들기", sub: "팀 데이터가 저장되는 곳이에요", html: () => `
        <ol><li><a href="https://supabase.com/dashboard/new" target="_blank" rel="noopener">supabase.com</a>에서 계정을 만들고 <b>New project</b></li>
          <li>Region: <b>Northeast Asia (Seoul)</b> · Database Password는 따로 적어 두세요(9번 백업에 써요)</li>
          <li>만들어지면 <b>Project Settings › API</b>(또는 Data API · API Keys)에서 <b>Project URL</b>과 <b>anon public</b> 키를 아래에 붙여 넣어요 — 이 둘은 웹에 공개돼도 괜찮은 값이에요</li></ol>
        <div class="in-fields">${field("url", "Project URL", "", "https://abcd….supabase.co", "text", true)}${field("anon", "anon public 키", "service_role 키는 여기에 넣지 마세요", "eyJ… 또는 sb_publishable_…", "text", true)}</div>
        <div class="in-row">${chk("supabase")}${ref() ? go(dash("settings/api"), "API 설정") : ""}</div>` },
    { id: "sql", title: "SQL — 표 · 처음 값 넣기", sub: "install.sql 한 파일이면 돼요 (빈 프로젝트에 한 번만)", html: () => `
        <ol><li><b>install.sql 복사</b>를 누르고(약 600KB) SQL Editor를 열어요</li>
          <li>빈 편집 칸에 붙여 넣고 <b>Run</b> — 1분 안에 끝나요. '이 쿼리는 위험할 수 있어요' 창이 뜨면 실행을 눌러요</li>
          <li>끝나면 아래 <b>확인</b></li></ol>
        <div class="in-row"><button type="button" class="btn btn-sm btn-primary" id="cpSql">install.sql 복사</button><a class="btn btn-sm btn-ghost" href="../supabase/install.sql" download="install.sql">파일 받기</a>${go(dash("sql/new"), "SQL Editor")}${chk("sql")}</div>
        <p class="in-note">이미 쓰고 있는 프로젝트에는 실행하지 마세요. 업데이트는 새 migration 파일만 실행해요.</p>` },
    { id: "admin", title: "회원가입 막기 · 첫 관리자", sub: "팀원 계정은 관리자가 앱에서 만들어요", html: () => `
        <ol><li><b>Authentication › Sign In / Providers › Email</b>에서 <b>Allow new users to sign up</b>을 끄고 저장 → 아래 확인</li>
          <li><b>Authentication › Users › Add user › Create new user</b> — 본인 이메일 · 비밀번호 · <b>Auto Confirm User</b> 켜기</li>
          <li>아래 이름 · 이메일을 넣고 SQL을 복사해 SQL Editor에서 실행</li></ol>
        <div class="in-row">${go(dash("auth/providers"), "가입 설정")}${chk("signup")}${go(dash("auth/users"), "Users")}</div>
        <div class="in-fields">${field("name", "이름", "앱에 보이는 이름", "홍길동")}${field("email", "이메일", "방금 만든 계정 · 알림 연락처 · 개인정보 문의", "me@example.com", "email")}</div>
        ${pre("adminSql", adminSql())}
        <div class="in-row">${copyBtn("adminSql", "SQL 복사")}${go(dash("sql/new"), "SQL Editor")}</div>` },
    { id: "vercel", title: "Vercel — 사이트 올리기", sub: "환경 변수만 넣으면 돼요 — 저장소 파일은 고치지 않아요", html: () => `
        <ol><li><a href="https://vercel.com/signup" target="_blank" rel="noopener">vercel.com</a>에 GitHub 계정으로 가입 → <b>Add New › Project</b> → 2번 저장소 <b>Import</b> (Framework Preset: Other)</li>
          <li><b>Environment Variables</b>에 아래 6개를 넣어요. 이름 · 값을 하나씩 복사하거나, <b>모두 복사</b>를 이름 칸에 붙여 넣으면 한 번에 들어가요(그 뒤 service_role 키만 채워요)</li>
          <li><b>Deploy</b> → 끝나면 사이트 주소(예: <code>my-team.vercel.app</code>)를 아래에 넣고 확인</li></ol>
        <table class="in-env"><tbody>${envRows().map(([k, v, d], i) => `<tr><td class="k">${k}</td><td class="v">${v ? esc(v.length > 60 ? v.slice(0, 57) + "…" : v) : `<span class="muted">${esc(d)}</span>`}</td>
          <td class="a"><button type="button" class="btn btn-sm btn-ghost" data-env="${i}" data-part="k">이름</button>${v ? `<button type="button" class="btn btn-sm btn-ghost" data-env="${i}" data-part="v">값</button>` : go(dash("settings/api-keys"), "키")}</td></tr>`).join("")}</tbody></table>
        <div class="in-row"><button type="button" class="btn btn-sm btn-primary" id="cpEnv">모두 복사</button></div>
        <div class="in-warn">VAPID_PRIVATE_KEY · CRON_SECRET · service_role 키는 비밀번호처럼 다뤄 주세요. 채팅 · 문서에 붙여 넣지 마세요.</div>
        <div class="in-fields">${field("site", "사이트 주소", "Vercel › Domains에 보이는 주소", "my-team.vercel.app", "text", true)}</div>
        <div class="in-row">${chk("site")}${site() ? go(site() + "/api/health", "점검 열기") : ""}</div>
        <p class="in-note">환경 변수를 나중에 고쳤다면 Vercel › Deployments › ⋯ › <b>Redeploy</b>를 해야 반영돼요.</p>` },
    { id: "login", title: "첫 로그인 · 설정 가져오기", sub: "빌더에서 고친 설정을 새 사이트에 한 번에 넣어요", html: () => `
        <ol><li>사이트에 5번 이메일 · 비밀번호로 로그인</li>
          <li>관리 화면 › 설정 › 데이터 › <b>설정 파일 › 가져오기</b> → 빌더에서 받은 파일 (팀원이 1명 · 지원서가 0개인 새 사이트에서만 돼요)</li>
          <li>설정 › 팀에서 이름 · 정기 예배를 한 번 보고, 멤버 › 등록으로 팀원을 초대해요</li></ol>
        <div class="in-row">${site() ? go(site() + "/login.html", "로그인") + go(site() + "/admin.html#settings/data+", "설정 파일") : `<span class="small muted">6번 사이트 주소를 넣으면 바로가기가 생겨요</span>`}${chk("site")}</div>` },
    { id: "cron", opt: true, title: "예약 알림 (선택)", sub: "마감 임박 · 수습 기록 차례 같은 알림을 정해진 시간에 보내요", html: () => `
        <ol><li>6번 CRON_SECRET이 Vercel에 들어가 있어야 해요</li>
          <li>아래 SQL을 복사해 SQL Editor에서 실행 (pg_cron · pg_net을 같이 켜요)</li></ol>
        ${pre("cronSql", cronSql())}
        <div class="in-row">${copyBtn("cronSql", "SQL 복사")}${go(dash("sql/new"), "SQL Editor")}</div>
        ${site() ? "" : `<p class="in-note">6번 사이트 주소를 넣으면 SQL에 들어가요.</p>`}` },
    { id: "backup", opt: true, title: "백업 (선택 · 추천)", sub: "매주 DB와 악보를 암호화해서 GitHub에 보관해요", html: () => `
        <ol><li>2번 저장소 › <b>Actions</b> 탭에서 'I understand my workflows…'를 눌러 켜요 (Fork는 처음에 꺼져 있어요)</li>
          <li><b>Settings › Secrets and variables › Actions › New repository secret</b>으로 아래 4개</li></ol>
        <table class="in-env"><tbody>
          <tr><td class="k">SUPABASE_DB_URL</td><td class="v"><span class="muted">Supabase › Connect › Session pooler의 URI ([YOUR-PASSWORD] 자리에 3번 DB 비밀번호)</span></td><td class="a"><button type="button" class="btn btn-sm btn-ghost" data-txt="SUPABASE_DB_URL">이름</button></td></tr>
          <tr><td class="k">SUPABASE_URL</td><td class="v">${esc(url() || "3번 Project URL")}</td><td class="a"><button type="button" class="btn btn-sm btn-ghost" data-txt="SUPABASE_URL">이름</button>${url() ? `<button type="button" class="btn btn-sm btn-ghost" data-txt="${esc(url())}">값</button>` : ""}</td></tr>
          <tr><td class="k">SUPABASE_SERVICE_ROLE_KEY</td><td class="v"><span class="muted">6번과 같은 service_role 키</span></td><td class="a"><button type="button" class="btn btn-sm btn-ghost" data-txt="SUPABASE_SERVICE_ROLE_KEY">이름</button></td></tr>
          <tr><td class="k">BACKUP_PASSPHRASE</td><td class="v">${esc(S.pass)}</td><td class="a"><button type="button" class="btn btn-sm btn-ghost" data-txt="BACKUP_PASSPHRASE">이름</button><button type="button" class="btn btn-sm btn-ghost" data-txt="${esc(S.pass)}">값</button></td></tr>
        </tbody></table>
        <div class="in-warn">백업 암호(BACKUP_PASSPHRASE)는 따로 적어 두세요. 잊으면 백업을 되살릴 수 없어요.</div>
        <div class="in-row">${fork() ? go(fork() + "/actions", "Actions") + go(fork() + "/settings/secrets/actions", "Secrets") : `<span class="small muted">2번 GitHub 사용자 이름을 넣으면 바로가기가 생겨요</span>`}</div>` },
    { id: "google", opt: true, title: "구글 연결 (선택)", sub: "콘티 유튜브 재생목록 · 구글 드라이브 악보 사본", html: () => `
        <ol><li>쓰지 않으면 건너뛰어도 돼요 — 값이 없으면 꺼진 채로 있어요</li>
          <li>순서는 설치 안내 7번(Google Cloud 준비 → refresh token → Vercel · GitHub에 넣기)</li></ol>
        <div class="in-row">${go(`https://github.com/${REPO}/blob/main/DEPLOY.md#7-구글-연결-선택--콘티-재생목록--악보-사본`, "설치 안내 7번")}</div>` },
    { id: "end", title: "설치 끝", sub: "이 브라우저에 남은 비밀 값을 지워요", html: () => `
        <ol><li>Vercel · GitHub에 넣은 값은 그대로 남아요. 이 화면에는 알림 비밀 키 · CRON_SECRET · 백업 암호가 남아 있어요</li>
          <li>다른 사람과 같이 쓰는 PC라면 지워 주세요</li></ol>
        <div class="in-row"><button type="button" class="btn btn-sm btn-ghost" id="wipe">이 브라우저에서 삭제</button></div>` },
  ];
  const CHECK = { supabase: checkSupabase, sql: checkSql, signup: checkSignup, site: checkSite };
  const AUTO = { supabase: "supabase", sql: "sql", signup: null, site: "vercel" };   // 확인이 다 맞으면 그 단계를 완료로

  // ---------------------------------------------------------------- 그리기
  function drawNav() {
    const req = STEPS.filter((s) => !s.opt), n = req.filter((s) => S.done[s.id]).length;
    $("#nav").innerHTML = `<a class="linkbtn" href="./">‹ 빌더</a><p class="bd-brand"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8l8 20"/><path d="M35 8L25 34c-1.6 4-4.6 6-9 6h-3"/></svg>아보다 <span>Avodah</span></p><h1>설치 따라가기</h1><p class="lead">빌더에서 고른 대로 우리 팀 사이트를 만들어요. 고른 값 · 진행은 이 브라우저에 남아요.</p>
      <div class="bar" aria-hidden="true"><b style="width:${Math.round((n / req.length) * 100)}%"></b></div><p class="small muted x-m0" id="navCount">필수 ${n} / ${req.length}</p>
      ${STEPS.map((s, i) => `<a class="st${S.done[s.id] ? " done" : ""}${s.opt ? " opt" : ""}" href="#s-${s.id}"><i>${S.done[s.id] ? "✓" : i + 1}</i>${esc(s.title)}</a>`).join("")}`;
  }
  function stepHtml(s, i) {
    const r = RES[s.id === "admin" ? "signup" : s.id === "login" || s.id === "vercel" ? "site" : s.id];
    return `<section class="in-step${S.done[s.id] ? " done" : ""}" id="s-${s.id}" aria-labelledby="h-${s.id}">
      <header><span class="n">${S.done[s.id] ? "✓" : i + 1}</span><div><h2 id="h-${s.id}">${esc(s.title)}</h2><p>${esc(s.sub)}</p></div></header>
      <div class="in-cont" data-body="${s.id}">${s.html()}</div>
      <ul class="in-chk" data-res="${s.id}" ${r ? "" : "hidden"}>${(r || []).map((x) => `<li class="${x.ok ? "ok" : "bad"}">${esc(x.text)}</li>`).join("")}</ul>
      <div class="in-foot"><button type="button" class="btn btn-sm ${S.done[s.id] ? "btn-ghost" : "btn-primary"}" data-done="${s.id}">${S.done[s.id] ? "완료 취소" : "완료"}</button><span class="st">${s.opt ? "선택 단계" : ""}</span></div>
    </section>`;
  }
  function draw() {
    drawNav();
    $("#main").innerHTML = STEPS.map(stepHtml).join("");
    bind();
  }
  function redrawStep(id) {   // 입력 중에는 그 칸을 다시 그리지 않고, 값이 들어가는 다른 칸만
    const i = STEPS.findIndex((s) => s.id === id), el = $(`#s-${id}`);
    if (i < 0 || !el) return;
    const act = document.activeElement, k = act?.dataset?.k, pos = act?.selectionStart;
    el.outerHTML = stepHtml(STEPS[i], i);
    bind();
    if (k) { const n = $(`[data-k="${k}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }
  }
  const DEPS = { gh: ["github", "backup"], url: ["supabase", "sql", "admin", "vercel", "cron", "backup"], anon: ["supabase", "vercel"], site: ["vercel", "login", "cron"], email: ["admin", "vercel"], name: ["admin"] };
  let tm = null;
  function bind() {
    document.querySelectorAll("[data-k]").forEach((inp) => (inp.oninput = () => {
      S[inp.dataset.k] = inp.value; save();
      clearTimeout(tm); tm = setTimeout(() => (DEPS[inp.dataset.k] || []).forEach(redrawStep), 500);
    }));
    document.querySelectorAll("[data-done]").forEach((b) => (b.onclick = () => { S.done[b.dataset.done] = !S.done[b.dataset.done]; save(); redrawStep(b.dataset.done); drawNav(); }));
    document.querySelectorAll("[data-check]").forEach((b) => (b.onclick = () => runCheck(b.dataset.check, b)));
    document.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copy($(`#${b.dataset.copy}`).textContent)));
    document.querySelectorAll("[data-txt]").forEach((b) => (b.onclick = () => copy(b.dataset.txt)));
    document.querySelectorAll("[data-env]").forEach((b) => (b.onclick = () => { const r = envRows()[+b.dataset.env]; copy(b.dataset.part === "k" ? r[0] : r[1]); }));
    const env = $("#cpEnv"); if (env) env.onclick = () => copy(envRows().map(([k, v]) => `${k}=${v}`).join("\n"), "6개를 복사했어요 — service_role 키는 비어 있어요");
    const sql = $("#cpSql"); if (sql) sql.onclick = async () => {
      sql.disabled = true;
      try { const r = await fetch("../supabase/install.sql", { cache: "no-store" }); if (!r.ok) throw new Error(); const t = await r.text(); await copy(t, `install.sql을 복사했어요 (${Math.round(t.length / 1024)}KB)`); }
      catch { toast("파일을 읽지 못했어요 — '파일 받기'로 받아 주세요"); } finally { sql.disabled = false; }
    };
    const w = $("#wipe"); if (w) w.onclick = () => {
      if (!confirm("이 브라우저에 남은 설치 값(알림 비밀 키 · CRON_SECRET · 백업 암호 · 진행)을 삭제할까요? Vercel · GitHub에 넣은 값은 그대로예요.")) return;
      try { localStorage.removeItem(KEY); } catch {}
      Object.assign(S, JSON.parse(JSON.stringify(DEF))); ensureSecrets().then(draw); toast("삭제했어요");
    };
  }
  async function runCheck(id, btn) {
    if (btn) btn.disabled = true;
    let r; try { r = await CHECK[id](); } catch (e) { r = [{ ok: false, text: "확인하지 못했어요: " + (e.message || e) }]; }
    RES[id] = r;
    const step = AUTO[id]; if (step && r.every((x) => x.ok)) { S.done[step] = true; save(); }
    STEPS.forEach((s) => { const k = s.id === "admin" ? "signup" : s.id === "login" || s.id === "vercel" ? "site" : s.id; if (k === id) redrawStep(s.id); });
    drawNav();
    if (btn) btn.disabled = false;
  }
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); }
    toast(msg || "복사했어요");
  }
  function toast(m) { const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

  window.__INSTALL = { S, appConfig, envRows, adminSql, cronSql, runCheck, RES };   // 시험용
  ensureSecrets().then(() => { draw(); if (location.hash) $(location.hash)?.scrollIntoView(); });
})();
