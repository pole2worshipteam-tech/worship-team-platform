// 4.2.6 서버 시험 — 제품별 알림 · 예약 알림 (가짜 db, _lib.js를 바꿔 끼움)
//   node --experimental-test-module-mocks dev/tests/v42/cron6.mjs
//   1) assets/products.js NOTIFY = api/_products.js NOTIFY · 모든 알림 종류(DEFAULTS)가 표에 있음
//   2) PRODUCTS 환경 변수: 없음/빈 값 = 전부 · 예전 이름(serve · gather) = 팀 운영 · 모르는 이름은 버림
//   3) cron: 토 18시(마감 임박 · 수습 · 콘티 안내) · 토 21시(기도제목) · 9시(생일) — 켠 제품 것만 보냄
//   4) notify.js: 꺼진 제품 알림(공지 · 테스트)은 알림함에도 안 남김
import { mock } from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let bad = 0;
const check = (ok, what) => { console.log(ok ? "  ok " : "  BAD", what); if (!ok) bad++; };

// ---------------------------------------------------------------- 가짜 db
const D = "2026-11-28";   // 토요일
function fixture() {
  return {
    team_settings: [{ id: 1, worship_dow: 0, worship_name: "주일" }],
    notify_settings: [], notify_sent: [], notifications: [], notification_inbox: [{ notification_id: 1, member_id: "m2" }], push_subscriptions: [],
    members: [
      { id: "m1", name: "리더", role: "admin", status: "active", is_active: true, birth_date: null },
      { id: "m2", name: "팀원", role: "member", status: "active", is_active: true, birth_date: "2000-12-01" },   // 생일 D+3
      { id: "m3", name: "인도자", role: "member", status: "active", is_active: true, birth_date: null },
    ],
    availability_months: [{ month: "2026-12-01", is_open: true, deadline: "2026-11-29" }],
    availability: [], activity_types: [], ministries: [], ministry_availability: [], practice_answers: [],
    polls: [{ id: 7, question: "MT 장소", deadline: "2026-11-29T12:00:00Z", closed_at: null, notification_id: 1 }], poll_votes: [],
    applications: [{ id: "a1", name: "수습생", trainee_start: D, stage: "trainee" }], trainee_postpones: [], trainee_weeks: [],
    prayers: [{ member_id: "m2", week_of: D, hidden_at: null }],
    services: [{ id: "s1", service_date: "2026-12-05", ministry_id: null, label: null, status: "published", ministries: null,
      assignments: [{ member_id: "m3", position_code: "leader" }, { member_id: "m2", position_code: "vocal" }], setlists: [] }],
    video_sync: [], audit_log: [],
  };
}
let T;
function fakeDb() {
  const from = (t) => {
    const f = []; let op = "select", payload = null, one = false;
    const rows = () => (T[t] || []).filter((r) => f.every((x) => x(r)));
    const q = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k, v) => (f.push((r) => r[k] === v), q), is: (k, v) => (f.push((r) => (r[k] ?? null) === v), q),
      not: (k, o, v) => (f.push((r) => (r[k] ?? null) !== v), q), gt: (k, v) => (f.push((r) => r[k] > v), q), gte: (k, v) => (f.push((r) => r[k] >= v), q),
      lt: (k, v) => (f.push((r) => r[k] < v), q), lte: (k, v) => (f.push((r) => r[k] <= v), q), in: (k, v) => (f.push((r) => v.includes(r[k])), q), like: () => q,
      insert: (p) => { op = "insert"; payload = p; return q; }, upsert: (p) => { op = "upsert"; payload = p; return q; },
      update: (p) => { op = "update"; payload = p; return q; }, delete: () => { op = "delete"; return q; },
      single: () => { one = true; return q; }, maybeSingle: () => { one = true; return q; },
      then(res, rej) {
        try {
          let data;
          if (op === "insert" || op === "upsert") {
            const list = [].concat(payload).map((x) => ({ ...x }));
            if (t === "notifications") list.forEach((x) => (x.id = 100 + T.notifications.length));
            (T[t] = T[t] || []).push(...list); data = one ? list[0] : list;
          } else if (op === "update") { rows().forEach((r) => Object.assign(r, payload)); data = null; }
          else if (op === "delete") { const keep = (T[t] || []).filter((r) => !f.every((x) => x(r))); T[t] = keep; data = null; }
          else { const r = rows(); data = one ? r[0] || null : r; }
          res({ data, error: null, count: 0 });
        } catch (e) { rej(e); }
      },
    };
    return q;
  };
  return { from, rpc: async (fn) => ({ data: fn === "claim_notify" ? true : fn === "conti_deadline" ? "2026-12-01T13:00:00Z" : null, error: null }) };
}
class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } }
mock.module(path.join(ROOT, "api/_lib.js"), { namedExports: {
  adminClient: () => fakeDb(), HttpError, handler: (fn) => fn,
  requireAdmin: async () => ({ id: "m1", email: "lead@x" }), requireMember: async () => ({ user: { id: "m1" }, me: { id: "m1" } }),
} });
process.env.CRON_SECRET = "k"; process.env.PUSH_SINK = "/tmp/cron6-sink.jsonl";
const P = await import(path.join(ROOT, "api/_products.js"));
const N = await import(path.join(ROOT, "api/_notify.js"));
const cron = (await import(path.join(ROOT, "api/cron.js"))).default;
const notify = (await import(path.join(ROOT, "api/notify.js"))).default;

// ---------------------------------------------------------------- 1) 표 같음
console.log("1) 알림 종류 표");
const ctx = { window: { APP_CONFIG: {} } };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "assets/products.js"), "utf8"), ctx);
check(JSON.stringify(ctx.window.PRODUCTS.NOTIFY) === JSON.stringify(P.NOTIFY), "assets/products.js NOTIFY = api/_products.js NOTIFY");
const missing = Object.keys(N.DEFAULTS).filter((k) => !(k in P.NOTIFY));
check(!missing.length, `모든 알림 종류가 제품에 묶임 ${missing.join(",")}`);
check(JSON.stringify(ctx.window.PRODUCTS.LIST.map((x) => x.key)) === JSON.stringify(P.PRODUCT_KEYS), "제품 4개 이름이 같음");

// ---------------------------------------------------------------- 2) 환경 변수
console.log("2) PRODUCTS 환경 변수");
const env = (v) => { if (v === undefined) delete process.env.PRODUCTS; else process.env.PRODUCTS = v; return P.activeProducts().join(","); };
check(env(undefined) === "worship,ops,people,comm", "없음 = 전부");
check(env("  ") === "worship,ops,people,comm", "빈 값 = 전부");
check(env("worship") === "worship", "worship 하나");
check(env("serve, gather,worship") === "worship,ops", "예전 이름 serve · gather = 팀 운영 (쉼표 · 띄어쓰기)");
check(env("worship,xyz") === "worship", "모르는 이름은 버림");
env("comm"); check(P.notifyOn("remind") && !P.notifyOn("open") && P.notifyOn("notice"), "소통만: 마감 임박(투표) 켬 · 응답 열림 끔");
env("people"); check(!P.notifyOn("remind"), "사람만: 마감 임박 끔");
T = fixture(); env("worship");
const st = await N.settingOf(fakeDb(), "notice");
check(st.productOff === true && st.enabled === false, "settingOf: 꺼진 제품 → productOff · enabled false");
T.notify_settings = [{ kind: "conti_up", enabled: false, title: "x", body: "y" }];
check((await N.settingOf(fakeDb(), "conti_up")).enabled === false && (await N.settingOf(fakeDb(), "conti_open")).enabled === true, "settingOf: 켜진 제품은 설정 그대로");

// ---------------------------------------------------------------- 3) cron
console.log("3) 예약 알림");
async function runCron(products, hours) {
  T = fixture(); env(products);
  const kinds = [];
  for (const h of hours) {
    let out;
    const res = { status: () => ({ json: (o) => (out = o) }) };
    await cron({ headers: { "x-cron-key": "k" }, query: { now: `${D}T${String(h - 9).padStart(2, "0")}:00:00Z` } }, res);
    if (out.errors) console.log("     errors", out.errors);
    for (const s of out.sent || []) kinds.push(s.kind === "remind" ? `remind:${s.what.startsWith("투표") ? "vote" : "month"}` : s.kind);
  }
  return kinds.sort().join(" ");
}
const H = [9, 18, 21];
const ALL = "birthday_soon conti_open prayer_new remind:month remind:vote trainee";
check(await runCron(undefined, H) === ALL, `전부 켬(환경 변수 없음): ${ALL}`);
check(await runCron("worship,ops,people,comm", H) === ALL, "전부 적음 = 같음");
const cases = [["worship", "conti_open"], ["ops", "remind:month"], ["comm", "prayer_new remind:vote"], ["people", "birthday_soon trainee"],
  ["serve", "remind:month"], ["worship,people", "birthday_soon conti_open trainee"]];
for (const [p, want] of cases) { const got = await runCron(p, H); check(got === want, `${p}만: ${want}${got === want ? "" : "  ← " + got}`); }

// ---------------------------------------------------------------- 4) notify.js
console.log("4) 리더십이 보내는 알림");
T = fixture(); env("worship,ops");
let r = await notify({ headers: {} }, { kind: "notice", title: "공지", body: "내용" });
check(r.skipped && r.productOff && !T.notifications.length, "소통 꺼짐: 공지는 알림함에도 안 남음");
r = await notify({ headers: {} }, { kind: "test", test_kind: "apply", title: "t", body: "b" });
check(r.skipped && !T.notifications.length, "사람 꺼짐: '새 지원서' 테스트도 안 보냄");
r = await notify({ headers: {} }, { kind: "test", test_kind: "conti_up", title: "t", body: "b" });
check(!r.skipped && T.notifications.length === 1, "찬양 켜짐: 테스트는 보냄");
env(undefined); T = fixture();
r = await notify({ headers: {} }, { kind: "notice", title: "공지", body: "내용" });
check(!r.skipped && r.recipients === 3, "전부 켬: 공지 그대로 (3명)");

console.log(bad ? `BAD ${bad}` : "ok — 모두 통과");
process.exit(bad ? 1 : 0);
