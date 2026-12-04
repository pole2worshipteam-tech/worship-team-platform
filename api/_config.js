// 4.5.3 설치 설정을 Vercel 환경 변수 APP_CONFIG(JSON 한 줄)로 — 다른 팀은 assets/config.js를 고치지 않아도 돼요(Fork 업데이트 충돌 없음)
//  · 앱 빌더 › 설치 따라가기가 만들어 줘요. 칸은 config.js와 같아요: SUPABASE_URL · SUPABASE_ANON_KEY · TEAM_NAME · BRAND · CONTACT_EMAIL · PRODUCTS · DEMO
//  · 서버도 여기서 SUPABASE_URL · PRODUCTS를 읽어요(따로 넣은 환경 변수가 먼저)
//  · 우리 팀처럼 config.js에 값을 넣은 사이트는 APP_CONFIG가 없어도 그대로 돌아요
export const APP_KEYS = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "TEAM_NAME", "BRAND", "CONTACT_EMAIL", "PRODUCTS", "DEMO"];
let memo = { raw: null, val: null, err: null };
export function appConfig() {
  const raw = String(process.env.APP_CONFIG || "").trim();
  if (raw === memo.raw) return memo.val || {};
  memo = { raw, val: null, err: null };
  if (!raw) return {};
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("APP_CONFIG는 { … } 모양이어야 해요");
    const out = {}; for (const k of APP_KEYS) if (k in o) out[k] = o[k];
    memo.val = out;
  } catch (e) { memo.err = e.message || String(e); }
  return memo.val || {};
}
export const appConfigError = () => (appConfig(), memo.err);
export const supabaseUrl = () => String(process.env.SUPABASE_URL || appConfig().SUPABASE_URL || "").trim();

// 비밀 키가 잘못 들어갔는지 — service_role 키(JWT role) · 새 비밀 키(sb_secret_)는 브라우저로 내보내면 안 돼요
export function looksSecret(v) {
  if (typeof v === "string") {
    if (/^sb_secret_/.test(v)) return true;
    const m = v.match(/^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/);
    if (m) { try { return JSON.parse(Buffer.from(m[1], "base64url").toString("utf8")).role === "service_role"; } catch { return false; } }
    return false;
  }
  if (v && typeof v === "object") return Object.values(v).some(looksSecret);
  return false;
}
