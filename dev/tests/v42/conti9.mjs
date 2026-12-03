// 4.2.9 서버 시험 — 찬양 단독: 콘티 · 적용찬양 · 백업찬양 · 악보 알림 받는 사람 (api/conti.js peopleOf · cron6과 같은 가짜 db)
//   node --experimental-test-module-mocks dev/tests/v42/conti9.mjs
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
      { id: "m4", name: "쉬는 사람", role: "member", status: "active", is_active: false, birth_date: null },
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
process.env.CRON_SECRET = "k"; process.env.PUSH_SINK = "/tmp/conti9-sink.jsonl";
const P = await import(path.join(ROOT, "api/_products.js"));
const N = await import(path.join(ROOT, "api/_notify.js"));
const cron = (await import(path.join(ROOT, "api/cron.js"))).default;
const notify = (await import(path.join(ROOT, "api/notify.js"))).default;
const C = await import(path.join(ROOT, "api/conti.js"));


const ids = (l) => l.map((m) => m.id).sort().join(",");
const S1 = { id: "sv", ministry_id: null, assignments: [{ member_id: "m1", position_code: "leader" }, { member_id: "m2", position_code: "drum" }] };
const SM = { ...S1, ministry_id: 9 };
delete process.env.PRODUCTS;
T = fixture();
const act = T.members.filter((m) => m.is_active).map((m) => m.id);
console.log("1) 우리 팀 (섬김 켬)");
check(ids(await C.peopleOf(fakeDb(), S1, "m1")) === ids(T.members.filter((m) => m.is_active && ["m2"].includes(m.id))), `라인업만 (나 빼고) ${ids(await C.peopleOf(fakeDb(), S1, "m1"))}`);
T.team_settings[0].features = { "ops.serve": true };
check(ids(await C.peopleOf(fakeDb(), S1, "m1")) === "m2", "ops.serve true도 라인업");
console.log("2) 찬양 단독");
T.team_settings[0].features = { "ops.serve": false };
check(ids(await C.peopleOf(fakeDb(), S1, "m1")) === act.filter((x) => x !== "m1").sort().join(","), `섬김 끔: 팀원 전체(활동 중 · 나 빼고) ${ids(await C.peopleOf(fakeDb(), S1, "m1"))}`);
check(ids(await C.peopleOf(fakeDb(), SM, "m1")) === "m2", "섬김 끔이어도 사역은 라인업");
T = fixture(); process.env.PRODUCTS = "worship,comm";
check(ids(await C.peopleOf(fakeDb(), S1, null)) === act.slice().sort().join(","), "팀 운영 없음: 팀원 전체");
delete process.env.PRODUCTS;
console.log(bad ? `BAD ${bad}` : "ok — 모두 통과");
process.exit(bad ? 1 : 0);
