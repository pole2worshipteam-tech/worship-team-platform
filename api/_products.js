// 4.2.6 서버 쪽 제품 목록 — 알림 · 예약 알림(cron)을 꺼진 제품에서는 보내지 않아요
//  · 읽는 곳: Vercel 환경 변수 PRODUCTS (쉼표로, 예: "worship,ops") → 없으면 APP_CONFIG.PRODUCTS(4.5.3) → 둘 다 없으면 전부 켬(지금까지와 같음)
//  · 브라우저 쪽 config.js PRODUCTS와 같은 목록을 넣어 주세요 (설치 설정)
//  · NOTIFY 표는 assets/products.js NOTIFY와 같아야 해요 (dev/tests/v42/run6.py가 확인)
//  · 4.2.8 제품 안 스위치('제품.스위치', 예: ops.serve · 4.2.13 comm.pray · comm.pledge)는 DB team_settings.features — loadFeatures(db)로 읽어 넘겨요
import { appConfig } from "./_config.js";
export const PRODUCT_KEYS = ["worship", "ops", "people", "comm"];
const LEGACY = { serve: "ops", gather: "ops" };
const DEP = { "ops.ministry": "ops.serve", "worship.code": "worship.backup" };   // 4.2.15 · 4.2.16 assets/products.js DEP와 같게

export const NOTIFY = {
  open: "ops.serve", minopen: "ops.ministry", poll: "ops.ministry", lineup: "ops.serve", practice: "ops.ministry", sat_vote: "ops", sat_decide: "ops",   // 4.2.15 사역 알림(minopen · poll · practice) = 사역 스위치
  remind: ["ops.serve", "comm"],   // 섬김 응답 · 사역 연습 시간 마감(섬김) + 공지 투표 마감(소통)
  apply: "people", trainee: "people", birthday_soon: "people", birthday_today: "people",
  notice: "comm", prayer_new: "comm.pray", prayer_remind: "comm.pray", prayer_urgent: "comm.pray",   // 4.2.13 기도 알림 = 기도제목 스위치
  conti_open: "worship", conti_remind: "worship", conti_up: "worship", conti_edit: "worship",
  applied_up: "worship.applied", backup_pick: "worship.backup", backup_edit: "worship.backup", proc: "worship",   // 4.2.16 적용찬양 · 백업찬양 알림 = 각 스위치
};

// 켜진 제품 목록 — 부를 때마다 환경 변수를 읽어요(시험에서 바꿀 수 있게)
export function activeProducts() {
  const ac = appConfig().PRODUCTS;   // 4.5.3 PRODUCTS가 없으면 APP_CONFIG의 목록
  const raw = String(process.env.PRODUCTS || (Array.isArray(ac) ? ac.join(",") : "")).trim();
  if (!raw) return PRODUCT_KEYS.slice();
  const list = raw.split(/[\s,]+/).filter(Boolean).map((k) => LEGACY[k] || k);
  return PRODUCT_KEYS.filter((k) => list.includes(k));
}
// 그 제품이 켜져 있는지 (없는 이름 · 바탕은 늘 켬). 배열이면 하나라도
//  feat = team_settings.features ('제품.스위치'가 false면 끔). 안 넘기면 스위치는 켬으로 봐요
export function productOn(k, feat = {}) {
  if (!k) return true;
  if (Array.isArray(k)) return k.some((x) => productOn(x, feat));
  if (k.includes(".")) return productOn(k.split(".")[0], feat) && (feat || {})[k] !== false && (!DEP[k] || productOn(DEP[k], feat));
  return activeProducts().includes(LEGACY[k] || k);
}
export const notifyOn = (kind, feat) => productOn(NOTIFY[kind], feat);
// 4.2.8 제품 안 스위치 읽기 (migration_048 전이면 빈 것 = 전부 켬)
export async function loadFeatures(db) {
  try { const { data, error } = await db.from("team_settings").select("features").eq("id", 1).maybeSingle(); return !error && data?.features && typeof data.features === "object" ? data.features : {}; }
  catch { return {}; }
}
