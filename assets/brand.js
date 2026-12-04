// v38.1: 브랜드 · 저장 키 — config.js 바로 다음에 불러와요 (화면 파일 6개 모두).
//  · 팀마다 바뀌는 이름 · 로고 · 색 · 브라우저 저장 키 접두사를 한 곳에서 읽어요. 값은 config.js의 BRAND에서.
//  · config.js의 BRAND에서 비워 둔 칸(또는 BRAND가 없으면 전부)은 공개판 기본값(중립)으로 채워요.
//    4.4.1: 예전에는 BRAND가 없으면 첫 팀 값을 썼어요 — 첫 팀은 config.js에 BRAND를 적었어요
(function () {
  const cfg = window.APP_CONFIG || {};
  const NEUTRAL = {
    name: cfg.TEAM_NAME || "찬양팀", short: "찬양팀", color: "#18181B",
    logo: null, logoWhite: null, storagePrefix: "wt",
  };
  const b = { ...NEUTRAL, ...(cfg.BRAND || {}) };
  const prefix = String(b.storagePrefix || "wt").replace(/[^A-Za-z0-9_-]/g, "") || "wt";

  // ---------- v38.2 색 — 화면 색은 모두 ○○ 보라를 기준으로 만들어져 있어요 ----------
  //  ui.css의 보라 계열 색은 --c-xxxxxx 토큰(값 = 지금 ○○ 색). 브랜드 색이 다르면 같은 토큰을 새 색으로 계산해 덮어써요:
  //  OKLCH에서 밝기는 그대로 두고, 색상(hue)은 브랜드 쪽으로 돌리고, 채도는 브랜드 채도 비율만큼. 브랜드 색과 밝기가 가까운 색은 밝기도 따라가요.
  const BASE = "#410a85";
  const TOKENS = ["110821", "17092e", "1a1424", "241b33", "2a2236", "2b1748", "350870", "3b2f54", "410a85", "4f1a94", "5b536b", "675c7e", "6a2bc9", "6b6080", "857a99", "8654cb", "8a7fa0", "8b7ba8", "8c849b", "a39bb4", "a69db6", "a79db8", "a99bc4", "b4abc4", "c3bacf", "c9b2ec", "c9c2d6", "cfc6dc", "cfc6dd", "d9c8f2", "d9cfea", "dccbf5", "dcd2ec", "e2daec", "e4d6f7", "e4daf2", "e6e1ee", "e7dff3", "e7e1f0", "e8e0f4", "e9e0f4", "ece6f3", "ede3fa", "eeeaf3", "eeecf2", "efe6fb", "efe8f8", "efeaf5", "f1e8fc", "f1eafb", "f1eef5", "f4f1f8", "f5effc", "f6f0fd", "f6f3f9", "f6f3fa", "f7f3fc", "f7f5fa", "f8f4fd", "f9f5fe", "faf7fe", "faf8fc", "fbf8fe", "fbf8ff", "fbf9fe", "fbfafd", "fcfaff", "fdfbff"];   // dev/v38/tokenize.py가 채워요
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  function oklch(h) {
    const [r, g, b] = hexRgb(h).map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [L, Math.hypot(A, B), Math.atan2(B, A)];
  }
  function rgbOf([L, C, H]) {
    const A = C * Math.cos(H), B = C * Math.sin(H);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam);
  }
  function toHex(lch) {
    let [L, C, H] = lch, rgb = rgbOf([L, C, H]);
    const ok = (v) => v.every((x) => x >= -1e-4 && x <= 1 + 1e-4);
    if (!ok(rgb)) { let lo = 0, hi = C; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (ok(rgbOf([L, mid, H]))) lo = mid; else hi = mid; } rgb = rgbOf([L, lo, H]); }
    return "#" + rgb.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0")).join("");
  }
  const isBrandish = (h) => {   // tokenize.py와 같은 기준 (HLS 색상 · 채도)
    const [r, g, b] = hexRgb(h), mx = Math.max(r, g, b), mn = Math.min(r, g, b), L = (mx + mn) / 2, d = mx - mn;
    if (!d) return false;
    const S = L > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let H = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H /= 6;
    return S > 0.08 && H > 0.68 && H < 0.85;
  };
  const norm = (h) => { h = String(h || "").trim().toLowerCase(); if (/^#[0-9a-f]{3}$/.test(h)) h = "#" + [...h.slice(1)].map((c) => c + c).join(""); return /^#[0-9a-f]{6}$/.test(h) ? h : null; };
  const brandHex = norm(b.color) || NEUTRAL.color.toLowerCase();
  const same = brandHex === BASE;
  const [L0, C0, H0] = oklch(BASE), [L1, C1, H1] = oklch(brandHex);
  const memo = new Map();
  function col(hex) {             // ○○ 기준 색 → 이 팀 색 (#rrggbb). 보라 계열이 아니면 그대로
    const h = norm(hex); if (!h || same || !isBrandish(h)) return hex;
    if (h === BASE) return brandHex;
    if (memo.has(h)) return memo.get(h);
    const [L, C, H] = oklch(h), w = Math.max(0, 1 - Math.abs(L - L0) / 0.35);
    const out = toHex([Math.min(1, Math.max(0, L + (L1 - L0) * w)), C0 > 0 ? C * (C1 / C0) : 0, H + (H1 - H0)]);
    memo.set(h, out); return out;
  }
  const rgbStr = (hex, sep = ", ") => hexRgb(norm(col(hex)) || "#000000").map((x) => Math.round(x * 255)).join(sep);
  if (!same && TOKENS.length) {
    const st = document.createElement("style"); st.id = "brand-colors";
    st.textContent = ":root{" + TOKENS.map((t) => `--c-${t}:${rgbStr("#" + t, " ")};`).join("") + "}";
    (document.head || document.documentElement).appendChild(st);
  }

  window.BRAND = Object.freeze({
    col,                                // JS에서 직접 쓰는 색(캔버스 · SVG): BRAND.col("#8654CB")
    rgb: (hex) => rgbStr(hex),          // "r, g, b" — rgba(${BRAND.rgb("#6A2BC9")}, .3)
    name: b.name,                       // 앱 이름 — 창 제목 · 알림 · 배치표 이미지 (예: ○○ 찬양팀)
    short: b.short || b.name,           // 짧은 이름 — 파일 이름 · 안내 문구 (예: ○○)
    teamName: cfg.TEAM_NAME || b.name,  // 긴 이름 — 안내 문구 (예: ○○ 찬양팀)
    color: norm(b.color) ? b.color : NEUTRAL.color,   // 브랜드 색 (적은 그대로)
    logo: b.logo, logoWhite: b.logoWhite,
    prefix,
    tz: "Asia/Seoul",                   // 날짜 계산이 +09:00 기준이라 아직 바꿀 수 없어요
    key: (k, sep = ".") => `${prefix}${sep}${k}`,   // 브라우저 저장 키: BRAND.key("me.ui") → "pole2.me.ui"
  });

  // ---------- 화면에 적용 (HTML의 표시를 채워요) ----------
  function apply() {
    const B = window.BRAND;
    // 창 제목: "관리 · {앱}" 처럼 data-brand-title에 앞부분만 적어 둬요
    const t = document.documentElement.dataset.brandTitle;
    if (!("brandKeep" in document.documentElement.dataset)) document.title = t ? `${t} · ${B.name}` : B.name;   // 4.5.5 소개 페이지 · 빌더는 제 제목(아보다) 그대로
    document.querySelectorAll('meta[name="apple-mobile-web-app-title"][data-brand]').forEach((m) => (m.content = B.name));
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => (m.content = B.color));
    // 로고: data-brand-logo="color" | "white". 로고 파일이 없는 팀은 글자로
    document.querySelectorAll("img[data-brand-logo]").forEach((img) => {
      const src = img.dataset.brandLogo === "white" ? B.logoWhite : B.logo;
      const label = img.dataset.brandAlt ? `${B.short} ${img.dataset.brandAlt}` : B.short;
      if (src) { if (img.getAttribute("src") !== src) img.src = src; img.alt = label; return; }
      const s = document.createElement("span");
      s.className = "brand-text" + (img.dataset.brandLogo === "white" ? " is-white" : "");
      s.textContent = B.short; s.setAttribute("aria-label", label);
      img.replaceWith(s);
    });
    document.querySelectorAll("[data-brand-name]").forEach((el) => (el.textContent = B.name));
    document.querySelectorAll("[data-brand-short]").forEach((el) => (el.textContent = B.short));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply); else apply();
})();
